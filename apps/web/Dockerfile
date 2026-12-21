FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.15.1
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json turbo.json ./
COPY apps apps
COPY packages packages
RUN --mount=type=cache,id=gamearr-pnpm,target=/pnpm-store pnpm install --store-dir=/pnpm-store --frozen-lockfile && pnpm exec turbo build --filter=@gamearr/web
FROM caddy:2-alpine
LABEL org.opencontainers.image.source="https://github.com/homeputers/gamearr"
COPY infra/release/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
