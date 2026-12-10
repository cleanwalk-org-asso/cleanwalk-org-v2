import { FastifyReply, FastifyRequest } from "fastify";
import { LegalPageParams, UpdateLegalPageInput } from "../schemas/legalPage.schema.js";

const select = { slug: true, title: true, content: true, updatedAt: true } as const;

export async function getLegalPages(req: FastifyRequest, reply: FastifyReply) {
  const pages = await req.server.prisma.legalPage.findMany({
    select: { slug: true, title: true, updatedAt: true },
    orderBy: { title: "asc" },
  });
  return reply.send(pages);
}

export async function getLegalPage(req: FastifyRequest<{ Params: LegalPageParams }>, reply: FastifyReply) {
  const page = await req.server.prisma.legalPage.findUnique({ where: { slug: req.params.slug }, select });
  if (!page) return reply.code(404).send({ message: "Page introuvable" });
  return reply.send(page);
}

// Only updates: the pages are created by the migrations, so a typo in a slug cannot
// create a stray page.
export async function updateLegalPage(
  req: FastifyRequest<{ Params: LegalPageParams; Body: UpdateLegalPageInput }>,
  reply: FastifyReply,
) {
  const { slug } = req.params;
  const { title, content } = req.body;
  const prisma = req.server.prisma;

  const exists = await prisma.legalPage.findUnique({ where: { slug }, select: { slug: true } });
  if (!exists) return reply.code(404).send({ message: "Page introuvable" });

  const page = await prisma.legalPage.update({
    where: { slug },
    data: { title: title.trim(), content, updatedById: req.user?.id ?? null },
    select,
  });
  return reply.send(page);
}
