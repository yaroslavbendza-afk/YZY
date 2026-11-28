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

function findOwnPlaylist(playlists, id, userId) {
  const playlist = playlists.find((item) => item.id === id);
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

function defaultTitle(playlists, userId) {
  const titles = playlists
    .filter((item) => item.ownerId === userId)
    .map((item) => item.title);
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

  router.get("/", (req, res) => {
    const userId = req.user?.id;
    const own = userId
      ? store.read().playlists.filter((item) => item.ownerId === userId)
      : [];
    const playlists = [...curatedPlaylists, ...own].map((item) =>
      playlistView(item, userId),
    );
    res.json({ playlists });
  });

  router.post("/", requireUser, (req, res) => {
    const { title, trackId } = req.body;
    const trackIds = trackId === undefined ? [] : [requireTrack(trackId).id];
    const ownerId = req.user.id;
    const playlist = store.update((data) => {
      const created = {
        id: `custom-${randomUUID()}`,
        ownerId,
        title:
          title === undefined
            ? defaultTitle(data.playlists, ownerId)
            : textField(title, "Playlist title", 100),
        description: "",
        imageSrc: coverFor(trackIds),
        trackIds,
      };
      data.playlists.push(created);
      return created;
    });
    res.status(201).json({ playlist: playlistView(playlist, ownerId) });
  });

  router.patch("/:id", requireUser, (req, res) => {
    const { title, description } = req.body;
    const userId = req.user.id;
    const playlist = store.update((data) => {
      const own = findOwnPlaylist(data.playlists, req.params.id, userId);
      if (title !== undefined)
        own.title = textField(title, "Playlist title", 100);
      if (description !== undefined) {
        if (
          typeof description !== "string" ||
          description.trim().length > 500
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

  router.delete("/:id", requireUser, (req, res) => {
    store.update((data) => {
      const playlist = findOwnPlaylist(
        data.playlists,
        req.params.id,
        req.user.id,
      );
      data.playlists = data.playlists.filter((item) => item.id !== playlist.id);
    });
    res.status(204).end();
  });

  function updateTracks(req, res, remove) {
    const userId = req.user.id;
    const playlist = store.update((data) => {
      const own = findOwnPlaylist(data.playlists, req.params.id, userId);
      const { id } = requireTrack(
        remove ? req.params.trackId : req.body.trackId,
      );
      if (remove) {
        own.trackIds = own.trackIds.filter((trackId) => trackId !== id);
      } else if (!own.trackIds.includes(id)) {
        own.trackIds.push(id);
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
