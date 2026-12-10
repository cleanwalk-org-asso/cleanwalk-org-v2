import { Type } from "@sinclair/typebox";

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
