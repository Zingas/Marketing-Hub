import { formatCents } from "@/lib/money";

interface Props {
  label: string;
  value: number;
  minimum: number;
  /** Follows the amount: "chosen" or "planned". */
  word: string;
}

/** One amount against its minimum, as a bar and a sentence. */
export function FundMeter({ label, value, minimum, word }: Props) {
  const short = minimum - value;
  return (
    <div className={`fund-meter${short <= 0 ? " met" : ""}`}>
      <p>
        <strong>{label}</strong>
        <span>
          <b>{formatCents(value)}</b> {word} of {formatCents(minimum)} minimum
        </span>
      </p>
      <progress max={minimum} value={Math.min(value, minimum)} aria-label={`${label}: ${formatCents(value)} of ${formatCents(minimum)}`} />
      <p className="fund-verdict">{short > 0 ? `${formatCents(short)} to go` : short === 0 ? "Right on the minimum" : `Met, with ${formatCents(-short)} over`}</p>
    </div>
  );
}
