FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
WORKDIR /app

FROM base AS builder
ENV STANDALONE_BUILD=true
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY store ./store
RUN pnpm install --no-frozen-lockfile
RUN pnpm exec turbo run build --filter=@sm-sports/storefront

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/store/.next/standalone ./
COPY --from=builder /app/store/.next/static ./store/.next/static
COPY --from=builder /app/store/public ./store/public
EXPOSE 3000
CMD ["node", "store/server.js"]
