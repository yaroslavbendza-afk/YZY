import { Router } from "express";
import { availableTrackIds, requireTrack } from "../catalog/catalog.js";

export function createLikeRoutes(store, requireUser) {
  const router = Router();
  router.use(requireUser);

  router.get("/", (req, res) => {
    const likes = store.read().likes[req.user.id] ?? [];
    res.json({ likedTrackIds: availableTrackIds(likes) });
  });

  router.post("/", (req, res) => {
    const { id } = requireTrack(req.body.trackId);
    const likedTrackIds = store.update((data) => {
      const likes = data.likes[req.user.id] ?? [];
      if (!likes.includes(id)) likes.push(id);
      data.likes[req.user.id] = likes;
      return likes;
    });
    res.json({ likedTrackIds: availableTrackIds(likedTrackIds) });
  });

  router.delete("/:trackId", (req, res) => {
    const { id } = requireTrack(req.params.trackId);
    const likedTrackIds = store.update((data) => {
      const likes = (data.likes[req.user.id] ?? []).filter(
        (trackId) => trackId !== id,
      );
      data.likes[req.user.id] = likes;
      return likes;
    });
    res.json({ likedTrackIds: availableTrackIds(likedTrackIds) });
  });

  return router;
}
