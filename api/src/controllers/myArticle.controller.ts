import { FastifyReply, FastifyRequest } from "fastify";
import { Prisma, PrismaClient } from "@prisma/client";
import { MyArticleInput } from "../schemas/article.schema.js";

/*
 * Articles écrits par les utilisateurs connectés (« Mes articles »).
 * L'article (table Article) est la version publique ; l'auteur travaille sur une révision
 * (table ArticleRevision) : brouillon, envoyée pour validation, ou refusée. Un admin la
 * valide (elle remplace la version publique) ou la refuse avec un motif
 * (articleReview.controller.ts). L'auteur ne voit et ne modifie que ses propres articles :
 * pour les autres, la réponse est 404, comme si l'article n'existait pas.
 */

type ArticleParams = { Params: { articleId: number } };

const articleWithRevision = { revision: true } satisfies Prisma.ArticleInclude;
type ArticleWithRevision = Prisma.ArticleGetPayload<{ include: typeof articleWithRevision }>;

/** Le contenu est du Markdown, enregistré dans une colonne JSON. */
export const contentToString = (content: Prisma.JsonValue) => (typeof content === "string" ? content : "");

const isoOrNull = (date: Date | null) => date?.toISOString() ?? null;

function toSummary(article: ArticleWithRevision) {
  const { revision } = article;
  return {
    id: article.id,
    // Ce que l'auteur reconnaît : le titre de sa version de travail, s'il en a une.
    title: revision?.title ?? article.title,
    description: revision?.description ?? article.description,
    previewPicture: (revision ? revision.previewPicture : article.previewPicture) ?? null,
    published: article.published,
    publishedAt: isoOrNull(article.publishedAt),
    updatedAt: (revision?.updatedAt ?? article.updatedAt).toISOString(),
    revision: revision
      ? {
          status: revision.status,
          rejectionReason: revision.rejectionReason,
          submittedAt: isoOrNull(revision.submittedAt),
          reviewedAt: isoOrNull(revision.reviewedAt),
        }
      : null,
  };
}

function toDetail(article: ArticleWithRevision) {
  return {
    ...toSummary(article),
    content: contentToString(article.revision?.content ?? article.content),
  };
}

function findMine(prisma: PrismaClient, articleId: number, authorId: number) {
  return prisma.article.findFirst({ where: { id: articleId, authorId }, include: articleWithRevision });
}

const notFound = (reply: FastifyReply) => reply.status(404).send({ message: "Article introuvable" });

function versionData(body: MyArticleInput) {
  return {
    title: body.title.trim(),
    description: body.description.trim(),
    content: body.content,
    previewPicture: body.previewPicture || null,
  };
}

export async function listMyArticles(req: FastifyRequest, reply: FastifyReply) {
  const articles = await req.server.prisma.article.findMany({
    where: { authorId: req.user!.id },
    include: articleWithRevision,
    orderBy: { updatedAt: "desc" },
  });
  return reply.send(articles.map(toSummary));
}

export async function getMyArticle(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const article = await findMine(req.server.prisma, req.params.articleId, req.user!.id);
  if (!article) return notFound(reply);
  return reply.send(toDetail(article));
}

/** Crée un article non publié et son brouillon. */
export async function createMyArticle(req: FastifyRequest<{ Body: MyArticleInput }>, reply: FastifyReply) {
  const data = versionData(req.body);
  const article = await req.server.prisma.article.create({
    data: {
      ...data,
      authorId: req.user!.id,
      published: false,
      revision: { create: { ...data, status: "DRAFT" } },
    },
    include: articleWithRevision,
  });
  return reply.status(201).send(toDetail(article));
}

/**
 * Enregistre la version de travail. Elle repasse en brouillon : une version envoyée ou
 * refusée puis modifiée doit être renvoyée. La version en ligne, elle, ne change pas.
 */
export async function updateMyArticle(
  req: FastifyRequest<ArticleParams & { Body: MyArticleInput }>,
  reply: FastifyReply,
) {
  const prisma = req.server.prisma;
  const existing = await findMine(prisma, req.params.articleId, req.user!.id);
  if (!existing) return notFound(reply);

  const data = versionData(req.body);
  const revision = { ...data, status: "DRAFT" as const, rejectionReason: null, submittedAt: null, reviewedAt: null };
  const article = await prisma.article.update({
    where: { id: existing.id },
    data: {
      // Tant qu'il n'est pas en ligne, l'article suit son brouillon (titre affiché dans l'admin).
      ...(existing.published ? {} : data),
      revision: { upsert: { create: revision, update: revision } },
    },
    include: articleWithRevision,
  });
  return reply.send(toDetail(article));
}

/** Envoie la version de travail aux admins pour validation. */
export async function submitMyArticle(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const prisma = req.server.prisma;
  const article = await findMine(prisma, req.params.articleId, req.user!.id);
  if (!article) return notFound(reply);

  const { revision } = article;
  if (!revision) {
    return reply.status(400).send({ message: "Aucune modification à envoyer" });
  }
  if (revision.status === "PENDING") {
    return reply.status(409).send({ message: "Cet article est déjà en attente de validation" });
  }
  if (!revision.title.trim() || !contentToString(revision.content).trim()) {
    return reply.status(400).send({ message: "Ajoute un titre et un contenu avant d'envoyer l'article" });
  }

  const updated = await prisma.article.update({
    where: { id: article.id },
    data: {
      revision: {
        update: { status: "PENDING", submittedAt: new Date(), rejectionReason: null, reviewedAt: null },
      },
    },
    include: articleWithRevision,
  });
  return reply.send(toDetail(updated));
}

/** Retire une version envoyée : elle redevient un brouillon modifiable. */
export async function withdrawMyArticle(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const prisma = req.server.prisma;
  const article = await findMine(prisma, req.params.articleId, req.user!.id);
  if (!article) return notFound(reply);
  if (article.revision?.status !== "PENDING") {
    return reply.status(409).send({ message: "Cet article n'est pas en attente de validation" });
  }

  const updated = await prisma.article.update({
    where: { id: article.id },
    data: { revision: { update: { status: "DRAFT", submittedAt: null } } },
    include: articleWithRevision,
  });
  return reply.send(toDetail(updated));
}

/** Abandonne les modifications d'un article en ligne : il reste tel qu'il a été validé. */
export async function discardMyArticleRevision(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const prisma = req.server.prisma;
  const article = await findMine(prisma, req.params.articleId, req.user!.id);
  if (!article) return notFound(reply);
  if (!article.published) {
    // Un article jamais publié n'a que sa révision : on le supprime en entier.
    return reply.status(400).send({ message: "Cet article n'est pas en ligne : supprime-le plutôt" });
  }
  if (!article.revision) {
    return reply.status(400).send({ message: "Aucune modification en cours" });
  }

  await prisma.articleRevision.delete({ where: { articleId: article.id } });
  return reply.send(toDetail({ ...article, revision: null }));
}

export async function deleteMyArticle(req: FastifyRequest<ArticleParams>, reply: FastifyReply) {
  const prisma = req.server.prisma;
  const article = await findMine(prisma, req.params.articleId, req.user!.id);
  if (!article) return notFound(reply);

  // Les liens vers les catégories n'ont pas de ON DELETE CASCADE ; la révision, si.
  await prisma.$transaction([
    prisma.categoryArticle.deleteMany({ where: { articleId: article.id } }),
    prisma.article.delete({ where: { id: article.id } }),
  ]);
  return reply.send({ message: "Article supprimé" });
}
