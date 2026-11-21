# Quorrel attester. Build from the repository root:
#   fly deploy --config services/attester/fly.toml --dockerfile services/attester/Dockerfile .
FROM node:22-slim AS build
WORKDIR /app
# Non-interactive: without CI=true, pnpm's --prod reinstall silently skips pruning dev dependencies.
ENV CI=true
RUN corepack enable && corepack prepare pnpm@10.20.0 --activate
# Manifests first so dependency layers cache between deploys.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY services/attester/package.json services/attester/
RUN pnpm install --frozen-lockfile --filter attester...
COPY services/attester/tsconfig.json services/attester/
COPY services/attester/src services/attester/src
RUN pnpm --filter attester build
# Drop dev dependencies (tsx, vitest, typescript) from the runtime image.
RUN pnpm install --frozen-lockfile --filter attester... --prod

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/services/attester/node_modules ./services/attester/node_modules
COPY --from=build --chown=node:node /app/services/attester/dist ./services/attester/dist
COPY --from=build --chown=node:node /app/services/attester/package.json ./services/attester/
# State lives on the mounted volume; run as the unprivileged node user.
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/services/attester
EXPOSE 8787
CMD ["node", "dist/index.js"]
