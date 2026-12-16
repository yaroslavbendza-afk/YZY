import { createApiServer } from "./api.js";

const port = Number(process.env.API_PORT || 3001);
const server = createApiServer();
server.on("listening", () => {
  const actualPort = server.address().port;
  console.log(`YZY mock API: http://127.0.0.1:${actualPort}/api`);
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
});
server.listen(port, "127.0.0.1");
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
