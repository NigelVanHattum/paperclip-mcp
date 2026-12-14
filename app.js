import http from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createPaperclipMcpServer } from "@paperclipai/mcp-server";

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

// Stateless Streamable HTTP: every POST gets a fresh server and transport, so no
// initialize handshake or Mcp-Session-Id is needed (Obot v0.27.0+ requires this).
async function handleMcp(req, res) {
  if (req.method !== "POST") {
    sendJson(
      res,
      405,
      { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null },
      { Allow: "POST" },
    );
    return;
  }

  const { server } = createPaperclipMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}

export function createApp() {
  // Fails at startup, not on the first request, when PAPERCLIP_API_URL or PAPERCLIP_API_KEY is missing.
  createPaperclipMcpServer();

  return http.createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/mcp") {
      handleMcp(req, res).catch((error) => {
        console.error("MCP request failed:", error);
        if (!res.headersSent) {
          sendJson(res, 500, {
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          });
        }
      });
    } else if (path === "/health" && req.method === "GET") {
      sendJson(res, 200, { status: "ok" });
    } else {
      sendJson(res, 404, { error: "Not found" });
    }
  });
}
