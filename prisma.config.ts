// Prisma ORM 7 configuration.
// Prisma 7 does not load .env files automatically, so we load the same files Next.js uses.
import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

loadEnv({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  datasource: {
    // DIRECT_DATABASE_URL (optional) bypasses a connection pooler for migrations (e.g. Neon).
    url: process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "",
  },
});
