import { useState } from "react";
import { Link } from "react-router";
import TrackItem from "../../components/playlist/TrackItem/TrackItem";
import RequestState from "../../components/ui/RequestState/RequestState";
import { isPlayableTrack } from "../../hooks/playerState.js";
import styles from "./LibraryPage.module.css";

const tabs = ["Playlists", "Liked Songs"];

export default function LibraryPage({
  currentTrack = null,
  queueTrackIds = [],
  isPlaying = false,
  onPlayTrack,
  onTogglePlay,
  playlists = [],
  tracks = [],
  likedTrackIds = [],
  onToggleLike,
  onAddToPlaylist,
  isPending,
  isLoading,
  error,
  onRetry,
  isLoggedIn,
  onCreatePlaylist,
}) {
  const [activeTab, setActiveTab] = useState("Playlists");
  const likedTracks = likedTrackIds
    .map((id) => tracks.find((track) => track.id === id))
    .filter(Boolean);
  const playableLikes = likedTracks.filter(isPlayableTrack);
  const isLikedQueue =
    playableLikes.length === queueTrackIds.length &&
    playableLikes.every((track, index) => track.id === queueTrackIds[index]);
  const isPlayingLiked =
    isPlaying && isLikedQueue && likedTrackIds.includes(currentTrack?.id);
  const handlePlayLiked = () => {
    if (isLikedQueue && currentTrack) onTogglePlay();
    else if (playableLikes.length) onPlayTrack(playableLikes[0], playableLikes);
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Your Library</h1>
        <div
          className={styles.tabsGroup}
          role="tablist"
          aria-label="Library sections"
        >
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`${styles.tab} ${activeTab === tab ? styles.activeTab : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>
      <section className={styles.likedBanner} aria-label="Liked Songs">
        <div className={styles.likedMeta}>
          <h2 className={styles.likedTitle}>Liked Songs</h2>
          <span className={styles.likedCount}>
            {likedTracks.length} favorite songs
          </span>
        </div>
        <button
          type="button"
          onClick={handlePlayLiked}
          className={styles.likedPlayButton}
          disabled={!playableLikes.length}
          aria-label={isPlayingLiked ? "Pause Liked Songs" : "Play Liked Songs"}
        >
          {isPlayingLiked ? "Ⅱ" : "▶"}
        </button>
      </section>
      {!isLoggedIn && (
        <p>
          <Link to="/auth">Log in</Link> to save your playlists and liked songs.
        </p>
      )}
      <RequestState isLoading={isLoading} error={error} onRetry={onRetry} />
      {!isLoading &&
        !error &&
        (activeTab === "Playlists" ? (
          <section className={styles.section} aria-label="All Playlists">
            <div className={styles.header}>
              <h2 className={styles.sectionTitle}>All Playlists</h2>
              <button
                className={styles.tab}
                type="button"
                disabled={isPending}
                onClick={onCreatePlaylist}
              >
                Create playlist
              </button>
            </div>
            <div className={styles.playlistsGrid}>
              {playlists.map((playlist) => (
                <Link
                  key={playlist.id}
                  to={`/playlist/${playlist.id}`}
                  className={styles.playlistItem}
                >
                  <div className={styles.playlistCover}>
                    <img src={playlist.imageSrc} alt={playlist.title} />
                  </div>
                  <div className={styles.playlistInfo}>
                    <h3 className={styles.playlistName}>{playlist.title}</h3>
                    <span className={styles.playlistSongs}>
                      Playlist · {playlist.songCount} songs
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <section className={styles.section} aria-label="Favorite tracks">
            <h2 className={styles.sectionTitle}>Your liked songs</h2>
            {!likedTracks.length && (
              <p>
                No liked songs yet. Use the heart beside a song to save it here.
              </p>
            )}
            {likedTracks.map((track) => (
              <TrackItem
                key={track.id}
                {...track}
                viewMode="list"
                isLiked
                isActive={currentTrack?.id === track.id}
                isPlaying={isPlayingLiked && currentTrack?.id === track.id}
                onSelect={
                  isPlayableTrack(track)
                    ? () => onPlayTrack(track, playableLikes)
                    : undefined
                }
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
                isPending={isPending}
              />
            ))}
          </section>
        ))}
    </main>
  );
}
