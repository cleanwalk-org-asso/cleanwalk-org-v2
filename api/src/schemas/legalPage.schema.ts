import { Type, Static } from "@sinclair/typebox";

export const LegalPageSchema = Type.Object({
  slug: Type.String(),
  title: Type.String(),
  content: Type.String(),
  updatedAt: Type.String({ format: "date-time" }),
});

export const LegalPageSummarySchema = Type.Omit(LegalPageSchema, ["content"]);

export const LegalPageParamsSchema = Type.Object({
  slug: Type.String({ pattern: "^[a-z0-9-]+$", maxLength: 100 }),
});

// Extra fields are dropped by Fastify's validator (removeAdditional).
export const UpdateLegalPageSchema = Type.Object({
  title: Type.String({ minLength: 1, maxLength: 200 }),
  content: Type.String({ minLength: 1, maxLength: 100_000 }),
});

export type LegalPageParams = Static<typeof LegalPageParamsSchema>;
export type UpdateLegalPageInput = Static<typeof UpdateLegalPageSchema>;
