import { afterAll, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/linkedin_assistant_test";
process.env.APP_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
process.env.AUTH_SECRET = "integration-test-secret-integration-test-secret";
process.env.APP_URL = "http://localhost:3000";
process.env.LINKEDIN_CLIENT_ID = "test-client-id";
process.env.LINKEDIN_CLIENT_SECRET = "test-client-secret";
process.env.LINKEDIN_REDIRECT_URI = "http://localhost:3000/api/integrations/linkedin/callback";
process.env.ANTHROPIC_API_KEY = "sk-ant-test-not-a-real-key-0000000000";
delete process.env.TRIGGER_SECRET_KEY;
delete process.env.S3_BUCKET;

beforeEach(async () => {
  const { resetDatabase } = await import("../helpers/db");
  await resetDatabase();
  const { invalidateCredentialCache } = await import("@/lib/config/credentials");
  invalidateCredentialCache();
});

afterAll(async () => {
  const { db } = await import("@/lib/db");
  await db.$disconnect();
});
