import { Type, Static } from "@sinclair/typebox";

const NullableProfilePictureSchema = Type.Union([Type.String(), Type.Null()]);
const NullableEmailSchema = Type.Union([Type.String({ format: "email" }), Type.Null()]);

export const UpdateUserSchema = Type.Object({
  name: Type.Optional(Type.String({ minLength: 2 })),
  email: Type.Optional(Type.String({ format: "email" })),
  profilePicture: Type.Optional(Type.String()),
});

// PUT /users/:id/role. ADMIN is left out on purpose: nobody becomes an admin through the API.
export const SwitchRoleSchema = Type.Object({
  role: Type.Union([Type.Literal("USER"), Type.Literal("ASSOCIATION")]),
  name: Type.Optional(Type.String({ minLength: 2 })),
});

export const UserResponseSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  email: NullableEmailSchema,
  role: Type.Union([
    Type.Literal("USER"),
    Type.Literal("ADMIN"),
    Type.Literal("ASSOCIATION"),
  ]),
  createdAt: Type.String({ format: "date-time" }),
  profilePicture: NullableProfilePictureSchema,
});

const UserRoleSchema = Type.Union([
  Type.Literal("USER"),
  Type.Literal("ADMIN"),
  Type.Literal("ASSOCIATION"),
]);

// GET /users (admin). `roles` can be repeated: ?roles=ADMIN&roles=USER.
export const UsersQuerySchema = Type.Object({
  page: Type.Integer({ minimum: 1, default: 1 }),
  pageSize: Type.Integer({ minimum: 1, maximum: 100, default: 20 }),
  search: Type.Optional(Type.String({ maxLength: 100 })),
  roles: Type.Optional(Type.Array(UserRoleSchema)),
  sortBy: Type.Union(
    [Type.Literal("id"), Type.Literal("name"), Type.Literal("email"), Type.Literal("role"), Type.Literal("createdAt")],
    { default: "id" },
  ),
  sortDir: Type.Union([Type.Literal("asc"), Type.Literal("desc")], { default: "asc" }),
});

export const UsersResponseSchema = Type.Object({
  items: Type.Array(UserResponseSchema),
  total: Type.Integer(),
  page: Type.Integer(),
  pageSize: Type.Integer(),
});

export const UserParamsSchema = Type.Object({
  id: Type.String({ pattern: "^[0-9]+$" }),
});

export const DeleteUserSchema = Type.Object({
  password: Type.String({ minLength: 1 }),
});

export const ErrorResponseSchema = Type.Object({
  message: Type.String(),
});

export type UpdateUserInput = Static<typeof UpdateUserSchema>;
export type SwitchRoleInput = Static<typeof SwitchRoleSchema>;
export type UserResponse = Static<typeof UserResponseSchema>;
export type UserParams = Static<typeof UserParamsSchema>;
export type UsersQuery = Static<typeof UsersQuerySchema>;
export type DeleteUserInput = Static<typeof DeleteUserSchema>;
