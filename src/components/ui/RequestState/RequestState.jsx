import styles from "./RequestState.module.css";

export default function RequestState({ isLoading, error, onRetry }) {
  if (error)
    return (
      <div className={styles.state} role="alert">
        <p>{error.message || "Unable to load data."}</p>
        {onRetry && (
          <button type="button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  if (isLoading)
    return (
      <p className={`${styles.state} ${styles.loading}`} role="status">
        Loading…
      </p>
    );
  return null;
}
