import styles from "./TrackActions.module.css";

export default function TrackActions({
  title,
  isLiked = false,
  onToggleLike,
  onAddToPlaylist,
  onRemove,
  isPending = false,
}) {
  if (!onToggleLike && !onAddToPlaylist && !onRemove) return null;

  return (
    <div className={styles.actions} aria-label={`Actions for ${title}`}>
      {onToggleLike && (
        <button
          type="button"
          className={`${styles.button} ${isLiked ? styles.liked : ""}`}
          onClick={onToggleLike}
          aria-label={`${isLiked ? "Unlike" : "Like"} ${title}`}
          aria-pressed={isLiked}
          title={isLiked ? "Remove from Liked Songs" : "Save to Liked Songs"}
          disabled={isPending}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill={isLiked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        </button>
      )}
      {onAddToPlaylist && (
        <button
          type="button"
          className={styles.button}
          onClick={onAddToPlaylist}
          aria-label={`Add ${title} to playlist`}
          title="Add to playlist"
          disabled={isPending}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M4 6h13M4 11h9M4 16h7M18 12v10M13 17h10" />
          </svg>
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          className={styles.button}
          onClick={onRemove}
          aria-label={`Remove ${title} from playlist`}
          title="Remove from playlist"
          disabled={isPending}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7" />
          </svg>
        </button>
      )}
    </div>
  );
}
