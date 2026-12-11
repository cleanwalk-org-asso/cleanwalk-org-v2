import { Type, Static } from "@sinclair/typebox";

// Contenu des articles : du Markdown écrit avec l'éditeur de l'admin, images comprises.
const ContentSchema = Type.String({ maxLength: 200_000 });
// null (ou "") retire l'image d'aperçu. Null en premier : Fastify convertit les types à la
// validation, et la branche String changerait null en "" avant que Null soit essayé.
const PreviewPictureSchema = Type.Union([Type.Null(), Type.String({ maxLength: 2048 })]);

export const CreateArticleSchema = Type.Object({
  title: Type.String({ minLength: 1, maxLength: 200 }),
  // Ignoré : l'auteur est l'admin connecté. Gardé pour ne pas refuser les anciens clients.
  authorId: Type.Optional(Type.Number()),
  description: Type.String({ maxLength: 500 }),
  content: ContentSchema,
  published: Type.Optional(Type.Boolean()),
  previewPicture: Type.Optional(PreviewPictureSchema),
  categoryIds: Type.Optional(Type.Array(Type.Number()))
});

export const UpdateArticleSchema = Type.Object({
  title: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
  description: Type.Optional(Type.String({ maxLength: 500 })),
  content: Type.Optional(ContentSchema),
  published: Type.Optional(Type.Boolean()),
  previewPicture: Type.Optional(PreviewPictureSchema),
  categoryIds: Type.Optional(Type.Array(Type.Number()))
});

export const ArticleParamsSchema = Type.Object({
  articleId: Type.Number()
});

// Articles écrits par les utilisateurs : version de travail, puis validation par un admin.

// Ce que l'auteur enregistre. Le contenu peut être vide tant que c'est un brouillon ;
// l'envoi pour validation, lui, exige un titre et un contenu (voir myArticle.controller.ts).
export const MyArticleInputSchema = Type.Object({
  title: Type.String({ minLength: 1, maxLength: 200 }),
  description: Type.String({ maxLength: 500 }),
  content: ContentSchema,
  previewPicture: Type.Optional(PreviewPictureSchema),
});
export type MyArticleInput = Static<typeof MyArticleInputSchema>;

export const ArticleRevisionStatusSchema = Type.Union([
  Type.Literal("DRAFT"),
  Type.Literal("PENDING"),
  Type.Literal("REJECTED"),
]);

const NullableDate = Type.Union([Type.String({ format: "date-time" }), Type.Null()]);

// Un article dans « Mes articles » : son état en ligne et celui de sa version de travail.
export const MyArticleSummarySchema = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  description: Type.String(),
  previewPicture: Type.Union([Type.String(), Type.Null()]),
  published: Type.Boolean(),
  publishedAt: NullableDate,
  updatedAt: Type.String({ format: "date-time" }),
  // null : aucune modification en cours (article en ligne tel quel).
  revision: Type.Union([
    Type.Null(),
    Type.Object({
      status: ArticleRevisionStatusSchema,
      rejectionReason: Type.Union([Type.String(), Type.Null()]),
      submittedAt: NullableDate,
      reviewedAt: NullableDate,
    }),
  ]),
});

// Version éditable : la révision si elle existe, sinon la version en ligne.
export const MyArticleDetailSchema = Type.Intersect([
  MyArticleSummarySchema,
  Type.Object({ content: Type.String() }),
]);

export const RejectArticleSchema = Type.Object({
  reason: Type.String({ minLength: 1, maxLength: 1000 }),
});
export type RejectArticleInput = Static<typeof RejectArticleSchema>;

const PersonSchema = Type.Object({ id: Type.Number(), name: Type.String() });
const ArticleVersionSchema = Type.Object({
  title: Type.String(),
  description: Type.String(),
  content: Type.String(),
  previewPicture: Type.Union([Type.String(), Type.Null()]),
});

// Un article en attente de validation, pour l'admin.
export const ArticleReviewSchema = Type.Object({
  articleId: Type.Number(),
  author: PersonSchema,
  submittedAt: NullableDate,
  proposed: ArticleVersionSchema,
  // Version actuellement en ligne, pour comparer ; null pour un nouvel article.
  online: Type.Union([ArticleVersionSchema, Type.Null()]),
});
