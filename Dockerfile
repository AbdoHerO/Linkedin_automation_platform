# LinkedIn AI Automation Assistant — production image for a self-hosted VPS (see docs/DEPLOYMENT.md).
#
# Targets
#   runner   Next.js standalone server. The same image runs the scheduler loop
#            (scripts/cron-dispatch-loop.mjs) with a different command.
#   migrate  Prisma CLI + migrations; Jenkins runs it once per deployment (`prisma migrate deploy`).
#
# No secret is read at build time: every value comes from the runtime environment file
# (.env.production), which never enters the build context (.dockerignore).

ARG NODE_IMAGE=node:22-alpine

# ---------------------------------------------------------------------------------------------
# Dependencies (dev dependencies included: Prisma CLI, TypeScript and Tailwind are build tools).
# `npm ci` runs the postinstall `prisma generate`, so the schema and its config come first.
# ---------------------------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma's migration engine detects OpenSSL at runtime.
RUN apk add --no-cache openssl
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ---------------------------------------------------------------------------------------------
# Migrations: `docker compose run --rm autolink-migrate`
# ---------------------------------------------------------------------------------------------
FROM deps AS migrate
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

# ---------------------------------------------------------------------------------------------
# Build: standalone output keeps only the traced server files.
# ---------------------------------------------------------------------------------------------
FROM deps AS builder
COPY . .
ENV NEXT_OUTPUT=standalone \
    NODE_OPTIONS=--max-old-space-size=3072
RUN npm run build

# ---------------------------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --chown=node:node scripts/cron-dispatch-loop.mjs ./scripts/cron-dispatch-loop.mjs
# Local asset storage (used while S3 is not configured); mounted as a named volume in production.
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 3000
CMD ["node", "server.js"]
