import styles from "./loading.module.css";

/**
 * Shown the moment someone clicks to another hub page, while the server builds it.
 * Without this file Next waits for the whole page before switching, so a click seems to
 * do nothing for a few seconds. The header and sidebar stay in place; only the main area
 * shows this placeholder.
 */
export default function Loading() {
  return (
    <div className="wrap" role="status" aria-live="polite">
      <span className="visually-hidden">Loading</span>
      <div className="page-head" aria-hidden="true">
        <div className={`${styles.block} ${styles.title}`} />
        <div className={`${styles.block} ${styles.line}`} />
        <div className={`${styles.block} ${styles.line} ${styles.short}`} />
      </div>
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`${styles.block} ${styles.card}`} />
        ))}
      </div>
    </div>
  );
}
