import TrackActions from "../TrackActions/TrackActions";
import styles from "./TrackItem.module.css";

export default function TrackItem({
  trackIndex = "01",
  title = "Guilt Trip",
  artist = "Kanye West",
  genre = "Classics",
  duration = "4:03",
  imageSrc = "/assets/images/guilt-trip.jpg",
  viewMode = "grid",
  isActive = false,
  isPlaying = false,
  onSelect,
  isLiked = false,
  onToggleLike,
  onAddToPlaylist,
  onRemove,
  isPending = false,
}) {
  const playLabel = `${isActive && isPlaying ? "Pause" : "Play"} ${title}`;
  const selectionProps = onSelect
    ? {
        onClick: onSelect,
        role: "button",
        tabIndex: 0,
        "aria-label": playLabel,
        onKeyDown: (event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            onSelect?.();
          }
        },
      }
    : undefined;
  const actions = (
    <TrackActions
      title={title}
      isLiked={isLiked}
      onToggleLike={onToggleLike}
      onAddToPlaylist={onAddToPlaylist}
      onRemove={onRemove}
      isPending={isPending}
    />
  );

  if (viewMode === "list") {
    return (
      <div className={styles.listContainer}>
        <article
          className={`${styles.listRow} ${isActive ? styles.listRowActive : ""}`}
          data-playable={Boolean(onSelect)}
          {...selectionProps}
        >
          <span className={styles.trackIndex}>
            {isActive && isPlaying ? (
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="currentColor"
                className={styles.playingIndicator}
                aria-hidden="true"
              >
                <rect x="2" y="10" width="4" height="10" rx="1" />
                <rect x="10" y="4" width="4" height="16" rx="1" />
                <rect x="18" y="7" width="4" height="13" rx="1" />
              </svg>
            ) : (
              trackIndex
            )}
          </span>
          <div className={styles.listCoverWrapper}>
            <img
              src={imageSrc}
              alt={`${title} cover`}
              className={styles.listCoverImg}
              loading="lazy"
            />
          </div>
          <div className={styles.listMeta}>
            <h4
              className={`${styles.listTitle} ${isActive ? styles.textActive : ""}`}
            >
              {title}
            </h4>
            <span className={styles.listArtist}>{artist}</span>
          </div>
          <span className={styles.listGenre}>{genre}</span>
          <time className={styles.listDuration}>{duration}</time>
        </article>
        {actions}
      </div>
    );
  }

  return (
    <div
      className={`${styles.gridCard} ${isActive ? styles.gridCardActive : ""}`}
      data-playable={Boolean(onSelect)}
    >
      <article className={styles.selectionArea} {...selectionProps}>
        <div className={styles.gridCoverWrapper}>
          <img
            src={imageSrc}
            alt={`${title} cover`}
            className={styles.gridCoverImg}
            loading="lazy"
          />
          {onSelect && (
            <div className={styles.playOverlay} aria-hidden="true">
              <span className={styles.playOverlayBtn}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  {isActive && isPlaying ? (
                    <>
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </>
                  ) : (
                    <polygon points="6 4 20 12 6 20 6 4" />
                  )}
                </svg>
              </span>
            </div>
          )}
        </div>
        <h4
          className={`${styles.gridTitle} ${isActive ? styles.textActive : ""}`}
        >
          {title}
        </h4>
        <span className={styles.gridArtist}>{artist}</span>
      </article>
      {actions}
    </div>
  );
}
