import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, test } from "node:test";

// A stand-in Paperclip API that records what the MCP server sends it.
const apiRequests = [];
const fakeApi = http.createServer((req, res) => {
  apiRequests.push({ method: req.method, url: req.url, authorization: req.headers.authorization });
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ id: "agent-1", name: "Test agent" }));
});

let app;
let baseUrl;

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
}

function rpc(method, params, id = 1) {
  return fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
}

// The transport answers a POST with a single-event SSE stream.
async function rpcResult(method, params) {
  const res = await rpc(method, params);
  assert.equal(res.status, 200);
  const text = await res.text();
  const data = text.split("\n").find((line) => line.startsWith("data: "));
  assert.ok(data, `no data line in response: ${text}`);
  return JSON.parse(data.slice("data: ".length));
}

before(async () => {
  const apiUrl = await listen(fakeApi);
  process.env.PAPERCLIP_API_URL = apiUrl;
  process.env.PAPERCLIP_API_KEY = "test-key";
  const { createApp } = await import("../app.js");
  app = createApp();
  baseUrl = await listen(app);
});

after(() => {
  app.closeAllConnections();
  app.close();
  fakeApi.close();
});

describe("transport", () => {
  test("GET /health reports ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  test("initialize returns no session id", async () => {
    const res = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("mcp-session-id"), null);
    await res.text();
  });

  test("tools/list works without an initialize handshake", async () => {
    const body = await rpcResult("tools/list", {});
    const names = body.result.tools.map((tool) => tool.name);
    assert.ok(names.includes("paperclipMe"));
    assert.ok(names.includes("paperclipListIssues"));
  });

  test("GET /mcp is rejected: no standalone SSE stream", async () => {
    const res = await fetch(`${baseUrl}/mcp`, { headers: { Accept: "text/event-stream" } });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "POST");
  });

  test("legacy /sse and /messages endpoints do not exist", async () => {
    assert.equal((await fetch(`${baseUrl}/sse`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/messages/`, { method: "POST" })).status, 404);
  });
});

describe("tools", () => {
  test("paperclipMe calls the Paperclip API with the bearer token", async () => {
    apiRequests.length = 0;
    const body = await rpcResult("tools/call", { name: "paperclipMe", arguments: {} });
    assert.equal(body.result.isError, undefined);
    assert.match(body.result.content[0].text, /Test agent/);
    assert.deepEqual(apiRequests, [
      { method: "GET", url: "/api/agents/me", authorization: "Bearer test-key" },
    ]);
  });
});
