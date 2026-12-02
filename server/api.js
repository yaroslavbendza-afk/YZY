import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { curatedPlaylists, tracks } from "./catalog.js";
import {
  mockUsers,
  publicUser,
  loginMockUser,
  getMockUser,
  getAuthCookie,
  setMockUser,
  clearMockUser,
} from "./mock-auth.js";
import {
  hashPassword,
  verifyPassword,
  sessionHash,
  createSession,
} from "./account-auth.js";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readDatabase(dataFile) {
  try {
    const database = JSON.parse(readFileSync(dataFile, "utf8"));
    if (
      !Array.isArray(database.playlists) ||
      !database.likes ||
      typeof database.likes !== "object" ||
      Array.isArray(database.likes)
    ) {
      throw new Error("Invalid YZY database structure");
    }
    return {
      playlists: database.playlists,
      likes: database.likes,
      accounts: database.accounts ?? [],
      sessions: database.sessions ?? [],
    };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { playlists: [], likes: {}, accounts: [], sessions: [] };
  }
}

async function readBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 64 * 1024) {
      throw new ApiError(413, "Request body is too large.");
    }
  }
  if (!body) return {};
  if (!request.headers["content-type"]?.includes("application/json")) {
    throw new ApiError(415, "Use application/json for request data.");
  }
  try {
    const data = JSON.parse(body);
    if (!data || Array.isArray(data) || typeof data !== "object")
      throw new Error();
    return data;
  } catch {
    throw new ApiError(400, "Invalid JSON request body.");
  }
}

function textField(value, label, maxLength) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new ApiError(400, `${label} must contain 1–${maxLength} characters.`);
  }
  return value.trim();
}

function getPlaylistCover(trackIds) {
  const firstTrack = tracks.find((track) => track.id === trackIds[0]);
  if (firstTrack) return firstTrack.imageSrc;
  return "/assets/images/playlist-placeholder.svg";
}

function getPlaylistTitle(playlists, userId) {
  const ownPlaylists = playlists.filter(
    (playlist) => playlist.ownerId === userId,
  );
  let number = 1;
  while (
    ownPlaylists.some((playlist) => playlist.title === `My Playlist #${number}`)
  ) {
    number++;
  }
  return `My Playlist #${number}`;
}

export function createApiServer({
  dataFile = fileURLToPath(new URL("./data/mock-db.json", import.meta.url)),
} = {}) {
  const database = readDatabase(dataFile);

  function save() {
    mkdirSync(dirname(dataFile), { recursive: true });
    const temporaryFile = `${dataFile}.tmp`;
    writeFileSync(temporaryFile, JSON.stringify(database, null, 2), {
      mode: 0o600,
    });
    renameSync(temporaryFile, dataFile);
  }

  function getUser(request) {
    const token = getAuthCookie(request);
    if (!token) return null;
    const tokenHash = sessionHash(token);
    const session = database.sessions.find(
      (item) => item.tokenHash === tokenHash && item.expiresAt > Date.now(),
    );
    if (session) {
      return database.accounts.find((account) => account.id === session.userId);
    }
    return getMockUser(request);
  }

  function startSession(response, user) {
    const { token, session } = createSession(user.id);
    database.sessions = database.sessions.filter(
      (item) => item.expiresAt > Date.now(),
    );
    database.sessions.push(session);
    save();
    setMockUser(response, { id: token });
  }

  function requireUser(request) {
    const user = getUser(request);
    if (!user) throw new ApiError(401, "Log in to continue.");
    return user;
  }

  const serializePlaylist = (playlist, user) => ({
    id: playlist.id,
    title: playlist.title,
    description: playlist.description ?? "",
    imageSrc: playlist.imageSrc,
    trackIds: playlist.trackIds,
    songCount: playlist.trackIds.length,
    editable: Boolean(user && playlist.ownerId === user.id),
  });

  function ownPlaylist(playlistId, user) {
    const playlist = database.playlists.find((item) => item.id === playlistId);
    if (!playlist) {
      if (curatedPlaylists.some((item) => item.id === playlistId)) {
        throw new ApiError(403, "Curated playlists cannot be edited.");
      }
      throw new ApiError(404, "Playlist not found.");
    }
    if (playlist.ownerId !== user.id)
      throw new ApiError(403, "You can only edit your own playlists.");
    return playlist;
  }

  function validTrackId(trackId) {
    if (!tracks.some((track) => track.id === trackId))
      throw new ApiError(404, "Track not found.");
    return trackId;
  }

  return createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    function send(status, data) {
      response.writeHead(status);
      if (data === undefined) response.end();
      else response.end(JSON.stringify(data));
    }

    try {
      const url = new URL(request.url, "http://localhost");
      const path = decodeURIComponent(url.pathname);
      const method = request.method;
      const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method);
      if (
        isMutation &&
        request.headers.origin &&
        ![
          `http://${request.headers.host}`,
          `https://${request.headers.host}`,
        ].includes(request.headers.origin)
      ) {
        throw new ApiError(403, "Cross-origin requests are not allowed.");
      }

      if (method === "GET" && path === "/api/tracks") {
        const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
        const genre = (url.searchParams.get("genre") ?? "")
          .trim()
          .toLowerCase();
        const foundTracks = tracks.filter((track) => {
          const matchesGenre =
            !genre || genre === "all" || track.genre.toLowerCase() === genre;
          const matchesSearch =
            track.title.toLowerCase().includes(query) ||
            track.artist.toLowerCase().includes(query) ||
            track.genre.toLowerCase().includes(query);
          return matchesGenre && matchesSearch;
        });
        return send(200, { tracks: foundTracks });
      }

      if (method === "POST" && path === "/api/auth/login") {
        const body = await readBody(request);
        const email =
          typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const account = database.accounts.find((item) => item.email === email);
        let user = loginMockUser(body.email, body.password);
        if (
          account &&
          (await verifyPassword(body.password, account.passwordHash))
        ) {
          user = account;
        }
        if (!user) {
          throw new ApiError(401, "Email or password is incorrect.");
        }
        if (account && user === account) startSession(response, user);
        else setMockUser(response, user);
        return send(200, { user: publicUser(user) });
      }

      if (method === "POST" && path === "/api/auth/register") {
        const body = await readBody(request);
        const name = textField(body.name, "Name", 100);
        const email = textField(body.email, "Email", 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw new ApiError(400, "Enter a valid email address.");
        if (
          typeof body.password !== "string" ||
          body.password.length < 8 ||
          body.password.length > 128
        )
          throw new ApiError(400, "Password must contain 8–128 characters.");
        const emailExists = () =>
          [...mockUsers, ...database.accounts].some(
            (user) => user.email === email,
          );
        if (emailExists())
          throw new ApiError(409, "An account with this email already exists.");
        const passwordHash = await hashPassword(body.password);
        if (emailExists())
          throw new ApiError(409, "An account with this email already exists.");
        const user = { id: `user-${randomUUID()}`, name, email, passwordHash };
        database.accounts.push(user);
        startSession(response, user);
        return send(201, { user: publicUser(user) });
      }

      if (method === "POST" && path === "/api/auth/demo") {
        await readBody(request);
        const user = mockUsers[0];
        setMockUser(response, user);
        return send(200, { user: publicUser(user) });
      }

      if (method === "GET" && path === "/api/auth/me")
        return send(200, { user: publicUser(requireUser(request)) });

      if (method === "POST" && path === "/api/auth/logout") {
        const token = getAuthCookie(request);
        if (token) {
          database.sessions = database.sessions.filter(
            (item) => item.tokenHash !== sessionHash(token),
          );
          save();
        }
        clearMockUser(response);
        return send(204);
      }

      if (method === "GET" && path === "/api/playlists") {
        const user = getUser(request);
        return send(200, {
          playlists: [
            ...curatedPlaylists,
            ...database.playlists.filter(
              (playlist) => playlist.ownerId === user?.id,
            ),
          ].map((playlist) => serializePlaylist(playlist, user)),
        });
      }

      if (method === "POST" && path === "/api/playlists") {
        const user = requireUser(request);
        const body = await readBody(request);
        const trackIds =
          body.trackId === undefined ? [] : [validTrackId(body.trackId)];
        let title = getPlaylistTitle(database.playlists, user.id);
        if (body.title !== undefined) {
          title = textField(body.title, "Playlist title", 100);
        }
        const playlist = {
          id: `custom-${randomUUID()}`,
          ownerId: user.id,
          title,
          description: "",
          imageSrc: getPlaylistCover(trackIds),
          trackIds,
        };
        database.playlists.push(playlist);
        save();
        return send(201, { playlist: serializePlaylist(playlist, user) });
      }

      const parts = path.split("/");
      const playlistId = parts[3];
      const trackId = parts[5];
      const isTracks = parts[4] === "tracks";
      const isPlaylistPath =
        parts[1] === "api" && parts[2] === "playlists" && playlistId;
      const validPlaylistPath =
        parts.length === 4 ||
        (isTracks && parts.length === 5) ||
        (isTracks && parts.length === 6 && trackId);

      if (
        isPlaylistPath &&
        validPlaylistPath &&
        ["PATCH", "DELETE", "POST"].includes(method)
      ) {
        const user = requireUser(request);
        const playlist = ownPlaylist(playlistId, user);
        if (method === "PATCH" && !isTracks) {
          const body = await readBody(request);
          let title = playlist.title;
          if (body.title !== undefined) {
            title = textField(body.title, "Playlist title", 100);
          }
          if (
            body.description !== undefined &&
            (typeof body.description !== "string" ||
              body.description.trim().length > 500)
          )
            throw new ApiError(
              400,
              "Description must be at most 500 characters.",
            );
          playlist.title = title;
          if (body.description !== undefined)
            playlist.description = body.description.trim();
          save();
          return send(200, { playlist: serializePlaylist(playlist, user) });
        }
        if (method === "DELETE" && !isTracks) {
          database.playlists = database.playlists.filter(
            (item) => item.id !== playlist.id,
          );
          save();
          return send(204);
        }
        if (method === "POST" && isTracks && !trackId) {
          const body = await readBody(request);
          const trackId = validTrackId(body.trackId);
          if (!playlist.trackIds.includes(trackId))
            playlist.trackIds.push(trackId);
        } else if (method === "DELETE" && trackId) {
          validTrackId(trackId);
          playlist.trackIds = playlist.trackIds.filter((id) => id !== trackId);
        } else throw new ApiError(404, "API endpoint not found.");
        playlist.imageSrc = getPlaylistCover(playlist.trackIds);
        save();
        return send(200, { playlist: serializePlaylist(playlist, user) });
      }

      if (path === "/api/likes" && method === "GET") {
        const user = requireUser(request);
        return send(200, { likedTrackIds: database.likes[user.id] ?? [] });
      }

      const likedTrackId = parts[3];
      const isLikesPath =
        parts[1] === "api" &&
        parts[2] === "likes" &&
        (parts.length === 3 || (parts.length === 4 && likedTrackId));
      if (isLikesPath && ["POST", "DELETE"].includes(method)) {
        const user = requireUser(request);
        const likedTrackIds = database.likes[user.id] ?? [];
        if (method === "POST" && !likedTrackId) {
          const body = await readBody(request);
          const trackId = validTrackId(body.trackId);
          if (!likedTrackIds.includes(trackId)) likedTrackIds.push(trackId);
          database.likes[user.id] = likedTrackIds;
        } else if (method === "DELETE" && likedTrackId) {
          validTrackId(likedTrackId);
          database.likes[user.id] = likedTrackIds.filter(
            (id) => id !== likedTrackId,
          );
        } else throw new ApiError(404, "API endpoint not found.");
        save();
        return send(200, { likedTrackIds: database.likes[user.id] });
      }

      throw new ApiError(404, "API endpoint not found.");
    } catch (error) {
      let status = 500;
      let message = "The server could not complete this request.";
      if (error instanceof ApiError) {
        status = error.status;
        message = error.message;
      } else if (error instanceof URIError) {
        status = 400;
        message = "Invalid request URL.";
      } else {
        console.error("YZY API request failed:", error.message);
      }
      send(status, { message });
    }
  });
}
