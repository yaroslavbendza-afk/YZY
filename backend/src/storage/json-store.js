import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { demoAccounts } from "../modules/auth/demo-accounts.js";
import { tracks } from "../modules/catalog/catalog.js";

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

export function readLegacyData(file = defaultDataFile) {
  let data = readData(file);
  if (!data && file === defaultDataFile) {
    for (const legacyFile of legacyDataFiles) {
      data = readData(legacyFile);
      if (data) break;
    }
  }
  return data;
}

export function openStore(file = defaultDataFile) {
  let data = readLegacyData(file) ?? {
    playlists: [],
    likes: {},
    accounts: [],
    sessions: [],
  };

  function update(change) {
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
  }

  return {
    listTracks() {
      return tracks;
    },
    findAccount(email) {
      return data.accounts.find((account) => account.email === email);
    },
    findSessionUser(tokenHash) {
      const session = data.sessions.find(
        (item) => item.tokenHash === tokenHash && item.expiresAt > Date.now(),
      );
      if (session) {
        return [...data.accounts, ...demoAccounts].find(
          (account) => account.id === session.userId,
        );
      }
    },
    saveSession(session, previousHash, account) {
      if (
        account &&
        [...demoAccounts, ...data.accounts].some(
          (item) => item.email === account.email,
        )
      ) {
        return false;
      }
      return update((draft) => {
        if (account) draft.accounts.push(account);
        draft.sessions = draft.sessions.filter(
          (item) =>
            item.expiresAt > Date.now() && item.tokenHash !== previousHash,
        );
        draft.sessions.push(session);
        return true;
      });
    },
    deleteSession(tokenHash) {
      update((draft) => {
        draft.sessions = draft.sessions.filter(
          (item) => item.tokenHash !== tokenHash,
        );
      });
    },
    listPlaylists(ownerId) {
      return data.playlists.filter((item) => item.ownerId === ownerId);
    },
    createPlaylist(ownerId, create) {
      return update((draft) => {
        const titles = draft.playlists
          .filter((item) => item.ownerId === ownerId)
          .map((item) => item.title);
        const playlist = create(titles);
        draft.playlists.push(playlist);
        return playlist;
      });
    },
    editPlaylist(id, _ownerId, edit) {
      return update((draft) => {
        const playlist = draft.playlists.find((item) => item.id === id);
        const result = edit(playlist);
        if (result === null)
          draft.playlists = draft.playlists.filter((item) => item.id !== id);
        return result;
      });
    },
    listLikes(userId) {
      return data.likes[userId] ?? [];
    },
    setLike(userId, trackId, liked) {
      return update((draft) => {
        const likes = new Set(draft.likes[userId] ?? []);
        if (liked) likes.add(trackId);
        else likes.delete(trackId);
        draft.likes[userId] = [...likes];
        return draft.likes[userId];
      });
    },
  };
}
