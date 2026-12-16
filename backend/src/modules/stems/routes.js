import { raw, Router } from "express";
import { maxUploadBytes } from "../../../../shared/stemConfig.js";
import { ApiError } from "../../http/errors.js";
import { textField } from "../../http/validation.js";

const uploadTypes = ["audio/mpeg", "audio/wav", "audio/x-wav"];

function looksLikeAudio(bytes, isMp3) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) return false;
  if (isMp3)
    return (
      bytes.toString("ascii", 0, 3) === "ID3" ||
      (bytes[0] === 255 && (bytes[1] & 224) === 224)
    );
  return (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WAVE"
  );
}

export function createStemRoutes(jobs, requireUser) {
  const router = Router();
  router.use(requireUser);

  router.post(
    "/jobs",
    raw({ type: uploadTypes, limit: maxUploadBytes, inflate: false }),
    (req, res) => {
      if (!req.is(uploadTypes))
        throw new ApiError(415, "Upload an MP3 or WAV file.");
      if (!looksLikeAudio(req.body, req.is("audio/mpeg")))
        throw new ApiError(400, "The upload is not a valid MP3 or WAV file.");
      const title =
        req.query.title === undefined
          ? "Separated track"
          : textField(req.query.title, "Title", 100);
      const job = jobs.start(req.user.id, title, req.body);
      res.location(`/api/stems/jobs/${job.id}`).status(202).json({ job });
    },
  );

  router.get("/jobs", (req, res) => res.json({ jobs: jobs.list(req.user.id) }));
  router.get("/jobs/:id", (req, res) =>
    res.json({ job: jobs.get(req.user.id, req.params.id) }),
  );
  router.get("/jobs/:id/audio/:stem", (req, res, next) => {
    const file = jobs.audio(req.user.id, req.params.id, req.params.stem);
    res.type("audio/wav").sendFile(file, { cacheControl: false }, (error) => {
      if (error?.status === 404)
        return next(new ApiError(404, "Stem audio is no longer available."));
      if (error) next(error);
    });
  });
  router.use(() => {
    throw new ApiError(404, "API endpoint not found.");
  });
  return router;
}
