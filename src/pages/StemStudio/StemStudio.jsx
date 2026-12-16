import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../api/client.js";
import { maxTrackSeconds, maxUploadBytes } from "../../../shared/stemConfig.js";
import styles from "./StemStudio.module.css";

const audioTypes = { mp3: "audio/mpeg", wav: "audio/wav" };

export default function StemStudio({ onPlay }) {
  const [jobs, setJobs] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [listError, setListError] = useState("");
  const [revision, setRevision] = useState(0);
  const upload = useRef(null);
  const isProcessing = jobs.some((job) => job.status === "processing");

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    async function refresh() {
      try {
        const { jobs } = await apiRequest("/stems/jobs", {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setJobs(jobs);
        setListError("");
        if (jobs.some((job) => job.status === "processing")) {
          timer = window.setTimeout(refresh, 1500);
        }
      } catch (error) {
        if (!controller.signal.aborted) setListError(error.message);
      }
    }

    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [revision]);

  useEffect(() => () => upload.current?.abort(), []);

  async function splitTrack(event) {
    event.preventDefault();
    if (upload.current) return;
    setUploadError("");
    const form = event.currentTarget;
    const file = form.elements.track.files[0];
    const extension = file?.name.split(".").at(-1).toLowerCase();
    if (!file?.size || !Object.hasOwn(audioTypes, extension)) {
      setUploadError("Choose an MP3 or WAV file.");
      return;
    }
    if (file.size > maxUploadBytes) {
      setUploadError(`Choose a file up to ${maxUploadBytes / 1024 / 1024} MB.`);
      return;
    }

    const controller = new AbortController();
    upload.current = controller;
    setIsUploading(true);
    try {
      const title =
        file.name
          .slice(0, -(extension.length + 1))
          .trim()
          .slice(0, 100) || "Separated track";
      const params = new URLSearchParams({ title });
      const { job } = await apiRequest(`/stems/jobs?${params}`, {
        method: "POST",
        contentType: audioTypes[extension],
        body: file,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setJobs((previous) => [
        job,
        ...previous.filter((item) => item.id !== job.id),
      ]);
      form.reset();
      setRevision((value) => value + 1);
    } catch (error) {
      if (!controller.signal.aborted) setUploadError(error.message);
    } finally {
      upload.current = null;
      if (!controller.signal.aborted) setIsUploading(false);
    }
  }

  return (
    <section className={styles.studio} aria-labelledby="stem-studio-title">
      <header>
        <h1 id="stem-studio-title">Stem Studio</h1>
        <p>Split a track into vocals, drums, bass and other instruments.</p>
      </header>
      <form className={styles.panel} onSubmit={splitTrack}>
        <label htmlFor="stem-track">Audio file</label>
        <input
          id="stem-track"
          name="track"
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          required
          disabled={isUploading || isProcessing}
          aria-describedby="stem-file-limits"
        />
        <p id="stem-file-limits">
          MP3 or WAV · up to {maxUploadBytes / 1024 / 1024} MB and{" "}
          {maxTrackSeconds / 60} minutes
        </p>
        <button type="submit" disabled={isUploading || isProcessing}>
          {isUploading ? "Uploading…" : "Split track"}
        </button>
        {uploadError && (
          <p className={styles.error} role="alert">
            {uploadError}
          </p>
        )}
      </form>

      {listError && (
        <div className={styles.panel}>
          <p className={styles.error} role="alert">
            {listError}
          </p>
          <button
            type="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Refresh jobs
          </button>
        </div>
      )}

      {jobs.length > 0 && (
        <section className={styles.results} aria-labelledby="stem-jobs-title">
          <h2 id="stem-jobs-title">Recent tracks</h2>
          {jobs.map((job) => (
            <article className={styles.panel} key={job.id}>
              <h3>{job.title}</h3>
              {job.status === "processing" && (
                <>
                  <p>
                    {job.progress
                      ? `Separating track · ${job.progress}%`
                      : "Preparing the track and model…"}
                  </p>
                  <progress
                    max={100}
                    value={job.progress || undefined}
                    aria-label={`Separation progress for ${job.title}`}
                  />
                </>
              )}
              {job.status === "failed" && (
                <p className={styles.error} role="alert">
                  {job.error}
                </p>
              )}
              {job.status === "ready" && (
                <button type="button" onClick={() => onPlay(job.track)}>
                  Play stems
                </button>
              )}
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
