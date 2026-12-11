import { FastifyRequest, FastifyReply } from "fastify";
import { Static } from "@sinclair/typebox";
import { CreateArticleSchema, UpdateArticleSchema, ArticleParamsSchema } from "../schemas/article.schema.js";

export async function getArticleById(
  req: FastifyRequest<{ Params: Static<typeof ArticleParamsSchema> }>,
  reply: FastifyReply,
) {
  try {
    const { articleId } = req.params;
    const prisma = req.server.prisma;

    // Les brouillons ne sont visibles que depuis l'admin.
    const isAdmin = await req.server.verifyAdmin(req);
    const article = await prisma.article.findUnique({
      where: { id: articleId, ...(isAdmin ? {} : { published: true }) },
      include: {
        categories: {
          include: {
            category: true
          }
        },
        author: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    if (!article) {
      return reply.status(404).send({ message: 'Article not found' });
    }

    const categoryIds = article.categories.map(cat => cat.categoryId);

    const articleData = {
      id: article.id,
      title: article.title,
      description: article.description,
      content: article.content,
      createdAt: article.createdAt,
      published: article.published,
      categoryIds,
      previewPicture: article.previewPicture,
      author: article.author
    };

    return reply.send(articleData);
  } catch (error) {
    return reply.status(500).send({ error: 'Internal server error' });
  }
}

export async function getAllArticles(
  req: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const prisma = req.server.prisma;
    const isAdmin = await req.server.verifyAdmin(req);
    const articles = await prisma.article.findMany({
      where: isAdmin ? {} : { published: true },
      include: {
        revision: { select: { status: true } },
        categories: {
          include: {
            category: true
          }
        },
        author: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    const articlesData = articles.map(article => ({
      id: article.id,
      title: article.title,
      authorId: article.authorId,
      description: article.description,
      content: article.content,
      createdAt: article.createdAt,
      published: article.published,
      previewPicture: article.previewPicture,
      categories: article.categories.map(cat => cat.category.category),
      author: article.author,
      // Pour l'admin : modifications de l'auteur en cours (DRAFT, PENDING ou REJECTED).
      ...(isAdmin ? { revisionStatus: article.revision?.status ?? null } : {}),
    }));

    return reply.send(articlesData);
  } catch (error) {
    return reply.status(500).send({ error: 'Internal server error' });
  }
}

export async function createArticle(
  req: FastifyRequest<{ Body: Static<typeof CreateArticleSchema> }>,
  reply: FastifyReply,
) {
  try {
    const data = req.body;
    const prisma = req.server.prisma;
    const article = await prisma.article.create({
      data: {
        title: data.title,
        authorId: req.user!.id,
        description: data.description,
        content: data.content,
        published: data.published ?? false,
        previewPicture: data.previewPicture,
        categories: data.categoryIds ? {
          create: data.categoryIds.map(categoryId => ({
            categoryId
          }))
        } : undefined
      }
    });

    return reply.status(201).send({ message: 'Article created successfully', id: article.id });
  } catch (error) {
    return reply.status(500).send({ error: 'Internal server error' });
  }
}

export async function updateArticle(
  req: FastifyRequest<{ 
    Params: Static<typeof ArticleParamsSchema>;
    Body: Static<typeof UpdateArticleSchema>;
  }>,
  reply: FastifyReply,
) {
  try {
    const { articleId } = req.params;
    const data = req.body;
    const prisma = req.server.prisma;
    const existingArticle = await prisma.article.findUnique({
      where: { id: articleId }
    });

    if (!existingArticle) {
      return reply.status(404).send({ message: 'Article not found' });
    }

    await prisma.$transaction(async (tx) => {
      // Catégories remplacées seulement si elles sont envoyées
      if (data.categoryIds) {
        await tx.categoryArticle.deleteMany({ where: { articleId } });
        await tx.categoryArticle.createMany({
          data: data.categoryIds.map(categoryId => ({ articleId, categoryId }))
        });
      }

      await tx.article.update({
        where: { id: articleId },
        data: {
          title: data.title,
          description: data.description,
          content: data.content,
          published: data.published,
          previewPicture: data.previewPicture
        }
      });
    });

    return reply.send({ message: 'Article updated successfully' });
  } catch (error) {
    return reply.status(500).send({ error: 'Internal server error' });
  }
}

export async function deleteArticle(
  req: FastifyRequest<{ Params: Static<typeof ArticleParamsSchema> }>,
  reply: FastifyReply,
) {
  try {
    const { articleId } = req.params;
    const prisma = req.server.prisma;
    const existingArticle = await prisma.article.findUnique({
      where: { id: articleId }
    });

    if (!existingArticle) {
      return reply.status(404).send({ message: 'Article not found' });
    }

    // The category links have no ON DELETE CASCADE: delete them first, or Postgres refuses.
    await prisma.$transaction([
      prisma.categoryArticle.deleteMany({ where: { articleId } }),
      prisma.article.delete({ where: { id: articleId } }),
    ]);

    return reply.send({ message: 'Article deleted successfully' });
  } catch (error) {
    return reply.status(500).send({ error: 'Internal server error' });
  }
}
