/** Status in plain words, so the patient can tell at a glance what happened.
 * Booked means the doctor approved it. Pending means the doctor has not
 * decided yet. The label is always shown, never colour alone. */
const LABELS: Record<string, string> = {
  pending: "Pending approval",
  booked: "Approved",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
  no_show: "No show",
};

const CLASSES: Record<string, string> = {
  pending: "st-pending",
  booked: "st-booked",
  completed: "st-completed",
  cancelled: "st-cancelled",
  declined: "st-declined",
  no_show: "st-no_show",
};

export default function StatusBadge({ status }: { status: string }) {
  const label = LABELS[status] ?? status.charAt(0).toUpperCase() + status.slice(1);
  const cls = CLASSES[status] ?? "st-no_show";
  return <span className={`status-badge ${cls}`}>{label}</span>;
}

/** One plain line under the badge, in the patient's own words. */
export function statusNote(status: string): string {
  if (status === "pending") return "Doctor approval ka wait hai";
  if (status === "booked") return "Approved ho gai hai";
  if (status === "declined") return "Doctor ne decline kar di, dobara book karo";
  if (status === "cancelled") return "Cancelled hai";
  if (status === "completed") return "Visit complete ho gai";
  return "";
}
