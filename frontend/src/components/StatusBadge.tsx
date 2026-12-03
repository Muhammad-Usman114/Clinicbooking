export default function StatusBadge({ status }: { status: string }) {
  const label = status === "no_show" ? "No show" : status.charAt(0).toUpperCase() + status.slice(1);
  const cls =
    status === "booked" ? "st-booked" :
    status === "completed" ? "st-completed" :
    status === "cancelled" ? "st-cancelled" :
    "st-no_show";
  return <span className={`status-badge ${cls}`}>{label}</span>;
}
