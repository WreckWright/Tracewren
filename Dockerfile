FROM node:22-alpine AS builder

WORKDIR /app

# Install OpenSSL and libc6-compat required by Prisma & Next.js native binaries on Alpine
RUN apk add --no-cache openssl libc6-compat

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json project.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci

# Copy application source
COPY apps/ ./apps/
COPY packages/ ./packages/

# Provide build-time placeholder DB URLs (never baked into runner stage)
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/bbt?schema=bbt_core"
ENV DIRECT_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/bbt?schema=bbt_core"

# Generate Prisma Client and build both API and Web apps from their own directories
RUN cd /app/apps/api && npx prisma generate && npm run build \
  && cd /app/apps/web && npm run build \
  && rm -rf .next/cache

# Only what the servers need at run time. The Prisma CLI is an optional peer of @prisma/client, so prune keeps it.
RUN npm prune --omit=dev \
  && rm -rf node_modules/prisma node_modules/@prisma/config node_modules/.bin/prisma

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# The servers start with node itself, so npm and its own dependencies stay out of the image.
RUN apk upgrade --no-cache && apk add --no-cache openssl \
  && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*

COPY --from=builder /app/package.json /app/project.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/web/package.json ./apps/web/package.json
COPY --from=builder /app/apps/web/next.config.ts ./apps/web/next.config.ts
COPY --from=builder /app/apps/web/public ./apps/web/public
# Next.js writes its cache here; everything else stays owned by root and read-only for the servers.
COPY --from=builder --chown=node:node /app/apps/web/.next ./apps/web/.next

USER node

EXPOSE 3000 3001

# Healthy only while both servers answer; the API's own check also reads the database.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "Promise.all(['http://127.0.0.1:3000/','http://127.0.0.1:3001/api/v1/health'].map(u=>fetch(u,{signal:AbortSignal.timeout(4000)}))).then(r=>process.exit(r.every(x=>x.ok)?0:1),()=>process.exit(1))"]

CMD ["sh", "-c", "PORT=3001 node apps/api/dist/main.js & cd apps/web && exec node ../../node_modules/next/dist/bin/next start -p 3000"]
