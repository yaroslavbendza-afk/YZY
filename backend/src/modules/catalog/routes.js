import { Router } from "express";
export function createTrackRoutes(store) {
  const router = Router();
  router.get("/", async (req, res) => {
    const { q, genre: genreQuery } = req.query;
    const search = normalize(q);
    const genre = normalize(genreQuery);
    const tracks = await store.listTracks();
    const foundTracks = tracks.filter((track) => {
      const matchesGenre =
        !genre || genre === "all" || track.genre.toLowerCase() === genre;
      const matchesSearch = [track.title, track.artist, track.genre].some(
        (value) => value.toLowerCase().includes(search),
      );
      return matchesGenre && matchesSearch;
    });
    res.json({ tracks: foundTracks });
  });
  return router;
}

function normalize(value) {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim().toLowerCase() : "";
}
