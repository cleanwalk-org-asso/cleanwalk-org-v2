import { FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "@prisma/client";
import { ReportChatMessageInput } from "../schemas/chatReport.schema.js";

type MessageParams = { Params: { messageId: number } };

const isPrismaError = (err: unknown, code: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

/** Signalement d'un message du chat par la personne connectée. */
export async function reportChatMessage(
  req: FastifyRequest<MessageParams & { Body: ReportChatMessageInput }>,
  reply: FastifyReply,
) {
  const reporterId = req.user!.id;
  const prisma = req.server.prisma;

  const message = await prisma.cleanwalkChatMessage.findUnique({
    where: { id: req.params.messageId },
    select: { userId: true },
  });
  if (!message) {
    return reply.status(404).send({ message: "Message introuvable" });
  }
  if (message.userId === reporterId) {
    return reply.status(400).send({ message: "Tu ne peux pas signaler ton propre message" });
  }

  const reason = req.body?.reason?.trim() || null;
  try {
    await prisma.chatMessageReport.create({
      data: { messageId: req.params.messageId, reporterId, reason },
    });
  } catch (err) {
    // Déjà signalé par cette personne : rien de plus à faire.
    if (!isPrismaError(err, "P2002")) throw err;
  }
  return reply.status(201).send({ message: "Message signalé" });
}

/** Messages signalés, le plus récemment signalé en premier. */
export async function getReportedChatMessages(req: FastifyRequest, reply: FastifyReply) {
  const messages = await req.server.prisma.cleanwalkChatMessage.findMany({
    where: { reports: { some: {} } },
    include: {
      author: { select: { id: true, name: true, deletedAt: true } },
      cleanwalk: { select: { id: true, name: true } },
      reports: {
        orderBy: { createdAt: "desc" },
        include: { reporter: { select: { id: true, name: true, deletedAt: true } } },
      },
    },
  });

  const result = messages
    .map((msg) => ({
      messageId: msg.id,
      text: msg.text,
      sentAt: msg.createdAt.toISOString(),
      author:
        msg.author && !msg.author.deletedAt
          ? { id: msg.author.id, name: msg.author.name }
          : { id: null, name: msg.user },
      cleanwalk: msg.cleanwalk,
      lastReportedAt: msg.reports[0]!.createdAt.toISOString(),
      reports: msg.reports.map((report) => ({
        id: report.id,
        reason: report.reason,
        createdAt: report.createdAt.toISOString(),
        reporter: report.reporter.deletedAt
          ? { id: null, name: "Compte supprimé" }
          : { id: report.reporter.id, name: report.reporter.name },
      })),
    }))
    .sort((a, b) => b.lastReportedAt.localeCompare(a.lastReportedAt));

  reply.send(result);
}

/** Classe les signalements d'un message sans suite : le message reste dans le chat. */
export async function dismissChatReports(req: FastifyRequest<MessageParams>, reply: FastifyReply) {
  const { count } = await req.server.prisma.chatMessageReport.deleteMany({
    where: { messageId: req.params.messageId },
  });
  if (count === 0) {
    return reply.status(404).send({ message: "Aucun signalement pour ce message" });
  }
  return reply.send({ message: "Signalements classés" });
}

/** Supprime un message du chat, avec ses signalements, et le retire des chats ouverts. */
export async function deleteChatMessage(req: FastifyRequest<MessageParams>, reply: FastifyReply) {
  try {
    const deleted = await req.server.prisma.cleanwalkChatMessage.delete({
      where: { id: req.params.messageId },
      select: { id: true, cleanwalkId: true },
    });
    req.server.chat.removeMessage(deleted.cleanwalkId, deleted.id);
    return reply.send({ message: "Message supprimé" });
  } catch (err) {
    if (isPrismaError(err, "P2025")) {
      return reply.status(404).send({ message: "Message introuvable" });
    }
    throw err;
  }
}
