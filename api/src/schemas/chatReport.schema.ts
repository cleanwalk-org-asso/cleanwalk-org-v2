import { Type, Static } from "@sinclair/typebox";

export const ChatMessageParamsSchema = Type.Object({
  messageId: Type.Integer(),
});

export const ReportChatMessageSchema = Type.Object({
  reason: Type.Optional(Type.String({ maxLength: 500 })),
});

const PersonSchema = Type.Object({
  id: Type.Union([Type.Number(), Type.Null()]),
  name: Type.String(),
});

// Un message signalé et tous ses signalements, pour l'admin.
export const ReportedChatMessageSchema = Type.Object({
  messageId: Type.Number(),
  // Texte d'origine, sans la censure du chat : l'admin doit voir ce qui a été écrit.
  text: Type.String(),
  sentAt: Type.String({ format: "date-time" }),
  author: PersonSchema,
  cleanwalk: Type.Object({ id: Type.Number(), name: Type.String() }),
  lastReportedAt: Type.String({ format: "date-time" }),
  reports: Type.Array(
    Type.Object({
      id: Type.Number(),
      reason: Type.Union([Type.String(), Type.Null()]),
      createdAt: Type.String({ format: "date-time" }),
      reporter: PersonSchema,
    }),
  ),
});

export type ReportChatMessageInput = Static<typeof ReportChatMessageSchema>;
