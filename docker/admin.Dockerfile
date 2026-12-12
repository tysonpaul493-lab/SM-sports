FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
WORKDIR /app

FROM base AS builder
ENV STANDALONE_BUILD=true
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY admin ./admin
RUN pnpm install --no-frozen-lockfile
RUN pnpm exec turbo run build --filter=@sm-sports/admin

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
COPY --from=builder /app/admin/.next/standalone ./
COPY --from=builder /app/admin/.next/static ./admin/.next/static
COPY --from=builder /app/admin/public ./admin/public
EXPOSE 3001
CMD ["node", "admin/server.js"]
