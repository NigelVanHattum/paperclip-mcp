# Paperclip MCP Server

The official [Paperclip MCP server](https://github.com/paperclipai/paperclip/tree/master/packages/mcp-server)
(`@paperclipai/mcp-server`), packaged as a Docker container for hosting on [Obot](https://obot.ai)
or any MCP host that speaks Streamable HTTP.

Upstream ships the server as a stdio-only npx package. On Obot's npx runtime every pod start installs it
from scratch, which takes longer than the 30-second discovery limit
([obot-platform/obot#8733](https://github.com/obot-platform/obot/issues/8733)). This image installs a
pinned version at build time and serves it over stateless Streamable HTTP. The tools come unchanged
from upstream.

## Configuration

| Variable | Required | Description |
|---|---|---|
| `PAPERCLIP_API_URL` | yes | Base URL of your Paperclip instance; `/api` is added automatically |
| `PAPERCLIP_API_KEY` | yes | Bearer token for `/api` requests. Its permissions decide what the tools can see and change |
| `PAPERCLIP_COMPANY_ID` | no | Default company for company-scoped tools |
| `PAPERCLIP_AGENT_ID` | no | Default agent for the checkout helpers |
| `SERVER_HOST` | no | Bind host (default `0.0.0.0`) |
| `SERVER_PORT` | no | Bind port (default `8000`) |

The server exits at startup if `PAPERCLIP_API_URL` or `PAPERCLIP_API_KEY` is missing.

## Running

### docker-compose

```bash
cp .env.example .env   # then edit values
docker compose up --build
```

### docker

```bash
docker build -t paperclip-mcp .
docker run -p 8000:8000 \
  -e PAPERCLIP_API_URL=https://paperclip.example.com \
  -e PAPERCLIP_API_KEY=... \
  paperclip-mcp
```

The server then exposes:

- `POST /mcp`: MCP Streamable HTTP endpoint, stateless. No `initialize` handshake and no
  `Mcp-Session-Id` are needed (point your MCP host here; Obot v0.27.0+ requires it)
- `GET /health`: liveness check

There is no SSE transport and no standalone `GET /mcp` stream.

## Deploying to Obot

1. Build and push the image (the included GitHub Actions workflow publishes
   `ghcr.io/nigelvanhattum/paperclip-mcp:latest` on push to `master`).
2. The Obot catalog entry lives in the `obot-mcp-repository` repo as `paperclip.yaml`.
3. In Obot, add the server and set `PAPERCLIP_API_URL`, `PAPERCLIP_API_KEY`, and optionally
   `PAPERCLIP_COMPANY_ID` / `PAPERCLIP_AGENT_ID`.

## Upstream version

`@paperclipai/mcp-server` is pinned exactly in `package.json`. Dependabot opens a PR for each upstream
release, and the tests run against it before the image is rebuilt. The server reports version `0.1.0`
in `initialize`, because upstream hardcodes it.

## Development

```bash
npm install
npm test
```

The Docker build runs the test suite as a build stage, so a failing test fails the image build.
