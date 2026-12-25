import { FastifyRequest, FastifyReply } from "fastify";
import bcrypt from "bcrypt";
import type { Prisma } from "@prisma/client";
import { DeleteUserInput, SwitchRoleInput, UpdateUserInput, UserParams, UsersQuery } from "../schemas/user.schema.js";
import { sendMail, generateUserDeletionEmail } from "../utils/mailer.js";

// GET /users
export async function getAllUsers(
  req: FastifyRequest<{ Querystring: UsersQuery }>,
  reply: FastifyReply,
) {
  const { page, pageSize, search, roles, sortBy, sortDir } = req.query;

  const where: Prisma.UserWhereInput = {
    email: { not: null },
    deletedAt: null,
  };
  if (roles?.length) {
    where.role = { in: roles };
  }
  const q = search?.trim();
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      ...(/^\d+$/.test(q) && Number(q) <= 2147483647 ? [{ id: Number(q) }] : []),
    ];
  }

  try {
    const [total, items] = await req.server.prisma.$transaction([
      req.server.prisma.user.count({ where }),
      req.server.prisma.user.findMany({
        where,
        // id as a tie-breaker keeps the order stable from one page to the next.
        orderBy: sortBy === "id" ? [{ id: sortDir }] : [{ [sortBy]: sortDir }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          profilePicture: true,
        },
      }),
    ]);

    return reply.send({ items, total, page, pageSize });
  } catch (error) {
    req.log.error(error);
    if (!reply.sent) {
      return reply.code(500).send({ message: "Erreur serveur" });
    }
  }
}

// GET /users/:id
export async function getUserById(
  req: FastifyRequest<{ Params: UserParams }>,
  reply: FastifyReply,
) {
  try {
    const user = await req.server.prisma.user.findUnique({
      where: { id: Number(req.params.id) },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        profilePicture: true,
        deletedAt: true,
      },
    });

    if (!user || user.deletedAt) {
      return reply.code(404).send({ message: "Utilisateur introuvable" });
    }
    
    return reply.send(user);
  } catch (error) {
    req.log.error(error);
    if (!reply.sent) {
      return reply.code(500).send({ message: "Erreur serveur" });
    }
  }
}

export async function updateUser(
  req: FastifyRequest<{
    Params: UserParams;
    Body: UpdateUserInput;
  }>,
  reply: FastifyReply,
) {
  try {
    const { id } = req.params;
    // Liste blanche : le schéma n'interdit pas les champs en plus (ex. role, password)
    const { name, email, profilePicture } = req.body;
    const updateData = { name, email, profilePicture };

    // Vérifier si l'utilisateur existe avant de le mettre à jour
    const existingUser = await req.server.prisma.user.findUnique({
      where: { id: Number(id) },
    });

    if (!existingUser) {
      return reply.code(404).send({ message: "Utilisateur introuvable" });
    }

    const user = await req.server.prisma.user.update({
      where: { id: Number(id) },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        profilePicture: true,
      },
    });

    return reply.send(user);
  } catch (error) {
    req.log.error(error);
    if (!reply.sent) {
      return reply.code(500).send({ message: "Erreur serveur" });
    }
  }
}

// PUT /users/:id/role: turns a personal account into an association, or the other way round
export async function switchUserRole(
  req: FastifyRequest<{ Params: UserParams; Body: SwitchRoleInput }>,
  reply: FastifyReply,
) {
  const id = Number(req.params.id);
  const { role, name } = req.body;

  try {
    const existingUser = await req.server.prisma.user.findUnique({ where: { id } });

    if (!existingUser || existingUser.deletedAt) {
      return reply.code(404).send({ message: "Utilisateur introuvable" });
    }

    if (existingUser.role === "ADMIN") {
      return reply.code(403).send({ message: "Le type d'un compte administrateur ne peut pas être modifié" });
    }

    const user = await req.server.prisma.$transaction(async (tx) => {
      // Checked again here: the account may have been deleted since it was read above.
      const { count } = await tx.user.updateMany({
        where: { id, deletedAt: null, role: { not: "ADMIN" } },
        data: { role, name },
      });
      if (count === 0) return null;

      // The organization is kept when switching back to personal: the /associations routes
      // filter on the role, and the association gets it back if it changes its mind.
      if (role === "ASSOCIATION") {
        await tx.organization.upsert({ where: { userId: id }, update: {}, create: { userId: id } });
      }
      return tx.user.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          profilePicture: true,
        },
      });
    });

    if (!user) {
      return reply.code(404).send({ message: "Utilisateur introuvable" });
    }

    return reply.send(user);
  } catch (error) {
    req.log.error(error);
    if (!reply.sent) {
      return reply.code(500).send({ message: "Erreur serveur" });
    }
  }
}

export async function deleteUser(
  req: FastifyRequest<{ Params: UserParams; Body: DeleteUserInput }>,
  reply: FastifyReply,
) {
  try {
    const { id } = req.params;
    const { password } = req.body;

    // Vérifier si l'utilisateur existe avant de le supprimer
    const existingUser = await req.server.prisma.user.findUnique({
      where: { id: Number(id) },
    });

    if (!existingUser || existingUser.deletedAt) {
      return reply.code(404).send({ message: "Utilisateur introuvable" });
    }

    if (existingUser.role === "ADMIN") {
      return reply.code(403).send({ message: "Vous ne pouvez pas supprimer un utilisateur avec le rôle ADMIN" });
    }

    if (!existingUser.password || !(await bcrypt.compare(password, existingUser.password))) {
      return reply.code(400).send({ message: "Mot de passe incorrect" });
    }

    // Send email notification before deletion (if user has email)
    if (existingUser.email) {
      try {
        const emailContent = generateUserDeletionEmail(existingUser.name);
        await sendMail({
          to: existingUser.email,
          ...emailContent,
        });
      } catch (emailError) {
        req.log.error({ err: emailError }, 'Failed to send deletion email');
        // Continue with deletion even if email fails
      }
    }

    // The user row goes first: its lock makes a role switch running at the same time wait,
    // so it cannot recreate the organization afterwards.
    await req.server.prisma.$transaction([
      req.server.prisma.user.update({
        where: { id: Number(id) },
        data: {
          name: 'deleted_user',
          email: null,
          role: 'USER',
          profilePicture: null,
          password: null,
          deletedAt: new Date(),
        },
      }),
      // Whatever the role: an account switched back to personal still has its organization.
      req.server.prisma.organization.deleteMany({
        where: { userId: Number(id) },
      }),
    ]);

    return reply.code(204).send();
  } catch (error) {
    req.log.error(error);
    if (!reply.sent) {
      return reply.code(500).send({ message: "Erreur serveur" });
    }
  }
}
