import { LOCAL_PARTS, PAID_PARTS, SPEND_PARTS, type MonthPlan } from "@/lib/fund";
import { formatCents } from "@/lib/money";

/** One month's spending in a table row, a cell for each part. Months entered before the split show each side as one amount. */
export function SplitCells({ month }: { month: MonthPlan }) {
  if (!month.entered) return SPEND_PARTS.map((p) => <td key={p} className="num">–</td>);
  const side = (parts: typeof PAID_PARTS | typeof LOCAL_PARTS, total: number) =>
    total > 0 && parts.every((p) => month.parts[p] === null) ? (
      <td key={parts[0]} colSpan={parts.length} className="unsplit">
        {formatCents(total)} <span className="muted small">not split</span>
      </td>
    ) : (
      parts.map((p) => {
        const cents = month.parts[p];
        return (
          <td key={p} className="num">
            {cents === null ? "–" : formatCents(cents)}
          </td>
        );
      })
    );
  return (
    <>
      {side(PAID_PARTS, month.paidActual)}
      {side(LOCAL_PARTS, month.localActual)}
    </>
  );
}
