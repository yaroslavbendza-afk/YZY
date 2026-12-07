import { spawnSync } from "node:child_process";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The coverage plugin merges specs into out.json, so start each run fresh.
const project = new URL("../", import.meta.url);
const rawCoverage = new URL(".nyc_output/components/", project);
const coverageFile = new URL("out.json", rawCoverage);
mkdirSync(rawCoverage, { recursive: true });
writeFileSync(coverageFile, "{}");

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const result = spawnSync(
  process.execPath,
  [
    "node_modules/cypress/bin/cypress",
    "run",
    "--component",
    ...process.argv.slice(2),
  ],
  { env, stdio: "inherit", cwd: fileURLToPath(project) },
);

unlinkSync(coverageFile);
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
