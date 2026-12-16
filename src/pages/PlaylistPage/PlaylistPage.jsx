import { useState } from "react";
import { Link, useParams } from "react-router";
import NotFoundPage from "../NotFoundPage/NotFoundPage";
import TrackItem from "../../components/playlist/TrackItem/TrackItem";
import RequestState from "../../components/ui/RequestState/RequestState";
import { isPlayableTrack } from "../../hooks/playerState.js";
import styles from "./PlaylistPage.module.css";

function PlaylistEditor({ playlist, isPending, onSave, onCancel }) {
  const [title, setTitle] = useState(playlist.title);
  const [description, setDescription] = useState(playlist.description || "");
  const [error, setError] = useState(null);
  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Enter a playlist name.");
      return;
    }
    setError(null);
    try {
      await onSave(playlist.id, {
        title: title.trim(),
        description: description.trim(),
      });
      onCancel();
    } catch (failure) {
      setError(failure.message);
    }
  };
  return (
    <form className={styles.editor} onSubmit={submit}>
      <label htmlFor="playlist-name">Playlist name</label>
      <input
        id="playlist-name"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        required
        maxLength={100}
        autoFocus
      />
      <label htmlFor="playlist-description">Description</label>
      <textarea
        id="playlist-description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={500}
      />
      {error && <p role="alert">{error}</p>}
      <div className={styles.actionsBar}>
        <button
          className={styles.playAllBtn}
          type="submit"
          disabled={isPending}
        >
          {isPending ? "Saving…" : "Save changes"}
        </button>
        <button
          className={styles.secondaryBtn}
          type="button"
          disabled={isPending}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function PlaylistPage({
  currentTrack = null,
  queueTrackIds = [],
  isPlaying = false,
  onPlayTrack,
  onTogglePlay,
  playlists = [],
  tracks: catalog = [],
  likedTrackIds = [],
  onToggleLike,
  onAddToPlaylist,
  isPending,
  isLoading,
  error,
  onRetry,
  onUpdatePlaylist,
  onDeletePlaylist,
  onRemoveTrack,
}) {
  const { playlistId } = useParams();
  const [editingId, setEditingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const playlist = playlists.find((item) => item.id === playlistId);
  if (isLoading || error)
    return (
      <main className={styles.page}>
        <RequestState isLoading={isLoading} error={error} onRetry={onRetry} />
      </main>
    );
  if (!playlist) return <NotFoundPage isPlaylist />;

  const tracks = playlist.trackIds
    .map((id) => catalog.find((track) => track.id === id))
    .filter(Boolean);
  const duration = tracks.reduce((total, track) => {
    const [minutes, seconds] = track.duration.split(":").map(Number);
    return total + minutes * 60 + seconds;
  }, 0);
  const playableTracks = tracks.filter(isPlayableTrack);
  const isThisQueue =
    playableTracks.length === queueTrackIds.length &&
    playableTracks.every((track, index) => track.id === queueTrackIds[index]);
  const isPlayingThisPlaylist =
    isPlaying &&
    isThisQueue &&
    playableTracks.some((track) => track.id === currentTrack?.id);
  const handlePlayAll = () => {
    if (isThisQueue && currentTrack) onTogglePlay();
    else if (playableTracks.length)
      onPlayTrack(playableTracks[0], playableTracks);
  };
  const perform = async (action) => {
    setActionError(null);
    try {
      await action();
    } catch (failure) {
      setActionError(failure.message);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.cover}>
          <img
            src={playlist.imageSrc}
            alt={`${playlist.title} cover`}
            className={styles.coverImg}
          />
        </div>
        <div className={styles.meta}>
          <span className={styles.typeBadge}>PLAYLIST</span>
          <h1 className={styles.title}>{playlist.title}</h1>
          <p className={styles.description}>
            {playlist.description ||
              "Your personal collection of favorite songs."}
          </p>
          <div className={styles.details}>
            <strong>
              {playlist.editable ? "Your playlist" : "YZY Curated"}
            </strong>
            <span>•</span>
            <span>{tracks.length} songs</span>
            <span>•</span>
            <span>
              {Math.floor(duration / 60)} min
              {duration % 60 ? ` ${duration % 60} sec` : ""}
            </span>
          </div>
        </div>
      </header>
      <div className={styles.actionsBar}>
        <button
          type="button"
          onClick={handlePlayAll}
          className={styles.playAllBtn}
          disabled={!playableTracks.length}
        >
          {isPlayingThisPlaylist ? "Pause" : "Play All"}
        </button>
        {playlist.editable && (
          <>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={isPending}
              onClick={() => setEditingId(playlist.id)}
            >
              Rename playlist
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={isPending}
              onClick={() => setDeletingId(playlist.id)}
            >
              Delete playlist
            </button>
          </>
        )}
      </div>
      {editingId === playlist.id && (
        <PlaylistEditor
          key={playlist.id}
          playlist={playlist}
          isPending={isPending}
          onSave={onUpdatePlaylist}
          onCancel={() => setEditingId(null)}
        />
      )}
      {deletingId === playlist.id && (
        <div className={styles.confirm}>
          <p>Delete “{playlist.title}” from your library?</p>
          <button
            className={styles.secondaryBtn}
            type="button"
            disabled={isPending}
            onClick={() => perform(() => onDeletePlaylist(playlist.id))}
          >
            Delete permanently
          </button>
          <button
            className={styles.secondaryBtn}
            type="button"
            disabled={isPending}
            onClick={() => setDeletingId(null)}
          >
            Cancel
          </button>
        </div>
      )}
      {actionError && <p role="alert">{actionError}</p>}
      <section className={styles.tracksSection} aria-label="Tracks in playlist">
        <h2 className={styles.sectionTitle}>Tracks</h2>
        <div className={styles.tracksList}>
          {!tracks.length && (
            <p>
              This playlist is empty.{" "}
              <Link className={styles.secondaryBtn} to="/search">
                Find songs to add
              </Link>
            </p>
          )}
          {tracks.map((track, index) => (
            <TrackItem
              key={track.id}
              {...track}
              trackIndex={String(index + 1).padStart(2, "0")}
              viewMode="list"
              isActive={currentTrack?.id === track.id}
              isPlaying={isPlayingThisPlaylist && currentTrack?.id === track.id}
              onSelect={
                isPlayableTrack(track)
                  ? () => onPlayTrack(track, playableTracks)
                  : undefined
              }
              isLiked={likedTrackIds.includes(track.id)}
              onToggleLike={() => onToggleLike(track)}
              onAddToPlaylist={() => onAddToPlaylist(track)}
              onRemove={
                playlist.editable
                  ? () => perform(() => onRemoveTrack(playlist.id, track.id))
                  : undefined
              }
              isPending={isPending}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
