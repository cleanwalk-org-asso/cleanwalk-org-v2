import { FastifyInstance } from "fastify";
import { getAdmin, loginAdmin, logoutUser } from "../controllers/admin.controller.js";
import { LoginSchema } from "../schemas/auth.schema.js";
import { Type } from "@sinclair/typebox";
import { createProfanityWord, deleteProfanityWord, getProfanityWords, testProfanity } from "../controllers/profanityWord.controller.js";
import {
  CreateProfanityWordSchema,
  ProfanityWordParamsSchema,
  ProfanityWordSchema,
  TestProfanitySchema,
} from "../schemas/profanityWord.schema.js";

import {
  deleteChatMessage,
  dismissChatReports,
  getReportedChatMessages,
} from "../controllers/chatReport.controller.js";
import { ChatMessageParamsSchema, ReportedChatMessageSchema } from "../schemas/chatReport.schema.js";
import { approveArticle, listArticleReviews, rejectArticle } from "../controllers/articleReview.controller.js";
import { ArticleParamsSchema, ArticleReviewSchema, RejectArticleSchema } from "../schemas/article.schema.js";

const MessageSchema = Type.Object({ message: Type.String() });

  // Route prep pour stocker le rôle dans un cookie avant le login Google
export default async function authRoutes(app: FastifyInstance) {
  
  app.post(
    "/login",
    {
      schema: {
        body: LoginSchema,
      },
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
        },
      },
    },
    loginAdmin,
  );

  app.post("/logout", logoutUser);

  app.get("/me", getAdmin);

  // Mots et expressions du filtre du chat. Chaque modification recharge le filtre aussitôt.
  app.get("/profanity-words", {
    preHandler: [app.requireAdmin],
    schema: { response: { 200: Type.Array(ProfanityWordSchema) } },
    handler: getProfanityWords,
  });

  app.post("/profanity-words", {
    preHandler: [app.requireAdmin],
    schema: {
      body: CreateProfanityWordSchema,
      response: {
        201: Type.Object({ message: Type.String(), word: ProfanityWordSchema }),
        400: MessageSchema,
        409: MessageSchema,
      },
    },
    handler: createProfanityWord,
  });

  app.post("/profanity-words/test", {
    preHandler: [app.requireAdmin],
    schema: { body: TestProfanitySchema, response: { 200: Type.Object({ censored: Type.String() }) } },
    handler: testProfanity,
  });

  app.delete("/profanity-words/:id", {
    preHandler: [app.requireAdmin],
    schema: { params: ProfanityWordParamsSchema, response: { 200: MessageSchema, 404: MessageSchema } },
    handler: deleteProfanityWord,
  });

  // Modération du chat : messages signalés par les utilisateurs
  app.get("/chat-reports", {
    preHandler: [app.requireAdmin],
    schema: { response: { 200: Type.Array(ReportedChatMessageSchema) } },
    handler: getReportedChatMessages,
  });

  app.post("/chat-reports/:messageId/dismiss", {
    preHandler: [app.requireAdmin],
    schema: { params: ChatMessageParamsSchema, response: { 200: MessageSchema, 404: MessageSchema } },
    handler: dismissChatReports,
  });

  app.delete("/chat-messages/:messageId", {
    preHandler: [app.requireAdmin],
    schema: { params: ChatMessageParamsSchema, response: { 200: MessageSchema, 404: MessageSchema } },
    handler: deleteChatMessage,
  });

  // Validation des articles écrits par les utilisateurs
  app.get("/article-reviews", {
    preHandler: [app.requireAdmin],
    schema: { response: { 200: Type.Array(ArticleReviewSchema) } },
    handler: listArticleReviews,
  });

  app.post("/article-reviews/:articleId/approve", {
    preHandler: [app.requireAdmin],
    schema: { params: ArticleParamsSchema, response: { 200: MessageSchema, 404: MessageSchema } },
    handler: approveArticle,
  });

  app.post("/article-reviews/:articleId/reject", {
    preHandler: [app.requireAdmin],
    schema: { params: ArticleParamsSchema, body: RejectArticleSchema, response: { 200: MessageSchema, 400: MessageSchema, 404: MessageSchema } },
    handler: rejectArticle,
  });
}
