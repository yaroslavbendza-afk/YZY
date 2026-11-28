import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const defaultDataFile = fileURLToPath(
  new URL("../../data/db.json", import.meta.url),
);
const legacyDataFiles = [
  fileURLToPath(new URL("../../../server/data/db.json", import.meta.url)),
  fileURLToPath(new URL("../../../server/data/mock-db.json", import.meta.url)),
];

function readData(file) {
  try {
    const {
      playlists,
      likes,
      accounts = [],
      sessions = [],
    } = JSON.parse(readFileSync(file, "utf8"));
    if (
      !Array.isArray(playlists) ||
      !likes ||
      typeof likes !== "object" ||
      Array.isArray(likes) ||
      !Array.isArray(accounts) ||
      !Array.isArray(sessions)
    ) {
      throw new Error("Invalid YZY database structure");
    }
    return { playlists, likes, accounts, sessions };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export function openStore(file = defaultDataFile) {
  let data = readData(file);
  if (!data && file === defaultDataFile) {
    for (const legacyFile of legacyDataFiles) {
      data = readData(legacyFile);
      if (data) break;
    }
  }
  data ??= { playlists: [], likes: {}, accounts: [], sessions: [] };

  return {
    read() {
      return data;
    },
    update(change) {
      const draft = structuredClone(data);
      const result = change(draft);
      const temporaryFile = `${file}.tmp`;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temporaryFile, JSON.stringify(draft, null, 2), {
        mode: 0o600,
      });
      renameSync(temporaryFile, file);
      data = draft;
      return result;
    },
  };
}
