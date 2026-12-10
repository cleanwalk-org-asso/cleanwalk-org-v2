import fastify, { FastifyServerOptions } from "fastify";
import prismaPlugin from "./plugins/prisma.js";
import userRoutes from "./routes/user.route.js";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import multipart from "@fastify/multipart";
import jwtPlugin from "./plugins/security.js";
import authRoutes from "./routes/auth.route.js";
import associationRoutes from "./routes/association.route.js";
import cityRoutes from "./routes/city.route.js";
import { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import loggingPlugin from "./plugins/logging.js";
import cleanwalkRoutes from "./routes/cleanwalk.route.js";
import { articleRoutes } from "./routes/article.route.js";
import uploadRoutes from "./routes/upload.route.js";
import s3Plugin from "./plugins/s3.js";
import profanityPlugin from "./plugins/profanity.js";
import oauthPlugin from '@fastify/oauth2';
import adminRoutes from "./routes/admin.route.js";
import fastifyRedis from '@fastify/redis';
import rateLimit from '@fastify/rate-limit'
import legalPageRoutes from "./routes/legalPage.route.js";
import { cleanwalkChatRoutes } from "./routes/cleanwalkChat.route.js";
import { CleanwalkChatController } from "./controllers/cleanwalkChat.controller.js";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type BuildAppOptions = {
  /** Pino options, or false to turn logging off (tests). */
  logger?: FastifyServerOptions["logger"];
};

const defaultLogger: FastifyServerOptions["logger"] = {
  level: "debug",
  transport: {
    target: "pino-pretty",
    options: {
      colorize: true,
      translateTime: "HH:MM:ss Z",
      ignore: "pid,hostname",
    },
  },
};

/** Builds the app with every plugin and route, without listening. */
export async function buildApp({ logger = defaultLogger }: BuildAppOptions = {}) {
  const server = fastify({ logger }).withTypeProvider<TypeBoxTypeProvider>();

  server.register(cors, {
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  // Par défaut la limite est celle du corps de requête (1 Mo) : trop peu pour une photo de téléphone.
  // L'image est ensuite réduite et convertie en WebP avant d'être stockée.
  server.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  server.register(prismaPlugin);
  server.register(profanityPlugin);
  server.register(swagger, {
    openapi: {
      info: {
        title: "API V2",
        version: "1.0.0",
      },
    },
  });
  server.register(swaggerUi, {
    routePrefix: "/docs",
  });
  server.register(jwtPlugin);
  server.register(loggingPlugin);

  // Masque de la doc Swagger les routes /admin et celles réservées aux admins
  server.addHook("onRoute", (route) => {
    const preHandlers = [route.preHandler].flat() as unknown[];
    if (route.url.startsWith("/admin") || preHandlers.includes(server.requireAdmin)) {
      route.schema = { ...route.schema, hide: true };
    }
  });

  server.register(oauthPlugin, {
    name: 'googleOAuth2',
    scope: ['email', 'profile'],
    credentials: {
      client: {
        id: process.env.GOOGLE_CLIENT_ID!,
        secret: process.env.GOOGLE_CLIENT_SECRET!
      },
      auth: oauthPlugin.GOOGLE_CONFIGURATION
    },
    // register a fastify url to start the redirect flow
    startRedirectPath: '/auth/google',
    callbackUri: process.env.CALLBACK_URL!,
  })

  server.decorate('config', {
    isProduction: process.env.NODE_ENV === 'production',
    FRONTEND_URL: process.env.FRONTEND_URL || 'http://127.0.0.1:3000',
    SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  });

  // Awaited: rateLimit below reads server.redis, which only exists once this plugin is loaded.
  await server.register(fastifyRedis, { url: process.env.REDIS_URL });

  await server.register(rateLimit, {
    global: false,
    redis: server.redis,
    addHeaders: {
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true,
      'retry-after': true,
    },
  })

  // Partagé entre le WebSocket du chat et les routes de modération de l'admin
  server.decorate("chat", new CleanwalkChatController(server));

  //routes
  server.register(userRoutes, { prefix: '/users' });
  server.register(authRoutes, { prefix: '/auth' });
  server.register(associationRoutes, { prefix: '/associations' });
  server.register(cityRoutes, { prefix: '/cities' });
  server.register(cleanwalkRoutes, { prefix: '/cleanwalks' });
  server.register(articleRoutes, { prefix: '/articles' });
  server.register(uploadRoutes, { prefix: '/upload' });
  server.register(adminRoutes, { prefix: '/admin' });
  server.register(legalPageRoutes, { prefix: '/legal-pages' });
  server.register(s3Plugin);
  await server.register(cleanwalkChatRoutes);

  server.get("/ping", async (request, reply) => {
    return "pong\n";
  });

  return server;
}
