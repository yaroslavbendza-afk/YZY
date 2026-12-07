import { Router } from "express";
import { availableTrackIds, requireTrack } from "../catalog/catalog.js";

export function createLikeRoutes(store, requireUser) {
  const router = Router();
  router.use(requireUser);

  router.get("/", async (req, res) => {
    const likes = await store.listLikes(req.user.id);
    res.json({ likedTrackIds: availableTrackIds(likes) });
  });

  router.post("/", async (req, res) => {
    const { id } = requireTrack(req.body.trackId);
    const likedTrackIds = await store.setLike(req.user.id, id, true);
    res.json({ likedTrackIds: availableTrackIds(likedTrackIds) });
  });

  router.delete("/:trackId", async (req, res) => {
    const { id } = requireTrack(req.params.trackId);
    const likedTrackIds = await store.setLike(req.user.id, id, false);
    res.json({ likedTrackIds: availableTrackIds(likedTrackIds) });
  });

  return router;
}
