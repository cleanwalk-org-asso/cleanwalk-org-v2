import { FastifyInstance } from "fastify";
import { getAllUsers, getUserById, updateUser, switchUserRole, deleteUser } from "../controllers/user.controller.js";
import { 
  UpdateUserSchema, 
  SwitchRoleSchema,
  UserResponseSchema, 
  UsersResponseSchema, 
  UsersQuerySchema,
  UserParamsSchema,
  DeleteUserSchema,
  ErrorResponseSchema 
} from "../schemas/user.schema.js";

export default async function userRoutes(app: FastifyInstance) {
  app.get("", {
    preHandler: [app.requireAdmin],
    schema: {
      querystring: UsersQuerySchema,
      response: {
        200: UsersResponseSchema,
        500: ErrorResponseSchema,
      },
    },
  }, getAllUsers);

  app.get("/:id", {
    preHandler: [app.authorizeUser],
    schema: {
      params: UserParamsSchema,
      response: {
        200: UserResponseSchema,
        404: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
  }, getUserById);

  app.put("/:id", {
    preHandler: [app.authorizeUser],
    schema: {
      params: UserParamsSchema,
      body: UpdateUserSchema,
      response: {
        200: UserResponseSchema,
        404: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
  }, updateUser);

  app.put("/:id/role", {
    preHandler: [app.authorizeUser],
    schema: {
      params: UserParamsSchema,
      body: SwitchRoleSchema,
      response: {
        200: UserResponseSchema,
        403: ErrorResponseSchema,
        404: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
  }, switchUserRole);

  app.delete("/:id", {
    preHandler: [app.authorizeUser],
    schema: {
      params: UserParamsSchema,
      body: DeleteUserSchema,
      response: {
        400: ErrorResponseSchema,
        403: ErrorResponseSchema,
        404: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
  }, deleteUser);  
}
