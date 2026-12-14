# Build with the repository's exact Bun lockfile.
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Install only production dependencies from the same lockfile.
FROM oven/bun:1 AS production-dependencies
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

# Run the bundled Express server on the supported Node.js LTS runtime.
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY package.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.js ./server.js
COPY --from=build /app/firebase-applet-config.json ./firebase-applet-config.json
EXPOSE 8080
CMD ["node", "server.js"]
