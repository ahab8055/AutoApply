FROM node:22-slim AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .
# Next rewrites are resolved at build time
ARG API_URL=http://api:3001
ENV API_URL=$API_URL
RUN pnpm --filter @autoapply/shared build \
 && pnpm --filter @autoapply/api build \
 && pnpm --filter @autoapply/web build

# shortcut: ships full workspace incl. dev deps; switch to `pnpm deploy --prod` if image size matters
FROM base AS api
ENV NODE_ENV=production
COPY --from=build /repo /repo
WORKDIR /repo/apps/api
# named volume inherits this ownership on first mount
RUN mkdir -p /repo/storage && chown node /repo/storage
USER node
CMD ["node", "dist/main.js"]

FROM node:22-slim AS web
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
USER node
CMD ["node", "apps/web/server.js"]
