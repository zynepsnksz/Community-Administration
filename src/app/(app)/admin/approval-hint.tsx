// Marks controls whose action goes to the ambassador for approval.
export function ApprovalHint({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="text-xs text-amber-700">(onaya düşer)</span>;
}
