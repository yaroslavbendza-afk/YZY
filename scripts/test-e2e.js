import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";
import { createApiServer } from "../server/api.js";

const directory = await mkdtemp(join(tmpdir(), "yzy-mock-e2e-"));
const dataFile = join(directory, "db.json");
const api = createApiServer({ dataFile });
let client;

try {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  process.env.API_PORT = String(api.address().port);

  client = await createServer({ server: { host: "127.0.0.1", port: 5179 } });
  await client.listen();
  const baseUrl = `http://127.0.0.1:${client.httpServer.address().port}`;
  console.log(`E2E test server: ${baseUrl} (temporary database)`);

  const env = { ...process.env, CYPRESS_BASE_URL: baseUrl };
  delete env.ELECTRON_RUN_AS_NODE;

  const cypress = spawn(
    process.execPath,
    ["node_modules/cypress/bin/cypress", "run", ...process.argv.slice(2)],
    { env, stdio: "inherit" },
  );
  const [code] = await once(cypress, "exit");
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client?.close();
  if (api.listening) await new Promise((resolve) => api.close(resolve));
  await rm(dataFile, { force: true });
  await rm(`${dataFile}.tmp`, { force: true });
  await rmdir(directory);
}
