#!/usr/bin/env node
import { createApp } from "./app.js";

const host = process.env.SERVER_HOST || "0.0.0.0";
const port = Number(process.env.SERVER_PORT || 8000);

const app = createApp();
app.listen(port, host, () => {
  console.log(`Paperclip MCP server listening on http://${host}:${port}/mcp`);
});

// Node as PID 1 ignores SIGTERM unless it is handled.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    app.close(() => process.exit(0));
    app.closeAllConnections();
  });
}
