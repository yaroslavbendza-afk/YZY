import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { createApiServer } from "./app.js";
import { openPostgresStore } from "./storage/postgres-store.js";

try {
  loadEnvFile(fileURLToPath(new URL("../../.env.local", import.meta.url)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const port = Number(process.env.API_PORT || process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";
const store = process.env.DATABASE_URL
  ? await openPostgresStore(process.env.DATABASE_URL)
  : undefined;
const server = createApiServer({ store });
server.on("listening", () => {
  const actualPort = server.address().port;
  console.log(`YZY Express API: http://127.0.0.1:${actualPort}/api`);
  console.log(`Swagger UI: http://127.0.0.1:${actualPort}/api/docs`);
  console.log(`Storage: ${store ? "PostgreSQL" : "local JSON"}`);
  process.send?.({ type: "ready", port: actualPort });
});
server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && process.env.YZY_API_AUTO_PORT === "1") {
    console.log(`Port ${port} is busy. Selecting an available API port…`);
    server.listen(0, host);
    return;
  }
  console.error(`Cannot start YZY API: ${error.message}`);
  process.exitCode = 1;
  stop();
});
server.listen(port, host);
let closing = false;
function stop() {
  if (closing) return;
  closing = true;
  server.close(async () => {
    try {
      await store?.close();
    } catch (error) {
      console.error("Cannot close PostgreSQL:", error.message);
      process.exitCode = 1;
    } finally {
      if (process.connected) process.disconnect();
    }
  });
}
for (const event of ["SIGINT", "SIGTERM", "disconnect"]) {
  process.once(event, stop);
}
