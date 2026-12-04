# ─── Build stage ───────────────────────────────────────────────
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN apk add --no-cache python3 make g++ && corepack enable pnpm && pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
COPY site/console/report-metrics.* site/console/report-decision.* site/console/report-guides.* site/console/action-plan.* ./site/console/
COPY site/preview.* site/i18n.* ./site/
COPY site/fr/server-tables.* ./site/fr/
COPY site/console/customer-journey-model.* ./site/console/

RUN pnpm run build

# ─── Production stage ─────────────────────────────────────────
FROM node:24-alpine

# Security: run as non-root
RUN addgroup -g 1001 -S nodejs && \
    adduser -S mcp -u 1001 -G nodejs

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN apk add --no-cache libstdc++ \
    && apk add --no-cache --virtual .build-deps python3 make g++ \
    && corepack enable pnpm \
    && pnpm install --prod --frozen-lockfile \
    && rm -rf "$(pnpm store path)" \
    && apk del .build-deps

COPY --from=builder /app/dist ./dist
COPY assets/logo-128.png ./assets/logo-128.png
COPY assets/inter ./assets/inter
COPY assets/report-art ./assets/report-art
COPY site/console/report-metrics.js site/console/report-decision.js site/console/report-guides.js site/console/action-plan.js ./site/console/
COPY site/preview.js site/i18n.js ./site/
COPY site/fr/server-tables.js ./site/fr/server-tables.js
COPY site/reports/opendpe.json ./site/reports/opendpe.json
COPY site/console/customer-journey-model.js ./site/console/customer-journey-model.js

# Create directory for secrets (optional volume)
RUN mkdir -p /secrets /data && chown -R mcp:nodejs /secrets /data

USER mcp

ENV NODE_ENV=production
ENV TRANSPORT=http
ENV PORT=3000
ENV HOST=0.0.0.0

EXPOSE 3000

# Healthcheck for orchestrators (Fly, Railway, Kubernetes...)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "dist/index.js", "--transport", "http"]
