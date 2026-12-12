FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY api ./api
RUN pnpm install --no-frozen-lockfile
RUN pnpm turbo run build --filter=@sm-sports/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/api ./api
EXPOSE 4000
CMD ["node", "api/dist/src/main.js"]
