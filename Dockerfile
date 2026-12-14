# Stage 1: test — run full suite; build fails if tests fail
FROM node:26-slim AS test
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app.js server.js ./
COPY test/ test/
RUN npm test

# Stage 2: runtime — production image, no dev files
FROM node:26-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY app.js server.js ./

# Non-root user shipped with the node image
USER node

# Config: PAPERCLIP_API_URL / PAPERCLIP_API_KEY (+ optional PAPERCLIP_COMPANY_ID / PAPERCLIP_AGENT_ID)
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://localhost:8000/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

ENTRYPOINT ["node", "server.js"]
