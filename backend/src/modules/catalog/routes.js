import { Router } from "express";
import { tracks } from "./catalog.js";

export const trackRoutes = Router();

trackRoutes.get("/", (req, res) => {
  const { q, genre: genreQuery } = req.query;
  const search = normalize(q);
  const genre = normalize(genreQuery);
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

function normalize(value) {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim().toLowerCase() : "";
}
