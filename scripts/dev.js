import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const api = spawn(process.execPath, ["backend/src/server.js"], {
  cwd: root,
  stdio: ["inherit", "inherit", "inherit", "ipc"],
  env: { ...process.env, YZY_API_AUTO_PORT: "1" },
});
const children = [api];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (api.connected) api.disconnect();
  for (const child of children) if (child !== api) child.kill();
  process.exitCode = code;
}
function watch(child) {
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => stop(code ?? 0));
}
watch(api);
api.once("message", (message) => {
  if (stopping || message?.type !== "ready") return;
  const client = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", ...process.argv.slice(2)],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, API_PORT: String(message.port) },
    },
  );
  children.push(client);
  watch(client);
});
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
