// Runs before every test file: points the app at the test containers and
// replaces the outside services (email) with mocks.
import { inject, vi } from "vitest";

process.env.DATABASE_URL = inject("databaseUrl");
process.env.REDIS_URL = inject("redisUrl");
process.env.JWT_SECRET = "test-jwt-secret-test-jwt-secret";
process.env.NODE_ENV = "test";
process.env.FRONTEND_URL = "http://localhost:3000";
process.env.CALLBACK_URL = "http://localhost:8080/auth/login/google/callback";
process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
// The S3 plugin refuses to start without credentials; uploads are not sent in tests.
process.env.S3_ACCESS_KEY_ID = "test";
process.env.S3_SECRET_ACCESS_KEY = "test";
process.env.S3_ENDPOINT = "http://s3.test";
process.env.S3_BUCKET = "test-bucket";
process.env.S3_PUBLIC_URL = "https://s3.test";

vi.mock("../src/utils/mailer.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/utils/mailer.js")>();
  return { ...original, sendMail: vi.fn().mockResolvedValue(undefined) };
});
