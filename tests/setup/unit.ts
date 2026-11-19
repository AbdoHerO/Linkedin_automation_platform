import { vi } from "vitest";

// `server-only` throws outside the React server environment; tests run in plain Node.
vi.mock("server-only", () => ({}));

// Deterministic test secrets (never real credentials).
process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.AUTH_SECRET ??= "test-auth-secret-test-auth-secret-1234567890";
process.env.APP_URL ??= "http://localhost:3000";
process.env.LINKEDIN_CLIENT_ID ??= "test-client-id";
process.env.LINKEDIN_CLIENT_SECRET ??= "test-client-secret";
process.env.LINKEDIN_REDIRECT_URI ??= "http://localhost:3000/api/integrations/linkedin/callback";
