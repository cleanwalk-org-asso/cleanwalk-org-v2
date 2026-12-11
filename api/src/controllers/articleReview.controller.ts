import { FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "@prisma/client";
import { RejectArticleInput } from "../schemas/article.schema.js";
import { contentToString } from "./myArticle.controller.js";

// Validation par un admin des articles écrits par les utilisateurs (voir myArticle.controller.ts).

type ArticleParams = { Params: { articleId: number } };

/** Les versions envoyées pour validation, les plus anciennes d'abord. */
export async function listArticleReviews(req: FastifyRequest, reply: FastifyReply) {
  const revisions = await req.server.prisma.articleRevision.findMany({
    where: { status: "PENDING" },
    orderBy: { submittedAt: "asc" },
    include: { article: { include: { author: { select: { id: true, name: true } } } } },
  });

  return reply.send(
    revisions.map(({ article, ...revision }) => ({
      articleId: article.id,
      author: article.author,
      submittedAt: revision.submittedAt?.toISOString() ?? null,
      proposed: {
        title: revision.title,
        description: revision.description,
        content: contentToString(revision.content),
        previewPicture: revision.previewPicture,
      },
      online: article.published
        ? {
            title: article.title,
            description: article.description,
            content: contentToString(article.content),
            previewPicture: article.previewPicture,
          }
        : null,
    })),
  );
}

function findPending(req: FastifyRequest<ArticleParams>) {
  return req.server.prisma.articleRevision.findFirst({
    where: { articleId: req.params.articleId, status: "PENDING" },
    include: { article: { select: { publishedAt: true } } },
  });
}

/** Valide : la version proposée remplace la version en ligne, et l'article est publié. */
export async function approveArticle(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const revision = await findPending(req);
  if (!revision) {
    return reply.status(404).send({ message: "Aucun article en attente de validation" });
  }

  const prisma = req.server.prisma;
  await prisma.$transaction([
    prisma.article.update({
      where: { id: revision.articleId },
      data: {
        title: revision.title,
        description: revision.description,
        content: revision.content as Prisma.InputJsonValue,
        previewPicture: revision.previewPicture,
        published: true,
        publishedAt: revision.article.publishedAt ?? new Date(),
      },
    }),
    prisma.articleRevision.delete({ where: { id: revision.id } }),
  ]);
  return reply.send({ message: "Article validé et publié" });
}

/** Refuse avec un motif, que l'auteur voit dans « Mes articles ». La version en ligne ne change pas. */
export async function rejectArticle(
  req: FastifyRequest<ArticleParams & { Body: RejectArticleInput }>,
  reply: FastifyReply,
) {
  const reason = req.body.reason.trim();
  if (!reason) {
    return reply.status(400).send({ message: "Indique pourquoi l'article est refusé" });
  }
  const revision = await findPending(req);
  if (!revision) {
    return reply.status(404).send({ message: "Aucun article en attente de validation" });
  }

  await req.server.prisma.articleRevision.update({
    where: { id: revision.id },
    data: { status: "REJECTED", rejectionReason: reason, reviewedAt: new Date() },
  });
  return reply.send({ message: "Article refusé" });
}
