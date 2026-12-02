import { createApiServer } from "./app.js";

const port = Number(process.env.API_PORT || 3001);
const server = createApiServer();
server.on("listening", () => {
  const actualPort = server.address().port;
  console.log(`YZY Express API: http://127.0.0.1:${actualPort}/api`);
  console.log(`Swagger UI: http://127.0.0.1:${actualPort}/api/docs`);
  process.send?.({ type: "ready", port: actualPort });
});
server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && process.env.YZY_API_AUTO_PORT === "1") {
    console.log(`Port ${port} is busy. Selecting an available API port…`);
    server.listen(0, "127.0.0.1");
    return;
  }
  console.error(`Cannot start YZY API: ${error.message}`);
  process.exitCode = 1;
  if (process.connected) process.disconnect();
});
server.listen(port, "127.0.0.1");
let closing = false;
function stop() {
  if (closing) return;
  closing = true;
  server.close(() => {
    if (process.connected) process.disconnect();
  });
}
for (const event of ["SIGINT", "SIGTERM", "disconnect"]) {
  process.once(event, stop);
}
