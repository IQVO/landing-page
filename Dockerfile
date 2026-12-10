# syntax=docker/dockerfile:1.7
#
# IQVO landing page, fleet-standard packaging: multi-stage (node build -> nginx-unprivileged
# runtime, uid 101, port 8080), digest-pinned bases shared with the ecosystem image,
# static output served read-only. No runtime dependency, no Node in the final image.
#
#   docker build -t iqvo-landing-page --build-arg SITE_URL=https://iqvo.example.com .
#   docker run --rm -p 8080:8080 iqvo-landing-page

# --- build stage ---
FROM node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS build
WORKDIR /app
ARG SITE_URL=""
ARG DOCS_URL=""
ENV SITE_URL=${SITE_URL} DOCS_URL=${DOCS_URL}
COPY package.json site.config.json ./
COPY data ./data
COPY scripts ./scripts
COPY src ./src
RUN node scripts/build.mjs && node scripts/check.mjs

# --- runtime stage ---
FROM nginxinc/nginx-unprivileged:1.31-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e AS runtime
# Override the base image's inherited created/revision labels with this build's own.
ARG GIT_SHA=unknown
ARG BUILD_DATE=unknown
LABEL org.opencontainers.image.revision="${GIT_SHA}" \
      org.opencontainers.image.created="${BUILD_DATE}"
LABEL org.opencontainers.image.title="IQVO landing page" \
      org.opencontainers.image.description="Static IQVO landing page served by nginx. A domain-driven design study, not a product." \
      org.opencontainers.image.source="https://github.com/IQVO/landing-page" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.vendor="IQVO"
USER 0
RUN apk upgrade --no-cache && mkdir -p /etc/nginx/snippets
# 101 is the nginx user of nginx-unprivileged (numeric so the host/orchestrator can verify non-root)
USER 101
COPY deploy/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
