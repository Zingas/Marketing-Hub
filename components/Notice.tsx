/** The note an admin page shows after a change: what happened, or what went wrong. */
export function Notice({ notice, error }: { notice?: string; error?: string }) {
  if (error) {
    return (
      <p className="notice error" role="alert">
        {error}
      </p>
    );
  }
  if (notice) {
    return (
      <p className="notice" role="status">
        {notice}
      </p>
    );
  }
  return null;
}
