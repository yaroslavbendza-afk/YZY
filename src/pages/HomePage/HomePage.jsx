import { useState } from "react";
import TrackItem from "../../components/playlist/TrackItem/TrackItem";
import TrackActions from "../../components/playlist/TrackActions/TrackActions";
import { Link } from "react-router";
import RequestState from "../../components/ui/RequestState/RequestState";
import { isPlayableTrack } from "../../hooks/playerState.js";
import styles from "./HomePage.module.css";

const categories = ["All", "Rap", "Hip-Hop", "Trap", "Classics"];

export default function HomePage({
  currentTrack = null,
  queueTrackIds = [],
  isPlaying = false,
  onPlayTrack,
  onOpenStemPlayer,
  searchQuery = "",
  tracks = [],
  likedTrackIds = [],
  onToggleLike,
  onAddToPlaylist,
  isPending,
  isLoading,
  error,
  onRetry,
}) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [viewMode, setViewMode] = useState("grid");
  const featured = tracks[0];
  const remainingTracks = tracks.slice(1);
  const stemTracks = remainingTracks.filter((track) => track.stems);
  const catalogPreviews = remainingTracks.filter((track) => !track.stems);
  const popularTracks = catalogPreviews.slice(0, 6);
  const recommendedTracks = catalogPreviews.slice(6);
  const isStemQueue =
    stemTracks.length === queueTrackIds.length &&
    stemTracks.every((track, index) => track.id === queueTrackIds[index]);

  const filterTracks = (tracks) => {
    return tracks.filter((track) => {
      const matchesCategory =
        selectedCategory === "All" ||
        track.genre.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        track.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        track.artist.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  };

  const visiblePopular = filterTracks(popularTracks);
  const visibleRecommended = filterTracks(recommendedTracks);
  const visibleTracks = [...visiblePopular, ...visibleRecommended].filter(
    isPlayableTrack,
  );
  const isVisibleQueue =
    visibleTracks.length === queueTrackIds.length &&
    visibleTracks.every((track, index) => track.id === queueTrackIds[index]);
  const featuredQueue = tracks.filter(isPlayableTrack);
  const isFeaturedQueue =
    featuredQueue.length === queueTrackIds.length &&
    featuredQueue.every((track, index) => track.id === queueTrackIds[index]);

  const featuredPlaying =
    currentTrack?.id === featured?.id && isPlaying && isFeaturedQueue;

  if (isLoading || error)
    return (
      <main className={styles.page}>
        <RequestState isLoading={isLoading} error={error} onRetry={onRetry} />
      </main>
    );
  if (!tracks.length)
    return (
      <main className={styles.page}>
        <h1>No songs available</h1>
      </main>
    );

  return (
    <main className={styles.page}>
      <section className={styles.featuredCard} aria-label="Featured Song">
        <div className={styles.featuredContent}>
          <h1 className={styles.featuredTitle}>{featured.title}</h1>
          <p className={styles.featuredMeta}>
            {featured.artist} · {featured.duration}
          </p>
          <div className={styles.featuredActions}>
            {isPlayableTrack(featured) && (
              <button
                type="button"
                className={styles.playBtn}
                aria-label={`${featuredPlaying ? "Pause" : "Play"} ${featured.title}`}
                onClick={() => onPlayTrack?.(featured, featuredQueue)}
              >
                {featuredPlaying ? (
                  <>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                    Pause
                  </>
                ) : (
                  <>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <polygon points="6 4 20 12 6 20 6 4" />
                    </svg>
                    Play
                  </>
                )}
              </button>
            )}
            {featured.stems && (
              <button
                type="button"
                className={styles.stemButton}
                aria-haspopup="dialog"
                onClick={() => onOpenStemPlayer(featured, featuredQueue)}
              >
                Stem Player
              </button>
            )}
            <TrackActions
              title={featured.title}
              isLiked={likedTrackIds.includes(featured.id)}
              onToggleLike={() => onToggleLike(featured)}
              onAddToPlaylist={() => onAddToPlaylist(featured)}
              isPending={isPending}
            />
          </div>
          <Link className={styles.stemStudioLink} to="/stems">
            Split your own track
          </Link>
        </div>

        <div className={styles.featuredCoverWrapper}>
          <img
            src={featured.imageSrc}
            alt={`${featured.title} artwork`}
            className={styles.featuredCoverImg}
          />
        </div>
      </section>

      {tracks.length > 1 && (
        <>
          {stemTracks.length > 0 && (
            <section className={styles.section} aria-labelledby="stems-heading">
              <header className={styles.sectionHeader}>
                <h2 id="stems-heading" className={styles.sectionTitle}>
                  Stem tracks
                </h2>
              </header>
              <div
                className={
                  viewMode === "grid" ? styles.tracksGrid : styles.tracksList
                }
              >
                {stemTracks.map((track) => (
                  <TrackItem
                    key={track.id}
                    {...track}
                    trackIndex={track.index}
                    viewMode={viewMode}
                    isActive={currentTrack?.id === track.id}
                    isPlaying={
                      isPlaying && isStemQueue && currentTrack?.id === track.id
                    }
                    onSelect={() => onPlayTrack?.(track, stemTracks)}
                    isLiked={likedTrackIds.includes(track.id)}
                    onToggleLike={() => onToggleLike(track)}
                    onAddToPlaylist={() => onAddToPlaylist(track)}
                    isPending={isPending}
                  />
                ))}
              </div>
            </section>
          )}

          <section
            className={styles.controlsRow}
            aria-label="Filters and View Controls"
          >
            <div className={styles.genreList} role="tablist">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={`${styles.genreChip} ${selectedCategory === category ? styles.activeGenre : ""}`}
                  onClick={() => setSelectedCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className={styles.viewToggle} aria-label="Toggle layout">
              <button
                type="button"
                className={`${styles.viewButton} ${viewMode === "grid" ? styles.activeView : ""}`}
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                </svg>
              </button>
              <button
                type="button"
                className={`${styles.viewButton} ${viewMode === "list" ? styles.activeView : ""}`}
                onClick={() => setViewMode("list")}
                aria-label="List view"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
              </button>
            </div>
          </section>

          <section className={styles.section} aria-labelledby="popular-heading">
            <header className={styles.sectionHeader}>
              <h2 id="popular-heading" className={styles.sectionTitle}>
                Popular songs
              </h2>
              <span className={styles.counterBadge}>
                {visiblePopular.length}
              </span>
            </header>

            {visiblePopular.length > 0 ? (
              <div
                className={
                  viewMode === "grid" ? styles.tracksGrid : styles.tracksList
                }
              >
                {visiblePopular.map((track) => (
                  <TrackItem
                    key={track.id}
                    trackIndex={track.index}
                    title={track.title}
                    artist={track.artist}
                    genre={track.genre}
                    duration={track.duration}
                    imageSrc={track.imageSrc}
                    viewMode={viewMode}
                    isActive={currentTrack?.id === track.id}
                    isPlaying={
                      isPlaying &&
                      isVisibleQueue &&
                      currentTrack?.id === track.id
                    }
                    onSelect={
                      isPlayableTrack(track)
                        ? () => onPlayTrack?.(track, visibleTracks)
                        : undefined
                    }
                    isLiked={likedTrackIds.includes(track.id)}
                    onToggleLike={() => onToggleLike(track)}
                    onAddToPlaylist={() => onAddToPlaylist(track)}
                    isPending={isPending}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.emptyNotice}>
                No popular songs found matching &quot;
                {searchQuery || selectedCategory}&quot;
              </p>
            )}
          </section>

          <section
            className={styles.section}
            aria-labelledby="recommended-heading"
          >
            <header className={styles.sectionHeader}>
              <h2 id="recommended-heading" className={styles.sectionTitle}>
                Recommended songs
              </h2>
              <span className={styles.counterBadge}>
                {visibleRecommended.length}
              </span>
            </header>

            {visibleRecommended.length > 0 ? (
              <div
                className={
                  viewMode === "grid" ? styles.tracksGrid : styles.tracksList
                }
              >
                {visibleRecommended.map((track) => (
                  <TrackItem
                    key={track.id}
                    trackIndex={track.index}
                    title={track.title}
                    artist={track.artist}
                    genre={track.genre}
                    duration={track.duration}
                    imageSrc={track.imageSrc}
                    viewMode={viewMode}
                    isActive={currentTrack?.id === track.id}
                    isPlaying={
                      isPlaying &&
                      isVisibleQueue &&
                      currentTrack?.id === track.id
                    }
                    onSelect={
                      isPlayableTrack(track)
                        ? () => onPlayTrack?.(track, visibleTracks)
                        : undefined
                    }
                    isLiked={likedTrackIds.includes(track.id)}
                    onToggleLike={() => onToggleLike(track)}
                    onAddToPlaylist={() => onAddToPlaylist(track)}
                    isPending={isPending}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.emptyNotice}>
                No recommended songs found matching &quot;
                {searchQuery || selectedCategory}&quot;
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
