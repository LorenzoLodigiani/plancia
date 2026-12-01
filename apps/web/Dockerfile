# The web app as one image, for any host that runs a container. Build it from the root of the repo:
#
#   docker build -f apps/web/Dockerfile -t plancia-web .
#   docker run -p 3000:3000 --env-file apps/web/.env.local plancia-web
#
# No key goes into the image: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY
# and PLANCIA_TIME_ZONE are read when the container starts (no client component reads them).
ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
# The manifests first, so that the dependencies are a layer of their own.
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/cli/package.json packages/cli/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @plancia/web --include-workspace-root=false --no-audit --no-fund
COPY packages/core packages/core
COPY apps/web apps/web
RUN PLANCIA_STANDALONE=1 npm run build -w @plancia/web

FROM node:${NODE_VERSION}-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
