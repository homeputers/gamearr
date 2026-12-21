FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates python3 unzip p7zip-full && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.15.1
FROM base AS build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json tsconfig.node.json turbo.json ./
COPY apps apps
COPY packages packages
RUN --mount=type=cache,id=gamearr-pnpm,target=/pnpm-store pnpm install --store-dir=/pnpm-store --frozen-lockfile && pnpm exec turbo build --filter=@gamearr/worker
FROM base AS runtime
LABEL org.opencontainers.image.source="https://github.com/homeputers/gamearr"
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY --from=build /app/apps/worker/package.json apps/worker/
COPY --from=build /app/packages/storage/package.json packages/storage/
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/domain/package.json packages/domain/
COPY --from=build /app/packages/adapters/package.json packages/adapters/
COPY --from=build /app/packages/storage/prisma packages/storage/prisma
RUN --mount=type=cache,id=gamearr-pnpm,target=/pnpm-store \
    pnpm install --prod --ignore-scripts --store-dir=/pnpm-store --frozen-lockfile \
    && pnpm storage-generate
COPY --from=build /app/apps/worker/dist apps/worker/dist
COPY --from=build /app/packages/storage/dist packages/storage/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/domain/dist packages/domain/dist
COPY --from=build /app/packages/adapters/dist packages/adapters/dist
COPY infra/release/import-set.py infra/release/import-set.py
ENV NODE_ENV=production
CMD ["node", "apps/worker/dist/main.js"]
