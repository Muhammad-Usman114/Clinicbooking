"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  cancelAppointment,
  fetchMyAppointments,
  fetchSlots,
  isLoggedIn,
  rescheduleAppointment,
  type ApiAppointment,
  type ApiTimeSlot,
} from "@/lib/api";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function shortTime(t: string): string {
  return t.slice(0, 5);
}

function isUpcoming(a: ApiAppointment): boolean {
  return a.status === "booked" && a.slot_date >= todayIso();
}

function AppointmentCard({
  appt,
  onChanged,
}: {
  appt: ApiAppointment;
  onChanged: (next: ApiAppointment) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [newDate, setNewDate] = useState(todayIso());
  const [slots, setSlots] = useState<ApiTimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [newSlotId, setNewSlotId] = useState<number | null>(null);

  useEffect(() => {
    if (!rescheduling) return;
    setSlotsLoading(true);
    setNewSlotId(null);
    fetchSlots(appt.doctor, newDate)
      .then(setSlots)
      .catch(() => setError("Could not load time slots."))
      .finally(() => setSlotsLoading(false));
  }, [rescheduling, newDate, appt.doctor]);

  async function onCancel() {
    setBusy(true);
    setError("");
    try {
      onChanged(await cancelAppointment(appt.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed.");
    } finally {
      setBusy(false);
    }
  }

  async function onReschedule() {
    if (!newSlotId) return;
    setBusy(true);
    setError("");
    try {
      onChanged(await rescheduleAppointment(appt.id, newSlotId));
      setRescheduling(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reschedule failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h3>Dr. {appt.doctor_name}</h3>
      <p className="meta">
        {appt.slot_date} at {shortTime(appt.slot_start_time)} – {shortTime(appt.slot_end_time)}
      </p>
      <p className="meta">
        Status: <span className="badge">{appt.status}</span>
        {appt.reason ? ` · ${appt.reason}` : ""}
      </p>
      {error ? <p className="sample-note">{error}</p> : null}
      {appt.status === "booked" ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <button className="btn btn-outline" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            className="btn btn-outline"
            onClick={() => setRescheduling((v) => !v)}
            disabled={busy}
          >
            {rescheduling ? "Close reschedule" : "Reschedule"}
          </button>
        </div>
      ) : null}
      {rescheduling && appt.status === "booked" ? (
        <div style={{ marginTop: 12 }}>
          <label htmlFor={`date-${appt.id}`}>New date</label>
          <input
            id={`date-${appt.id}`}
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
          />
          {slotsLoading ? <p>Loading slots…</p> : null}
          {!slotsLoading && slots.length === 0 ? <p>No slots on this date.</p> : null}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {slots.map((s) => (
              <button
                key={s.id}
                disabled={s.is_booked}
                className={s.is_booked ? "slot-booked" : newSlotId === s.id ? "btn" : "btn btn-outline"}
                onClick={() => setNewSlotId(s.id)}
              >
                {shortTime(s.start_time)}{s.is_booked ? " · Booked" : ""}
              </button>
            ))}
          </div>
          {newSlotId ? (
            <p style={{ marginTop: 12 }}>
              <button className="btn" onClick={onReschedule} disabled={busy}>
                {busy ? "Moving…" : "Move appointment here"}
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function PatientDashboardPage() {
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    if (!loggedIn) {
      setLoading(false);
      return;
    }
    fetchMyAppointments()
      .then(setAppointments)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load appointments.")
      )
      .finally(() => setLoading(false));
  }, [loggedIn]);

  function handleChanged(next: ApiAppointment) {
    setAppointments((prev) => prev.map((a) => (a.id === next.id ? next : a)));
  }

  const upcoming = appointments.filter(isUpcoming);
  const past = appointments.filter((a) => !isUpcoming(a));

  return (
    <div className="container page">
      <h1>Patient dashboard</h1>
      {!loggedIn ? (
        <p className="sample-note">
          Please <Link href="/login">login</Link> to see your appointments.
        </p>
      ) : null}
      {error ? <p className="sample-note">{error}</p> : null}
      {loading ? <p>Loading your appointments…</p> : null}

      {!loading && loggedIn ? (
        <>
          <h2>Upcoming appointments</h2>
          {upcoming.length === 0 ? (
            <p>
              No upcoming appointments.{" "}
              <Link href="/booking">Book one</Link>.
            </p>
          ) : (
            <div className="grid">
              {upcoming.map((a) => (
                <AppointmentCard key={a.id} appt={a} onChanged={handleChanged} />
              ))}
            </div>
          )}

          <h2>Past appointments</h2>
          {past.length === 0 ? (
            <p>No past or cancelled appointments yet.</p>
          ) : (
            <div className="grid">
              {past.map((a) => (
                <AppointmentCard key={a.id} appt={a} onChanged={handleChanged} />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
