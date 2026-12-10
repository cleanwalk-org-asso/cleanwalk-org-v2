import { FastifyInstance } from "fastify";
import websocket from "@fastify/websocket";

export async function cleanwalkChatRoutes(fastify: FastifyInstance) {
  // Le contrôleur est créé dans app.ts : l'admin s'en sert aussi pour retirer un message supprimé.
  const controller = fastify.chat;

  // 🔌 On enregistre le support WebSocket (version GitHub ou future v6)
  await fastify.register(websocket);

  // 🧠 Une route = une room (par ID)
  fastify.get("/ws/cleanwalk/:id", { websocket: true }, (connection, req) => {
    controller.handleConnection(connection, req as any);
  });
}
