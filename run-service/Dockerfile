FROM node:24-alpine
# Only the CLI: the Docker daemon is the host's, reached through the mounted socket.
RUN apk add --no-cache docker-cli
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/content packages/content
COPY run-service/package.json run-service/
COPY web/package.json web/
RUN npm ci --omit=dev --workspace run-service
COPY run-service/src run-service/src
COPY content content
ENV NODE_ENV=production PORT=4000
CMD ["node", "run-service/src/server.ts"]
