import { createServer } from "node:http";
import express from "express";
import { docsRoutes } from "./docs/routes.js";
import { ApiError, handleError } from "./http/errors.js";
import {
  checkJsonObject,
  checkJsonType,
  checkOrigin,
} from "./http/validation.js";
import { createAuth } from "./modules/auth/routes.js";
import { createTrackRoutes } from "./modules/catalog/routes.js";
import { createLikeRoutes } from "./modules/library/likes.js";
import { createPlaylistRoutes } from "./modules/library/playlists.js";
import { createStemJobs } from "./modules/stems/jobs.js";
import { createStemRoutes } from "./modules/stems/routes.js";
import { openStore } from "./storage/json-store.js";

export function createApiServer({
  dataFile,
  store = openStore(dataFile),
  stemJobs = createStemJobs(),
} = {}) {
  const auth = createAuth(store);
  const app = express();
  app.disable("x-powered-by");

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use("/api", docsRoutes);
  app.use("/api", checkOrigin, auth.identifyUser);
  app.use("/api/stems", createStemRoutes(stemJobs, auth.requireUser));
  app.use(
    "/api",
    checkJsonType,
    express.json({ limit: "64kb" }),
    checkJsonObject,
  );
  app.use("/api/auth", auth.router);
  app.use("/api/tracks", createTrackRoutes(store));
  app.use("/api/playlists", createPlaylistRoutes(store, auth.requireUser));
  app.use("/api/likes", createLikeRoutes(store, auth.requireUser));

  app.use(() => {
    throw new ApiError(404, "API endpoint not found.");
  });
  app.use(handleError);
  const server = createServer(app);
  server.on("close", () => stemJobs.close());
  return server;
}
