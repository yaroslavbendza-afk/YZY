import { readFileSync } from "node:fs";

export const demoAccounts = JSON.parse(
  readFileSync(new URL("./demo-accounts.json", import.meta.url), "utf8"),
);
