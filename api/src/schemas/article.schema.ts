import { Type } from "@sinclair/typebox";

// Contenu des articles : du Markdown écrit avec l'éditeur de l'admin, images comprises.
const ContentSchema = Type.String({ maxLength: 200_000 });
// null retire l'image d'aperçu
const PreviewPictureSchema = Type.Union([Type.String({ maxLength: 2048 }), Type.Null()]);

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
