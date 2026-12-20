FROM oven/bun:1.3.6-alpine AS build

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build --mode production

FROM nginxinc/nginx-unprivileged:1.31.6-alpine3.24 AS runtime

ENV UNDAKIT_ENGINE_URL=http://undakit-engine:8000 \
    NGINX_ENVSUBST_FILTER="^(UNDAKIT_ENGINE_URL|UNDAKIT_CLOUD_URL)$"

COPY deploy/nginx.docker.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
