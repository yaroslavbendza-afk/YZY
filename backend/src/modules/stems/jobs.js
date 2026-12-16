import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { separatedStemNames } from "../../../../shared/stemConfig.js";
import { ApiError } from "../../http/errors.js";

const cacheDirectory = fileURLToPath(
  new URL("../../../data/neural-cache/", import.meta.url),
);
const retentionMs = 30 * 60 * 1000;
const maxResults = 4;

function runWorker(input, directory, signal, onProgress) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = fork(
      new URL("./worker.js", import.meta.url),
      [input, directory],
      {
        env: {
          ...process.env,
          AUDIO_NEURAL_CACHE: process.env.AUDIO_NEURAL_CACHE || cacheDirectory,
        },
        execArgv: [],
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      },
    );
    let result;
    const stop = () => worker.kill();
    const timeout = setTimeout(stop, 8 * 60 * 1000);
    signal.addEventListener("abort", stop, { once: true });
    worker.on("message", (message) => {
      if (Number.isInteger(message.progress)) onProgress(message.progress);
      else result = message;
    });
    worker.once("error", reject);
    worker.once("close", (code) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      if (code === 0 && result) resolve(result);
      else
        reject(new Error("SCNet worker stopped before completing the track."));
    });
  });
}

function jobView(job) {
  const status = {
    id: job.id,
    title: job.title,
    status: job.status,
    progress: job.progress,
  };
  if (job.error) status.error = job.error;
  if (job.status === "ready") {
    const length = Math.floor(job.seconds);
    status.track = {
      id: job.id,
      title: job.title,
      artist: "Your upload",
      duration: `${Math.floor(length / 60)}:${String(length % 60).padStart(2, "0")}`,
      durationSeconds: job.seconds,
      imageSrc: "/assets/images/playlist-placeholder.svg",
      isUpload: true,
      stems: Object.fromEntries(
        separatedStemNames.map((name) => [
          name,
          `/api/stems/jobs/${job.id}/audio/${name}`,
        ]),
      ),
    };
  }
  return status;
}

async function clearFiles(directory) {
  if (!directory) return;
  const files = ["input", ...separatedStemNames.map((name) => `${name}.wav`)];
  try {
    await Promise.all(
      files.map((name) => rm(join(directory, name), { force: true })),
    );
    await rmdir(directory);
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Stem cleanup:", error.message);
  }
}

export function createStemJobs({ run = runWorker } = {}) {
  const jobs = new Map();
  const shutdown = new AbortController();
  let active = null;

  function remove(job) {
    clearTimeout(job.expiry);
    jobs.delete(job.id);
    void clearFiles(job.directory);
  }

  async function processJob(job, bytes) {
    try {
      job.directory = await mkdtemp(join(tmpdir(), "yzy-stems-"));
      const input = join(job.directory, "input");
      await writeFile(input, bytes);
      bytes = null;
      const result = await run(
        input,
        job.directory,
        shutdown.signal,
        (progress) => {
          job.progress = progress;
        },
      );
      if (result.error) throw new ApiError(400, result.error);
      await rm(input, { force: true });
      job.seconds = result.seconds;
      job.progress = 100;
      job.status = "ready";
    } catch (error) {
      job.error =
        error instanceof ApiError
          ? error.message
          : "Separation stopped. Try again with a shorter track.";
      job.status = "failed";
      await clearFiles(job.directory);
      job.directory = null;
    } finally {
      active = null;
      if (shutdown.signal.aborted) remove(job);
      else job.expiry = setTimeout(() => remove(job), retentionMs).unref();
    }
  }

  function find(ownerId, id) {
    const job = jobs.get(id);
    if (!job || job.ownerId !== ownerId)
      throw new ApiError(404, "Stem job not found.");
    return job;
  }

  return {
    start(ownerId, title, bytes) {
      if (active)
        throw new ApiError(
          409,
          "Another track is being separated. Try again when it finishes.",
        );
      while (jobs.size >= maxResults) remove(jobs.values().next().value);
      const job = {
        id: randomUUID(),
        ownerId,
        title,
        status: "processing",
        progress: 0,
      };
      jobs.set(job.id, job);
      active = job;
      void processJob(job, bytes);
      return jobView(job);
    },
    list(ownerId) {
      return [...jobs.values()]
        .reverse()
        .filter((job) => job.ownerId === ownerId)
        .map(jobView);
    },
    get(ownerId, id) {
      return jobView(find(ownerId, id));
    },
    audio(ownerId, id, stem) {
      const job = find(ownerId, id);
      if (job.status !== "ready" || !separatedStemNames.includes(stem)) {
        throw new ApiError(404, "Stem audio not found.");
      }
      return join(job.directory, `${stem}.wav`);
    },
    close() {
      shutdown.abort();
      for (const job of jobs.values()) if (job !== active) remove(job);
    },
  };
}
