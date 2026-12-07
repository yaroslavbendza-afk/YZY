import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ApiError } from "../../http/errors.js";
import { textField } from "../../http/validation.js";
import {
  availableTrackIds,
  curatedPlaylists,
  requireTrack,
  tracks,
} from "../catalog/catalog.js";

function playlistView(playlist, userId) {
  const { id, title, description, ownerId } = playlist;
  const trackIds = availableTrackIds(playlist.trackIds);
  return {
    id,
    title,
    description: description ?? "",
    imageSrc: coverFor(trackIds),
    trackIds,
    songCount: trackIds.length,
    editable: Boolean(userId && ownerId === userId),
  };
}

function requireOwnPlaylist(playlist, id, userId) {
  if (!playlist) {
    if (curatedPlaylists.some((item) => item.id === id)) {
      throw new ApiError(403, "Curated playlists cannot be edited.");
    }
    throw new ApiError(404, "Playlist not found.");
  }
  if (playlist.ownerId !== userId) {
    throw new ApiError(403, "You can only edit your own playlists.");
  }
  return playlist;
}

function defaultTitle(titles) {
  let number = 1;
  while (titles.includes(`My Playlist #${number}`)) number++;
  return `My Playlist #${number}`;
}

function coverFor(trackIds) {
  const first = tracks.find((track) => track.id === trackIds[0]);
  return first?.imageSrc ?? "/assets/images/playlist-placeholder.svg";
}

export function createPlaylistRoutes(store, requireUser) {
  const router = Router();
  router.param("id", (req, res, next, id) => {
    if (id.includes("\u0000")) throw new ApiError(404, "Playlist not found.");
    next();
  });

  router.get("/", async (req, res) => {
    const userId = req.user?.id;
    const own = userId ? await store.listPlaylists(userId) : [];
    const playlists = [...curatedPlaylists, ...own].map((item) =>
      playlistView(item, userId),
    );
    res.json({ playlists });
  });

  router.post("/", requireUser, async (req, res) => {
    const { title, trackId } = req.body;
    const trackIds = trackId === undefined ? [] : [requireTrack(trackId).id];
    const ownerId = req.user.id;
    const playlist = await store.createPlaylist(ownerId, (titles) => ({
      id: `custom-${randomUUID()}`,
      ownerId,
      title:
        title === undefined
          ? defaultTitle(titles)
          : textField(title, "Playlist title", 100),
      description: "",
      imageSrc: coverFor(trackIds),
      trackIds,
    }));
    res.status(201).json({ playlist: playlistView(playlist, ownerId) });
  });

  router.patch("/:id", requireUser, async (req, res) => {
    const { title, description } = req.body;
    const userId = req.user.id;
    const id = req.params.id;
    const playlist = await store.editPlaylist(id, userId, (current) => {
      const own = requireOwnPlaylist(current, id, userId);
      if (title !== undefined)
        own.title = textField(title, "Playlist title", 100);
      if (description !== undefined) {
        if (
          typeof description !== "string" ||
          description.trim().length > 500 ||
          description.includes("\u0000")
        ) {
          throw new ApiError(
            400,
            "Description must be at most 500 characters.",
          );
        }
        own.description = description.trim();
      }
      return own;
    });
    res.json({ playlist: playlistView(playlist, userId) });
  });

  router.delete("/:id", requireUser, async (req, res) => {
    const id = req.params.id;
    const userId = req.user.id;
    await store.editPlaylist(id, userId, (current) => {
      requireOwnPlaylist(current, id, userId);
      return null;
    });
    res.status(204).end();
  });

  async function updateTracks(req, res, remove) {
    const userId = req.user.id;
    const id = req.params.id;
    const playlist = await store.editPlaylist(id, userId, (current) => {
      const own = requireOwnPlaylist(current, id, userId);
      const { id: trackId } = requireTrack(
        remove ? req.params.trackId : req.body.trackId,
      );
      if (remove) {
        own.trackIds = own.trackIds.filter((item) => item !== trackId);
      } else if (!own.trackIds.includes(trackId)) {
        own.trackIds.push(trackId);
      }
      own.imageSrc = coverFor(own.trackIds);
      return own;
    });
    res.json({ playlist: playlistView(playlist, userId) });
  }

  router.post("/:id/tracks", requireUser, (req, res) =>
    updateTracks(req, res, false),
  );
  router.delete("/:id/tracks/:trackId", requireUser, (req, res) =>
    updateTracks(req, res, true),
  );

  return router;
}
