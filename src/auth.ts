import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";

import { db } from "@/lib/db";
import { dummyVerify, verifyPassword } from "@/lib/auth/password";
import { hitRateLimit, LIMITS } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { sha256Hex } from "@/lib/crypto/hash";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(256),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Owner accounts use email + password (single-owner app). Sessions are signed/encrypted JWTs.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  pages: { signIn: "/login", error: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const limiter = await hitRateLimit(
          `login:${sha256Hex(`${email}|${ip}`)}`,
          LIMITS.login.limit,
          LIMITS.login.windowSeconds,
        );
        if (!limiter.allowed) throw new TooManyAttempts();

        const user = await db.user.findUnique({
          where: { email },
          select: { id: true, email: true, name: true, passwordHash: true, disabledAt: true },
        });
        if (!user) {
          await dummyVerify();
          return null;
        }
        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) {
          await audit({ userId: user.id, action: "auth.login_failed", entityType: "User", entityId: user.id });
          return null;
        }
        if (user.disabledAt) {
          await audit({ userId: user.id, action: "auth.login_disabled", entityType: "User", entityId: user.id });
          return null;
        }
        await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        await audit({ userId: user.id, action: "auth.login", entityType: "User", entityId: user.id });
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});
