# Build only the Forms app. Set Dokploy's build directory to `forms/`.
FROM oven/bun:1.3.6-alpine AS build

WORKDIR /app

# Keep dependency installation cacheable when application files change.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . ./
RUN bun run build

# The runtime serves static assets and proxies API requests to Engine/Cloud.
FROM nginxinc/nginx-unprivileged:1.31.6-alpine3.24 AS runtime

COPY --from=oven/bun:1.3.6-alpine /usr/local/bin/bun /usr/local/bin/bun

ENV UNDAKIT_ENGINE_URL=http://undakit-engine:8000 \
    HOJA_POSTHOG_API_HOST=https://us.i.posthog.com \
    HOJA_POSTHOG_PROJECT_KEY= \
    NGINX_ENVSUBST_FILTER="^(UNDAKIT_ENGINE_URL|UNDAKIT_CLOUD_URL|HOJA_POSTHOG_API_HOST|HOJA_POSTHOG_PROJECT_KEY)$"

COPY deploy/nginx.docker.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY server/ /app/server/
COPY src/storefront-domain.ts /app/src/storefront-domain.ts
COPY --chmod=755 server/entrypoint.sh /app/entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz && wget -q -O /dev/null http://127.0.0.1:3001/_healthz || exit 1
