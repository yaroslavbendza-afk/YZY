import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { separatedStemNames } from "../../shared/stemConfig.js";
import { createApiServer } from "../src/app.js";
import { createStemJobs } from "../src/modules/stems/jobs.js";

const fixtures = [];
afterEach(async () => {
  for (const fixture of fixtures.splice(0)) {
    await new Promise((resolve, reject) =>
      fixture.server.close((error) => (error ? reject(error) : resolve())),
    );
    rmSync(fixture.directory, { recursive: true, force: true });
  }
});

async function fixture({ initialData, ...options } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "yzy-api-test-"));
  const dataFile = join(directory, "db.json");
  if (initialData) await writeFile(dataFile, JSON.stringify(initialData));
  const server = createApiServer({ dataFile, ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const client = (cookie = "") => ({
    async request(path, { method = "GET", body, headers = {} } = {}) {
      const response = await fetch(`${baseUrl}/api${path}`, {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";")[0];
      return {
        status: response.status,
        headers: response.headers,
        data: response.status === 204 ? undefined : await response.json(),
      };
    },
    cookie: () => cookie,
  });
  const result = { directory, dataFile, server, baseUrl, client };
  fixtures.push(result);
  return result;
}

async function login(client, email = "listener@yzy.music") {
  return client.request("/auth/login", {
    method: "POST",
    body: { email, password: "demo1234" },
  });
}

test("stem uploads are processed one at a time and WAV output belongs to the account", async () => {
  const sample = readFileSync(
    new URL("../../public/assets/audio/night-drive/drums.wav", import.meta.url),
  );
  const gate = Promise.withResolvers();
  const stemJobs = createStemJobs({
    async run(input, directory, signal, onProgress) {
      onProgress(50);
      await Promise.race([gate.promise, once(signal, "abort")]);
      signal.throwIfAborted();
      assert(readFileSync(input).equals(sample));
      await Promise.all(
        separatedStemNames.map((name) =>
          writeFile(join(directory, `${name}.wav`), sample),
        ),
      );
      return { seconds: 16 };
    },
  });
  const { baseUrl, client } = await fixture({ stemJobs });
  const owner = client();
  const other = client();
  await login(owner);
  await login(other, "second@yzy.music");
  const upload = (type, body) =>
    fetch(`${baseUrl}/api/stems/jobs?title=New+track`, {
      method: "POST",
      headers: { cookie: owner.cookie(), "Content-Type": type },
      body,
    });
  assert.equal((await client().request("/stems/jobs")).status, 401);
  assert.equal((await upload("application/json", "{}")).status, 415);
  assert.equal((await upload("audio/mpeg", sample)).status, 400);
  const response = await upload("audio/wav", sample);
  assert.equal(response.status, 202);
  const { job } = await response.json();
  const jobPath = `/stems/jobs/${job.id}`;
  assert.equal(job.status, "processing");
  assert.equal(response.headers.get("location"), `/api${jobPath}`);
  assert.deepEqual((await other.request("/stems/jobs")).data.jobs, []);
  assert.equal((await other.request(jobPath)).status, 404);
  assert.equal((await upload("audio/wav", sample)).status, 409);
  gate.resolve();
  let result = job;
  for (let count = 0; count < 50 && result.status === "processing"; count++) {
    await setTimeout(10);
    result = (await owner.request(jobPath)).data.job;
  }
  assert.equal(result.status, "ready");
  assert.equal(result.progress, 100);
  assert.deepEqual(Object.keys(result.track.stems), separatedStemNames);
  const url = `${baseUrl}${result.track.stems.vocals}`;
  assert.equal(
    (await fetch(url, { headers: { cookie: other.cookie() } })).status,
    404,
  );
  const audio = await fetch(url, { headers: { cookie: owner.cookie() } });
  assert.equal(audio.status, 200);
  assert.equal(audio.headers.get("content-type"), "audio/wav");
  assert(Buffer.from(await audio.arrayBuffer()).equals(sample));
});

test("catalog supports combined search and genre filters; playlist counts match tracks", async () => {
  const { client } = await fixture();
  const guest = client();
  const all = await guest.request("/tracks");
  assert.equal(all.status, 200);
  assert.equal(all.data.tracks.length, 13);
  const [eden] = all.data.tracks;
  assert.equal(eden.audioSrc, "/assets/audio/eden-bby/original.mp3");
  assert.deepEqual(Object.keys(eden.stems), separatedStemNames);
  const search = await guest.request("/tracks?q=carti&genre=hip-hop");
  assert.deepEqual(
    search.data.tracks.map((track) => track.title),
    ["EDEN BBY"],
  );
  const demoResults = (await guest.request("/tracks?q=guilt%20trip")).data
    .tracks;
  assert.equal(demoResults.length, 1);
  assert.equal(demoResults[0].title, "Guilt Trip");
  assert.equal(demoResults[0].audioSrc, undefined);
  assert.equal(demoResults[0].stems, undefined);
  const { data } = await guest.request("/playlists");
  assert.equal(data.playlists.length, 6);
  for (const playlist of data.playlists) {
    assert.equal(playlist.songCount, playlist.trackIds.length);
    assert.equal(playlist.editable, false);
    assert.ok(
      playlist.trackIds.every((id) =>
        all.data.tracks.some((track) => track.id === id),
      ),
    );
  }
});

test("existing playlists and likes only show tracks still in the catalog", async () => {
  const ownerId = "demo-listener";
  const originalIds = ["1", "eden-bby", "night-drive"];
  const { client, dataFile } = await fixture({
    initialData: {
      likes: { [ownerId]: originalIds },
      playlists: [
        {
          id: "existing-playlist",
          ownerId,
          title: "Saved tracks",
          trackIds: originalIds,
        },
      ],
    },
  });
  const owner = client();
  await login(owner);
  const { data } = await owner.request("/playlists");
  const saved = data.playlists.find(
    (playlist) => playlist.id === "existing-playlist",
  );
  assert.deepEqual(saved.trackIds, ["1", "eden-bby"]);
  assert.equal(saved.songCount, 2);
  assert.equal(saved.imageSrc, "/assets/images/guilt-trip.jpg");
  assert.deepEqual((await owner.request("/likes")).data.likedTrackIds, [
    "1",
    "eden-bby",
  ]);
  assert.deepEqual(
    JSON.parse(readFileSync(dataFile, "utf8")).playlists[0].trackIds,
    originalIds,
  );
});

test("fixed test account login restores the user and logout clears the browser cookie", async () => {
  const { client } = await fixture();
  const listener = client();
  assert.equal((await listener.request("/auth/me")).status, 401);
  const response = await login(listener, " LISTENER@YZY.MUSIC ");
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.data.user).sort(), [
    "email",
    "id",
    "name",
  ]);
  assert.equal(response.data.user.id, "demo-listener");
  assert.equal(response.data.user.name, "Demo Listener");
  assert.equal(response.data.user.email, "listener@yzy.music");
  assert.match(response.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  assert.match(listener.cookie(), /^yzy_session=[a-f0-9]{64}$/);
  assert.equal(
    (await listener.request("/auth/me")).data.user.id,
    response.data.user.id,
  );
  assert.equal(
    (await client().request("/playlists", { method: "POST" })).status,
    401,
  );
  const previousCookie = listener.cookie();
  const logout = await listener.request("/auth/logout", { method: "POST" });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await listener.request("/auth/me")).status, 401);
  assert.equal((await client(previousCookie).request("/auth/me")).status, 401);
});

test("login rejects incorrect credentials and invalid cookies", async () => {
  const { client } = await fixture();
  const listener = client();
  assert.equal(
    (
      await listener.request("/auth/login", {
        method: "POST",
        body: { email: "listener@yzy.music", password: "wrong-password" },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await client().request("/auth/login", {
        method: "POST",
        body: { email: "missing@example.com", password: "demo1234" },
      })
    ).status,
    401,
  );
  assert.equal((await listener.request("/auth/me")).status, 401);
  assert.equal(
    (await client("yzy_session=legacy-token").request("/auth/me")).status,
    401,
  );
  assert.equal(
    (await client(`yzy_session=${"0".repeat(64)}`).request("/auth/me")).status,
    401,
  );
});

test("own playlists support create, rename, idempotent tracks, removal and deletion", async () => {
  const { client, dataFile } = await fixture();
  const listener = client();
  await login(listener);
  const created = await listener.request("/playlists", { method: "POST" });
  assert.equal(created.status, 201);
  const playlist = created.data.playlist;
  assert.equal(playlist.title, "My Playlist #1");
  assert.equal(playlist.editable, true);
  assert.match(playlist.id, /^custom-/);
  const path = `/playlists/${playlist.id}`;
  const renamed = await listener.request(path, {
    method: "PATCH",
    body: { title: " Road trip ", description: " Friends " },
  });
  assert.equal(renamed.data.playlist.title, "Road trip");
  assert.equal(renamed.data.playlist.description, "Friends");
  assert.equal(
    (await listener.request(path, { method: "PATCH", body: { title: " " } }))
      .status,
    400,
  );
  assert.equal(
    (
      await listener.request(`${path}/tracks`, {
        method: "POST",
        body: { trackId: "missing" },
      })
    ).status,
    404,
  );
  await listener.request(`${path}/tracks`, {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  const twice = await listener.request(`${path}/tracks`, {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  assert.deepEqual(twice.data.playlist.trackIds, ["eden-bby"]);
  assert.equal(twice.data.playlist.songCount, 1);
  assert.equal(
    twice.data.playlist.imageSrc,
    "/assets/audio/eden-bby/cover.jpg",
  );
  assert.deepEqual(
    JSON.parse(readFileSync(dataFile, "utf8")).playlists[0].trackIds,
    ["eden-bby"],
  );
  const removed = await listener.request(`${path}/tracks/eden-bby`, {
    method: "DELETE",
  });
  assert.equal(removed.data.playlist.songCount, 0);
  assert.equal(
    (await listener.request(path, { method: "DELETE" })).status,
    204,
  );
  assert.equal(
    (await listener.request(path, { method: "DELETE" })).status,
    404,
  );
});

test("private playlists and likes are isolated between accounts; curated playlists are read-only", async () => {
  const { client } = await fixture();
  const alex = client();
  const sam = client();
  await login(alex);
  await login(sam, "second@yzy.music");
  const { data } = await alex.request("/playlists", {
    method: "POST",
    body: { title: "Private" },
  });
  const path = `/playlists/${data.playlist.id}`;
  assert.equal(
    (await sam.request("/playlists")).data.playlists.some(
      (item) => item.id === data.playlist.id,
    ),
    false,
  );
  assert.equal(
    (await client().request("/playlists")).data.playlists.some(
      (item) => item.id === data.playlist.id,
    ),
    false,
  );
  assert.equal(
    (await sam.request(path, { method: "PATCH", body: { title: "Hacked" } }))
      .status,
    403,
  );
  assert.equal(
    (
      await sam.request(`${path}/tracks`, {
        method: "POST",
        body: { trackId: "eden-bby" },
      })
    ).status,
    403,
  );
  assert.equal((await sam.request(path, { method: "DELETE" })).status, 403);
  assert.equal(
    (
      await alex.request("/playlists/p1", {
        method: "PATCH",
        body: { title: "Edit" },
      })
    ).status,
    403,
  );
  await alex.request("/likes", {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  const repeated = await alex.request("/likes", {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  assert.deepEqual(repeated.data.likedTrackIds, ["eden-bby"]);
  assert.deepEqual((await sam.request("/likes")).data.likedTrackIds, []);
  assert.equal((await client().request("/likes")).status, 401);
  const removed = await alex.request("/likes/eden-bby", { method: "DELETE" });
  assert.deepEqual(removed.data.likedTrackIds, []);
});

test("data survives a new API instance; demo login and cross-origin protection work", async () => {
  const first = await fixture();
  const alex = first.client();
  await login(alex);
  await alex.request("/playlists", {
    method: "POST",
    body: { title: "Persistent" },
  });
  await alex.request("/likes", {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  const restored = createApiServer({ dataFile: first.dataFile });
  restored.listen(0, "127.0.0.1");
  await once(restored, "listening");
  try {
    const baseUrl = `http://127.0.0.1:${restored.address().port}/api`;
    const cookie = alex.cookie();
    const restoredUser = await fetch(`${baseUrl}/auth/me`, {
      headers: { cookie },
    }).then((response) => response.json());
    assert.equal(restoredUser.user.id, "demo-listener");
    const playlists = await fetch(`${baseUrl}/playlists`, {
      headers: { cookie },
    }).then((response) => response.json());
    assert.equal(playlists.playlists.at(-1).title, "Persistent");
    const likes = await fetch(`${baseUrl}/likes`, { headers: { cookie } }).then(
      (response) => response.json(),
    );
    assert.deepEqual(likes.likedTrackIds, ["eden-bby"]);
  } finally {
    await new Promise((resolve) => restored.close(resolve));
  }
  const demo = first.client();
  const demoLogin = await demo.request("/auth/demo", { method: "POST" });
  assert.equal(demoLogin.data.user.name, "Demo Listener");
  const blocked = await demo.request("/playlists", {
    method: "POST",
    headers: { Origin: "https://other-site.example" },
  });
  assert.equal(blocked.status, 403);
  assert.equal((await demo.request("/playlists")).data.playlists.length, 7);
  const stored = readFileSync(first.dataFile, "utf8");
  assert.deepEqual(Object.keys(JSON.parse(stored)).sort(), [
    "accounts",
    "likes",
    "playlists",
    "sessions",
  ]);
  assert.ok(!stored.includes("demo1234"));
  assert.ok(!stored.includes("listener@yzy.music"));
});

test("the configured HTTPS frontend can sign in and save a playlist through the proxy", async (t) => {
  const previousOrigin = process.env.FRONTEND_ORIGIN;
  const origin = "https://yzy-lab9.vercel.app";
  process.env.FRONTEND_ORIGIN = `${origin}/`;
  t.after(() => {
    if (previousOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = previousOrigin;
  });

  const { client } = await fixture();
  const listener = client();
  const headers = { Origin: origin };
  const demo = await listener.request("/auth/demo", {
    method: "POST",
    headers,
  });
  assert.equal(demo.status, 200);

  const saved = await listener.request("/playlists", {
    method: "POST",
    body: { title: "Hosted playlist" },
    headers,
  });
  assert.equal(saved.status, 201);
  assert.equal(saved.data.playlist.title, "Hosted playlist");

  const blocked = await listener.request("/playlists", {
    method: "POST",
    headers: { Origin: "https://other-site.example" },
  });
  assert.equal(blocked.status, 403);
});

test("registration signs in, isolates playlists, persists accounts and revokes logout sessions", async () => {
  const setup = await fixture();
  const listener = setup.client();
  const credentials = {
    name: " New Listener ",
    email: " NEW@EXAMPLE.COM ",
    password: "my-password-123",
  };
  const registered = await listener.request("/auth/register", {
    method: "POST",
    body: credentials,
  });
  assert.equal(registered.status, 201);
  assert.deepEqual(registered.data.user, {
    id: registered.data.user.id,
    name: "New Listener",
    email: "new@example.com",
  });
  assert.equal(
    (await listener.request("/auth/me")).data.user.id,
    registered.data.user.id,
  );
  assert.equal(
    (await listener.request("/playlists")).data.playlists.filter(
      (item) => item.editable,
    ).length,
    0,
  );
  const created = await listener.request("/playlists", {
    method: "POST",
    body: { title: "My own music" },
  });
  const other = setup.client();
  await other.request("/auth/register", {
    method: "POST",
    body: { ...credentials, email: "other@example.com" },
  });
  assert.equal(
    (await other.request("/playlists")).data.playlists.some(
      (item) => item.id === created.data.playlist.id,
    ),
    false,
  );
  assert.equal(
    (
      await other.request(`/playlists/${created.data.playlist.id}`, {
        method: "DELETE",
      })
    ).status,
    403,
  );
  const oldCookie = listener.cookie();
  await listener.request("/auth/logout", { method: "POST" });
  assert.equal((await setup.client(oldCookie).request("/auth/me")).status, 401);
  assert.equal((await login(listener, credentials.email)).status, 401);
  const restored = createApiServer({ dataFile: setup.dataFile });
  restored.listen(0, "127.0.0.1");
  await once(restored, "listening");
  try {
    const response = await fetch(
      `http://127.0.0.1:${restored.address().port}/api/auth/login`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      },
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.id, registered.data.user.id);
    const playlists = await fetch(
      `http://127.0.0.1:${restored.address().port}/api/playlists`,
      {
        headers: { cookie: response.headers.get("set-cookie").split(";")[0] },
      },
    ).then((result) => result.json());
    assert.equal(
      playlists.playlists.find((item) => item.editable).title,
      "My own music",
    );
  } finally {
    await new Promise((resolve) => restored.close(resolve));
  }
  const stored = readFileSync(setup.dataFile, "utf8");
  assert.ok(!stored.includes(credentials.password));
  assert.ok(!stored.includes(oldCookie.split("=")[1]));
});

test("registration validates input and prevents duplicate normalized emails", async () => {
  const { client } = await fixture();
  const listener = client();
  const valid = {
    name: "Listener",
    email: "new@example.com",
    password: "long-password",
  };
  for (const changes of [
    { name: " " },
    { name: "x".repeat(101) },
    { email: "invalid" },
    { password: "short" },
    { password: "x".repeat(129) },
  ]) {
    assert.equal(
      (
        await listener.request("/auth/register", {
          method: "POST",
          body: { ...valid, ...changes },
        })
      ).status,
      400,
    );
  }
  assert.equal((await listener.request("/auth/me")).status, 401);
  const responses = await Promise.all(
    [client(), client()].map((account) =>
      account.request("/auth/register", { method: "POST", body: valid }),
    ),
  );
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [201, 409],
  );
  for (const email of [" NEW@EXAMPLE.COM ", "listener@yzy.music"]) {
    assert.equal(
      (
        await listener.request("/auth/register", {
          method: "POST",
          body: { ...valid, email },
        })
      ).status,
      409,
    );
  }
});

test("automatic playlist names start at one and remain distinct after deletion", async () => {
  const { client } = await fixture();
  const listener = client();
  await login(listener);
  const create = () => listener.request("/playlists", { method: "POST" });
  const first = await create();
  assert.equal(first.data.playlist.title, "My Playlist #1");
  const second = await create();
  await listener.request(`/playlists/${first.data.playlist.id}`, {
    method: "DELETE",
  });
  const third = await create();
  assert.notEqual(third.data.playlist.title, second.data.playlist.title);
});

test("creating a playlist with a song is atomic and validates before saving", async () => {
  const { client } = await fixture();
  const listener = client();
  await login(listener);
  const created = await listener.request("/playlists", {
    method: "POST",
    body: { trackId: "eden-bby" },
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.data.playlist.trackIds, ["eden-bby"]);
  assert.equal(created.data.playlist.songCount, 1);
  assert.equal(
    created.data.playlist.imageSrc,
    "/assets/audio/eden-bby/cover.jpg",
  );
  const invalid = await listener.request("/playlists", {
    method: "POST",
    body: { trackId: "missing" },
  });
  assert.equal(invalid.status, 404);
  const own = (await listener.request("/playlists")).data.playlists.filter(
    (item) => item.editable,
  );
  assert.equal(own.length, 1);
});

test("malformed requests fail without changing playlist data", async () => {
  const { client, baseUrl } = await fixture();
  const listener = client();
  await login(listener);
  for (const body of ["{", "[]", "null"]) {
    const response = await fetch(`${baseUrl}/api/playlists`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: listener.cookie(),
      },
      body,
    });
    assert.equal(response.status, 400);
  }
  assert.equal((await listener.request("/playlists")).data.playlists.length, 6);
});
