import { FastifyInstance } from "fastify";
import { Type } from "@sinclair/typebox";
import {
  getCleanwalkById,
  getAllCleanwalks,
  getCurrentCleanwalks,
  getPastCleanwalks,
  getMyCleanwalks,
  getCleanwalkUsersForHost,
  checkUserParticipation,
  createCleanwalk,
  joinCleanwalk,
  updateCleanwalk,
  deleteCleanwalk,
  leaveCleanwalk,
  requireHostOrAdmin
} from "../controllers/cleanwalk.controller.js";
import {
  CleanwalkSchema,
  CleanwalkParticipantUserSchema,
  CreateCleanwalkSchema,
  SoloCleanwalkSchema,
  UpdateCleanwalkSchema
} from "../schemas/cleanwalk.schema.js";
import { reportChatMessage } from "../controllers/chatReport.controller.js";
import { ChatMessageParamsSchema, ReportChatMessageSchema } from "../schemas/chatReport.schema.js";

export default async function cleanwalkRoutes(fastify: FastifyInstance) {
  fastify.get("/me", {
    preHandler: [fastify.authenticate],
    schema: {
      response: { 200: Type.Array(CleanwalkSchema) },
    },
    handler: getMyCleanwalks,
  });

  fastify.get("/current", {
    schema: {
      response: { 200: Type.Array(CleanwalkSchema) },
    },
    handler: getCurrentCleanwalks,
  });

  fastify.get("/past", {
    schema: {
      response: { 200: Type.Array(CleanwalkSchema) },
    },
    handler: getPastCleanwalks,
  });

  fastify.get("/:cleanwalkId", {
    preHandler: [fastify.getUserId],
    schema: {
      params: Type.Object({ cleanwalkId: Type.Integer() }),
      querystring: Type.Object({ user_id: Type.Optional(Type.Integer()) }),
      response: { 200: SoloCleanwalkSchema, 404: Type.Object({ message: Type.String() }) },
    },
    handler: getCleanwalkById,
  });

  fastify.get("/:cleanwalkId/users", {
    preHandler: [fastify.authenticate],
    schema: {
      params: Type.Object({ cleanwalkId: Type.Integer() }),
      response: {
        200: Type.Array(CleanwalkParticipantUserSchema),
        401: Type.Object({ message: Type.String() }),
        403: Type.Object({ message: Type.String() }),
        404: Type.Object({ message: Type.String() })
      },
    },
    handler: getCleanwalkUsersForHost,
  });

  fastify.get("", {
    schema: {
      response: { 200: Type.Array(CleanwalkSchema) },
    },
    handler: getAllCleanwalks,
  });

  fastify.get("/check_user_participation", {
    schema: {
      querystring: Type.Object({ user_id: Type.Integer(), cleanwalk_id: Type.Integer() }),
      response: { 200: Type.Object({ is_participant: Type.Boolean(), is_host: Type.Optional(Type.Boolean()), nb_person: Type.Optional(Type.Integer()) }), 400: Type.Object({ message: Type.String() }) },
    },
    handler: checkUserParticipation,
  });

  fastify.post("", {
    preHandler: [fastify.authenticate],
    schema: {
      body: CreateCleanwalkSchema,
      response: { 201: Type.Object({ message: Type.String() }) },
    },
    handler: createCleanwalk,
  });

  fastify.post("/join", {
    preHandler: [fastify.authenticate],
    schema: {
      body: Type.Object({ cleanwalk_id: Type.Integer(), user_id: Type.Integer(), nb_person: Type.Integer() }),
      response: { 201: Type.Object({ message: Type.String() }) },
    },
    handler: joinCleanwalk,
  });

  fastify.put("/:cleanwalkId", {
    preHandler: [requireHostOrAdmin],
    schema: {
      params: Type.Object({ cleanwalkId: Type.Integer() }),
      body: UpdateCleanwalkSchema,
      response: { 200: Type.Object({ message: Type.String() }), 404: Type.Object({ message: Type.String() }) },
    },
    handler: updateCleanwalk,
  });

  fastify.delete("/:cleanwalkId", {
    preHandler: [requireHostOrAdmin],
    schema: {
      params: Type.Object({ cleanwalkId: Type.Integer() }),
      response: { 200: Type.Object({ message: Type.String() }), 404: Type.Object({ message: Type.String() }) },
    },
    handler: deleteCleanwalk,
  });

  fastify.delete("/leave", {
    preHandler: [fastify.authenticate],
    schema: {
      body: Type.Object({ cleanwalk_id: Type.Integer(), user_id: Type.Integer() }),
      response: { 200: Type.Object({ message: Type.String() }), 404: Type.Object({ message: Type.String() }) },
    },
    handler: leaveCleanwalk,
  });

  // Signalement d'un message du chat, visible ensuite dans l'admin
  fastify.post("/messages/:messageId/report", {
    preHandler: [fastify.authenticate],
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    schema: {
      params: ChatMessageParamsSchema,
      body: Type.Optional(ReportChatMessageSchema),
      response: {
        201: Type.Object({ message: Type.String() }),
        400: Type.Object({ message: Type.String() }),
        404: Type.Object({ message: Type.String() }),
      },
    },
    handler: reportChatMessage,
  });
}
