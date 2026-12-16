import TrackItem from "../../components/playlist/TrackItem/TrackItem";
import styles from "./SearchPage.module.css";
import RequestState from "../../components/ui/RequestState/RequestState";
import useTracks from "../../hooks/useTracks";
import useDebouncedValue from "../../hooks/useDebouncedValue";
import { isPlayableTrack } from "../../hooks/playerState.js";

const browseCategories = [
  {
    id: "c1",
    title: "Hip-Hop",
    color: "linear-gradient(135deg, #ef4444, #991b1b)",
  },
  {
    id: "c2",
    title: "Rap Anthems",
    query: "Rap",
    color: "linear-gradient(135deg, #f59e0b, #b45309)",
  },
  {
    id: "c3",
    title: "Trap Nation",
    query: "Trap",
    color: "linear-gradient(135deg, #8b5cf6, #5b21b6)",
  },
  {
    id: "c4",
    title: "Classics",
    color: "linear-gradient(135deg, #10b981, #047857)",
  },
];

export default function SearchPage({
  currentTrack = null,
  queueTrackIds = [],
  isPlaying = false,
  onPlayTrack,
  searchQuery = "",
  onSearchChange,
  likedTrackIds = [],
  onToggleLike,
  onAddToPlaylist,
  isPending,
}) {
  const activeQuery = searchQuery;
  const debouncedQuery = useDebouncedValue(activeQuery, 250);
  const {
    tracks: results,
    isLoading,
    error,
    refetch,
  } = useTracks({ query: debouncedQuery });
  const isSearching = isLoading || debouncedQuery !== activeQuery;
  const playableResults = results.filter(isPlayableTrack);
  const isResultsQueue =
    playableResults.length === queueTrackIds.length &&
    playableResults.every((track, index) => track.id === queueTrackIds[index]);

  const handleQueryChange = (val) => {
    if (onSearchChange) onSearchChange(val);
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Search</h1>
        <div className={styles.searchBarWrapper}>
          <span className={styles.searchIcon}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </span>
          <input
            type="search"
            value={activeQuery}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Artists, songs, or genres..."
            className={styles.searchInput}
            aria-label="Search music"
          />
          {activeQuery && (
            <button
              type="button"
              onClick={() => handleQueryChange("")}
              className={styles.clearBtn}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      </header>

      {activeQuery ? (
        <section className={styles.resultsSection} aria-label="Search results">
          <h2 className={styles.sectionTitle}>
            Results for &quot;{activeQuery}&quot; ({results.length})
          </h2>

          {isSearching || error ? (
            <RequestState
              isLoading={isSearching}
              error={error}
              onRetry={refetch}
            />
          ) : results.length > 0 ? (
            <div className={styles.resultsList}>
              {results.map((track) => (
                <TrackItem
                  key={track.id}
                  trackIndex={track.index}
                  title={track.title}
                  artist={track.artist}
                  genre={track.genre}
                  duration={track.duration}
                  imageSrc={track.imageSrc}
                  viewMode="list"
                  isActive={currentTrack?.id === track.id}
                  isPlaying={
                    isPlaying && isResultsQueue && currentTrack?.id === track.id
                  }
                  onSelect={
                    isPlayableTrack(track)
                      ? () => onPlayTrack?.(track, playableResults)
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
            <div className={styles.noResults}>
              <p>No results found for &quot;{activeQuery}&quot;</p>
              <span>Please check the spelling or browse categories below.</span>
            </div>
          )}
        </section>
      ) : (
        <section
          className={styles.browseSection}
          aria-label="Browse all genres"
        >
          <h2 className={styles.sectionTitle}>Browse All</h2>
          <div className={styles.browseGrid}>
            {browseCategories.map((category) => (
              <div
                key={category.id}
                className={styles.browseCard}
                style={{ background: category.color }}
                onClick={() =>
                  handleQueryChange(category.query || category.title)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleQueryChange(category.query || category.title);
                  }
                }}
              >
                <h3 className={styles.browseCardTitle}>{category.title}</h3>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
