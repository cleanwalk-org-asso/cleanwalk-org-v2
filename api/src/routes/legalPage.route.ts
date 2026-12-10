import { FastifyInstance } from "fastify";
import { Type } from "@sinclair/typebox";
import { getLegalPage, getLegalPages, updateLegalPage } from "../controllers/legalPage.controller.js";
import {
  LegalPageParamsSchema,
  LegalPageSchema,
  LegalPageSummarySchema,
  UpdateLegalPageSchema,
} from "../schemas/legalPage.schema.js";

const MessageSchema = Type.Object({ message: Type.String() });

export default async function legalPageRoutes(app: FastifyInstance) {
  app.get("", {
    schema: { response: { 200: Type.Array(LegalPageSummarySchema) } },
    handler: getLegalPages,
  });

  app.get("/:slug", {
    schema: { params: LegalPageParamsSchema, response: { 200: LegalPageSchema, 404: MessageSchema } },
    handler: getLegalPage,
  });

  app.put("/:slug", {
    preHandler: [app.requireAdmin],
    schema: {
      params: LegalPageParamsSchema,
      body: UpdateLegalPageSchema,
      response: { 200: LegalPageSchema, 404: MessageSchema },
    },
    handler: updateLegalPage,
  });
}
