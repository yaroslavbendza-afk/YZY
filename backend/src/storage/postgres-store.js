import { readFile } from "node:fs/promises";
import pg from "pg";
import { demoAccounts } from "../modules/auth/demo-accounts.js";
import { availableTrackIds, tracks } from "../modules/catalog/catalog.js";
import { readLegacyData } from "./json-store.js";

const trackIds = tracks.map((track) => track.id);

export async function openPostgresStore(connectionString, { dataFile } = {}) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  pool.on("error", (error) => {
    console.error("PostgreSQL connection error:", error.message);
  });

  async function transaction(work) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }

  try {
    const schema = await readFile(
      new URL("./schema.sql", import.meta.url),
      "utf8",
    );
    await transaction(async (client) => {
      // Keep schema creation, seed data and legacy import together on startup.
      await client.query("SELECT pg_advisory_xact_lock($1)", [1078754389]);
      await client.query(schema);
      await seedCatalog(client);
      for (const account of demoAccounts) await insertAccount(client, account);

      const claimed = await client.query(
        "INSERT INTO data_imports (name) VALUES ('json-v1') ON CONFLICT DO NOTHING RETURNING name",
      );
      if (claimed.rowCount) {
        const legacy = readLegacyData(dataFile);
        if (legacy) await importLegacy(client, legacy);
      }
    });
  } catch (error) {
    await pool.end();
    throw error;
  }

  return {
    close: () => pool.end(),

    async listTracks() {
      const { rows } = await pool.query(QUERY_TRACKS, [trackIds]);
      return rows.map(({ audioSrc, durationSeconds, stems, ...track }) => ({
        ...track,
        ...(audioSrc === null ? {} : { audioSrc }),
        ...(durationSeconds === null ? {} : { durationSeconds }),
        ...(stems === null ? {} : { stems }),
      }));
    },

    async findAccount(email) {
      const { rows } = await pool.query(QUERY_ACCOUNT, [email]);
      return rows[0];
    },

    async findSessionUser(tokenHash) {
      const { rows } = await pool.query(QUERY_SESSION_USER, [tokenHash]);
      return rows[0];
    },

    saveSession(session, previousHash, account) {
      return transaction(async (client) => {
        if (account && !(await insertAccount(client, account))) return false;
        await client.query(
          "DELETE FROM sessions WHERE token_hash = $1 OR expires_at <= CURRENT_TIMESTAMP",
          [previousHash],
        );
        await client.query(INSERT_SESSION, sessionValues(session));
        return true;
      });
    },

    async deleteSession(tokenHash) {
      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [
        tokenHash,
      ]);
    },

    async listPlaylists(ownerId) {
      const { rows } = await pool.query(QUERY_PLAYLISTS_BY_OWNER, [ownerId]);
      return rows;
    },

    createPlaylist(ownerId, create) {
      return transaction(async (client) => {
        await lockAccount(client, ownerId);
        const { rows } = await client.query(
          "SELECT title FROM playlists WHERE owner_id = $1",
          [ownerId],
        );
        const playlist = create(rows.map(({ title }) => title));
        await insertPlaylist(client, playlist);
        return playlist;
      });
    },

    editPlaylist(id, ownerId, edit) {
      return transaction(async (client) => {
        await lockAccount(client, ownerId);
        const { rows } = await client.query(QUERY_PLAYLIST_BY_ID, [id]);
        const playlist = edit(rows[0]);
        if (playlist === null) {
          await client.query("DELETE FROM playlists WHERE id = $1", [id]);
        } else {
          await client.query(
            "UPDATE playlists SET title = $2, description = $3 WHERE id = $1",
            [id, playlist.title, playlist.description],
          );
          await client.query(
            "DELETE FROM playlist_tracks WHERE playlist_id = $1",
            [id],
          );
          await insertPlaylistTracks(client, id, playlist.trackIds);
        }
        return playlist;
      });
    },

    listLikes(userId) {
      return listLikes(pool, userId);
    },

    setLike(userId, trackId, liked) {
      return transaction(async (client) => {
        await lockAccount(client, userId);
        if (liked) {
          await client.query(INSERT_LIKE, [userId, trackId]);
        } else {
          await client.query(
            "DELETE FROM likes WHERE user_id = $1 AND track_id = $2",
            [userId, trackId],
          );
        }
        return listLikes(client, userId);
      });
    },
  };
}

async function lockAccount(client, userId) {
  // Serialize library writes for one owner, including automatic playlist names.
  await client.query(
    "SELECT id FROM accounts WHERE id = $1 FOR NO KEY UPDATE",
    [userId],
  );
}

async function insertAccount(client, { id, name, email, passwordHash = null }) {
  const { rowCount } = await client.query(
    "INSERT INTO accounts (id, name, email, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING",
    [id, name, email, passwordHash],
  );
  return rowCount > 0;
}

function sessionValues({ tokenHash, userId, expiresAt }) {
  return [tokenHash, userId, new Date(expiresAt)];
}

async function insertPlaylist(
  client,
  { id, ownerId, title, description = "", trackIds },
) {
  await client.query(
    "INSERT INTO playlists (id, owner_id, title, description) VALUES ($1, $2, $3, $4)",
    [id, ownerId, title, description],
  );
  await insertPlaylistTracks(client, id, trackIds);
}

async function insertPlaylistTracks(client, playlistId, trackIds) {
  await client.query(INSERT_PLAYLIST_TRACKS, [playlistId, trackIds]);
}

async function listLikes(client, userId) {
  const { rows } = await client.query(
    'SELECT track_id AS "trackId" FROM likes WHERE user_id = $1 ORDER BY sequence',
    [userId],
  );
  return rows.map(({ trackId }) => trackId);
}

async function seedCatalog(client) {
  for (const [position, track] of tracks.entries()) {
    await client.query(UPSERT_TRACK, [
      track.id,
      position,
      track.index,
      track.title,
      track.artist,
      track.genre,
      track.duration,
      track.imageSrc,
      track.audioSrc,
      track.durationSeconds,
      track.stems,
    ]);
  }
}

async function importLegacy(client, legacy) {
  const userIds = new Set(demoAccounts.map(({ id }) => id));
  for (const account of legacy.accounts) {
    if (!(await insertAccount(client, account))) {
      throw new Error(
        "Cannot import JSON accounts with conflicting email addresses.",
      );
    }
    userIds.add(account.id);
  }
  const activeSessions = legacy.sessions.filter(
    ({ userId, expiresAt }) => userIds.has(userId) && expiresAt > Date.now(),
  );
  for (const session of activeSessions) {
    await client.query(INSERT_SESSION, sessionValues(session));
  }
  for (const playlist of legacy.playlists) {
    if (userIds.has(playlist.ownerId)) {
      await insertPlaylist(client, {
        ...playlist,
        description: playlist.description ?? "",
        trackIds: [...new Set(availableTrackIds(playlist.trackIds))],
      });
    }
  }
  for (const [userId, likedIds] of Object.entries(legacy.likes)) {
    if (userIds.has(userId)) {
      for (const trackId of availableTrackIds(likedIds)) {
        await client.query(INSERT_LIKE, [userId, trackId]);
      }
    }
  }
}

const QUERY_TRACKS = `
  SELECT id, track_index AS index, title, artist, genre, duration,
    image_src AS "imageSrc", audio_src AS "audioSrc",
    duration_seconds AS "durationSeconds", stems
  FROM tracks WHERE id = ANY($1) ORDER BY position
`;
const QUERY_ACCOUNT = `
  SELECT id, name, email, password_hash AS "passwordHash"
  FROM accounts WHERE email = $1 AND password_hash IS NOT NULL
`;
const QUERY_SESSION_USER = `
  SELECT accounts.id, accounts.name, accounts.email
  FROM sessions JOIN accounts ON accounts.id = sessions.user_id
  WHERE token_hash = $1 AND expires_at > CURRENT_TIMESTAMP
`;
const INSERT_SESSION =
  "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)";
const SELECT_PLAYLIST = `
  SELECT id, owner_id AS "ownerId", title, description,
    ARRAY(SELECT track_id FROM playlist_tracks WHERE playlist_id = playlists.id ORDER BY position)
    AS "trackIds"
  FROM playlists
`;
const QUERY_PLAYLISTS_BY_OWNER = `${SELECT_PLAYLIST} WHERE owner_id = $1 ORDER BY sequence`;
const QUERY_PLAYLIST_BY_ID = `${SELECT_PLAYLIST} WHERE id = $1`;
const INSERT_PLAYLIST_TRACKS = `
  INSERT INTO playlist_tracks (playlist_id, track_id, position)
  SELECT $1, track_id, position FROM unnest($2::text[]) WITH ORDINALITY AS tracks(track_id, position)
`;
const INSERT_LIKE =
  "INSERT INTO likes (user_id, track_id) VALUES ($1, $2) ON CONFLICT DO NOTHING";
const UPSERT_TRACK = `
  INSERT INTO tracks (id, position, track_index, title, artist, genre, duration,
    image_src, audio_src, duration_seconds, stems)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  ON CONFLICT (id) DO UPDATE SET
    position = EXCLUDED.position, track_index = EXCLUDED.track_index, title = EXCLUDED.title,
    artist = EXCLUDED.artist, genre = EXCLUDED.genre, duration = EXCLUDED.duration,
    image_src = EXCLUDED.image_src, audio_src = EXCLUDED.audio_src,
    duration_seconds = EXCLUDED.duration_seconds, stems = EXCLUDED.stems
`;
