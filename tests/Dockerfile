# The image tag must match the @playwright/test version in package.json.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /app/tests
COPY tests/package.json tests/package-lock.json ./
RUN npm ci
COPY packages /app/packages
COPY content /app/content
COPY tests ./
CMD ["npx", "playwright", "test"]
