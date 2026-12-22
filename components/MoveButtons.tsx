/** Up and down buttons for a list whose order matters. Each one trades places with a neighbor. */
export function MoveButtons({
  action,
  refId,
  name,
  previous,
  next,
  hidden,
}: {
  action: (form: FormData) => Promise<void>;
  refId: string;
  name: string;
  previous?: string;
  next?: string;
  /** Extra fields the action needs. */
  hidden?: Record<string, string>;
}) {
  return (
    <form action={action} className="move-buttons">
      <input type="hidden" name="ref" value={refId} />
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" name="with" value={previous ?? ""} disabled={!previous} aria-label={`Move ${name} up`} title="Move up">
        ↑
      </button>
      <button type="submit" name="with" value={next ?? ""} disabled={!next} aria-label={`Move ${name} down`} title="Move down">
        ↓
      </button>
    </form>
  );
}
