import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { createApiServer } from "../src/app.js";
import { sessionHash } from "../src/modules/auth/credentials.js";
import { tracks } from "../src/modules/catalog/catalog.js";
import { openPostgresStore } from "../src/storage/postgres-store.js";

test("PostgreSQL imports JSON and persists concurrent Express API writes", async (t) => {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    "Set TEST_DATABASE_URL to run this test.",
  );
  const admin = new pg.Pool({
    connectionString: process.env.TEST_DATABASE_URL,
  });
  const schema = "yzy_test_" + randomUUID().replaceAll("-", "");
  const directory = await mkdtemp(join(tmpdir(), "yzy-postgres-test-"));
  const dataFile = join(directory, "db.json");
  const connection = new URL(process.env.TEST_DATABASE_URL);
  connection.searchParams.set("options", "-c search_path=" + schema);

  let store;
  let server;
  async function stopApi() {
    if (server?.listening)
      await new Promise((resolve) => server.close(resolve));
    if (store) await store.close();
    store = undefined;
  }
  t.after(async () => {
    try {
      await stopApi();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    } finally {
      await admin.end();
      await rm(dataFile, { force: true });
      await rm(directory, { force: true, recursive: true });
    }
  });

  await admin.query("CREATE SCHEMA " + schema);
  const legacyToken = "legacy-test-session";
  await writeFile(
    dataFile,
    JSON.stringify({
      playlists: [
        {
          id: "legacy-mix",
          ownerId: "demo-listener",
          title: "Saved mix",
          trackIds: ["2", "1", "removed-track"],
        },
      ],
      likes: { "demo-listener": ["2", "removed-track", "1"] },
      sessions: [
        {
          tokenHash: sessionHash(legacyToken),
          userId: "demo-listener",
          expiresAt: Date.now() + 60000,
        },
      ],
    }),
  );

  async function startApi() {
    store = await openPostgresStore(connection.href, { dataFile });
    server = createApiServer({ store });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
  }

  async function request(path, { method = "GET", body, cookie } = {}) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api" + path,
      {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: JSON.stringify(body),
      },
    );
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      data: response.status === 204 ? undefined : await response.json(),
    };
  }

  await startApi();
  assert.deepEqual((await request("/tracks")).data.tracks, tracks);
  const legacyCookie = "yzy_session=" + legacyToken;
  assert.equal(
    (await request("/auth/me", { cookie: legacyCookie })).data.user.id,
    "demo-listener",
  );
  const legacyPlaylists = (
    await request("/playlists", { cookie: legacyCookie })
  ).data.playlists;
  assert.deepEqual(
    legacyPlaylists.find(({ id }) => id === "legacy-mix").trackIds,
    ["2", "1"],
  );
  assert.deepEqual(
    (await request("/likes", { cookie: legacyCookie })).data.likedTrackIds,
    ["2", "1"],
  );

  const signup = {
    method: "POST",
    body: {
      name: "Listener",
      email: "test@example.com",
      password: "test-password",
    },
  };
  const results = await Promise.all([
    request("/auth/register", signup),
    request("/auth/register", signup),
  ]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
  const { cookie } = results.find(({ status }) => status === 201);
  const copies = await Promise.all(
    ["1", "2"].map((trackId) =>
      request("/playlists", { method: "POST", cookie, body: { trackId } }),
    ),
  );
  assert.deepEqual(
    copies.map(({ status }) => status),
    [201, 201],
  );
  assert.deepEqual(copies.map(({ data }) => data.playlist.title).sort(), [
    "My Playlist #1",
    "My Playlist #2",
  ]);

  const path = "/playlists/" + copies[0].data.playlist.id;
  assert.equal(
    (await request(path, { method: "DELETE", cookie: legacyCookie })).status,
    403,
  );
  await Promise.all(
    ["2", "3"].map(async (trackId) => {
      const added = await request(path + "/tracks", {
        method: "POST",
        cookie,
        body: { trackId },
      });
      assert.equal(added.status, 200);
    }),
  );
  assert.equal(
    (
      await request("/likes", {
        method: "POST",
        cookie,
        body: { trackId: "3" },
      })
    ).status,
    200,
  );

  await stopApi();
  await startApi();
  assert.equal((await request("/auth/me", { cookie })).status, 200);
  const saved = (await request("/playlists", { cookie })).data.playlists.find(
    ({ id }) => path.endsWith("/" + id),
  );
  assert.deepEqual([...saved.trackIds].sort(), ["1", "2", "3"]);
  assert.deepEqual((await request("/likes", { cookie })).data.likedTrackIds, [
    "3",
  ]);
  assert.equal(
    (await request("/auth/logout", { method: "POST", cookie })).status,
    204,
  );
  assert.equal((await request("/auth/me", { cookie })).status, 401);
});
