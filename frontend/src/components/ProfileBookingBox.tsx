"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchSlots, formatTime12h, type ApiTimeSlot } from "@/lib/api";

function nextDays(n: number): { iso: string; dow: string; num: number; mon: string }[] {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    out.push({
      iso: d.toISOString().slice(0, 10),
      dow: d.toLocaleDateString("en-GB", { weekday: "short" }),
      num: d.getDate(),
      mon: d.toLocaleDateString("en-GB", { month: "short" }),
    });
  }
  return out;
}

/** Sticky booking box for the doctor profile (approved design): date strip
 * for the next 7 days, slot grid with available / selected / booked states,
 * and a summary. Continuing goes to the booking page with the slot picked. */
export default function ProfileBookingBox({
  doctorId,
  doctorName,
  fee,
}: {
  doctorId: number;
  doctorName: string;
  fee: number;
}) {
  const days = nextDays(7);
  const [date, setDate] = useState(days[0].iso);
  const [slots, setSlots] = useState<ApiTimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [slotId, setSlotId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    setSlotId(null);
    fetchSlots(doctorId, date)
      .then((data) => {
        setSlots(data);
        setError("");
      })
      .catch(() => setError("Could not load slots. Is the backend running?"))
      .finally(() => setLoading(false));
  }, [doctorId, date]);

  const selected = slots.find((s) => s.id === slotId) ?? null;

  return (
    <aside className="booking-box" aria-label="Book an appointment">
      <h2>Book an appointment</h2>
      <p style={{ color: "var(--ink-2)", fontSize: 14 }}>Pick a date, then a free time slot.</p>

      <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--muted)", margin: "16px 0 8px" }}>
        Date
      </p>
      <div className="date-row">
        {days.map((d) => (
          <button
            key={d.iso}
            type="button"
            className={`date-chip${d.iso === date ? " on" : ""}`}
            onClick={() => setDate(d.iso)}
            aria-pressed={d.iso === date}
          >
            <span className="dow">{d.dow}</span>
            <span className="dnum">{d.num}</span>
            <span className="mon">{d.mon}</span>
          </button>
        ))}
      </div>

      <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--muted)", margin: "16px 0 0" }}>
        Time slot
      </p>
      {loading ? <p style={{ marginTop: 8 }}>Loading slots…</p> : null}
      {error ? <p className="sample-note">{error}</p> : null}
      {!loading && !error && slots.length === 0 ? (
        <p style={{ marginTop: 8 }}>No slots on this date.</p>
      ) : null}
      <div className="slot-grid">
        {slots.map((s) => (
          <button
            key={s.id}
            type="button"
            disabled={s.is_booked}
            className={`slot ${s.is_booked ? "slot-booked" : slotId === s.id ? "slot-sel" : "slot-avail"}`}
            onClick={() => setSlotId(s.id)}
          >
            {formatTime12h(s.start_time)}
            {s.is_booked ? " · Booked" : ""}
          </button>
        ))}
      </div>

      {selected ? (
        <div className="summary-box">
          <div className="rowline"><span>Doctor</span><b>Dr. {doctorName}</b></div>
          <div className="rowline"><span>Date</span><b>{selected.date}</b></div>
          <div className="rowline"><span>Time</span><b>{formatTime12h(selected.start_time)} – {formatTime12h(selected.end_time)}</b></div>
          <div className="rowline"><span>Fee (pay at clinic)</span><b>Rs {fee}</b></div>
        </div>
      ) : null}

      <p style={{ marginTop: 14 }}>
        <Link
          className="btn btn-block"
          href={selected ? `/booking?doctor=${doctorId}&date=${selected.date}&slot=${selected.id}` : `/booking?doctor=${doctorId}`}
        >
          {selected ? "Continue to booking" : "Choose a slot to continue"}
        </Link>
      </p>
    </aside>
  );
}
