import { useEffect, useRef, useState } from "react";
import RequestState from "../../ui/RequestState/RequestState";
import styles from "./PlaylistPicker.module.css";

export default function PlaylistPicker({
  track,
  playlists,
  isLoading,
  isPending,
  error,
  onRetry,
  onClose,
  onAdd,
  onCreate,
}) {
  const dialog = useRef(null);
  const [actionError, setActionError] = useState(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const submit = async (action) => {
    setActionError(null);
    try {
      await action();
    } catch (failure) {
      if (failure.name === "AbortError") return;
      setActionError(failure.message);
    }
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="playlist-picker-heading"
      onCancel={onClose}
    >
      <header>
        <h2 id="playlist-picker-heading">Add to playlist</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close playlist picker"
        >
          ×
        </button>
      </header>
      <p>
        {track.title} · {track.artist}
      </p>
      <RequestState isLoading={isLoading} error={error} onRetry={onRetry} />
      {actionError && <p role="alert">{actionError}</p>}
      <div className={styles.list}>
        {playlists.map((playlist) => {
          const isAdded = playlist.trackIds.includes(track.id);
          return (
            <button
              key={playlist.id}
              type="button"
              disabled={isPending || isAdded}
              onClick={() => submit(() => onAdd(playlist.id))}
            >
              <span>{playlist.title}</span>
              <small>
                {isAdded ? "Already added" : `${playlist.songCount} songs`}
              </small>
            </button>
          );
        })}
      </div>
      {!isLoading && !error && !playlists.length && (
        <p>Create a playlist to save this song.</p>
      )}
      <button
        type="button"
        className={styles.create}
        disabled={isPending || isLoading || Boolean(error)}
        onClick={() => submit(onCreate)}
      >
        {isPending ? "Saving…" : "Create playlist and add song"}
      </button>
    </dialog>
  );
}
