"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import StatusBadge, { statusNote } from "@/components/StatusBadge";
import {
  cancelAppointment,
  fetchAppointmentRequests,
  fetchMyAppointments,
  fetchSlots,
  formatDayLabel,
  formatTime12h,
  isLoggedIn,
  rescheduleAppointment,
  type ApiAppointment,
  type ApiAppointmentRequest,
  type ApiTimeSlot,
} from "@/lib/api";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function isUpcoming(a: ApiAppointment): boolean {
  return (a.status === "pending" || a.status === "booked") && a.slot_date >= todayIso();
}

function isActionable(a: ApiAppointment): boolean {
  return a.status === "pending" || a.status === "booked";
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
        {appt.slot_date} at {formatTime12h(appt.slot_start_time)} – {formatTime12h(appt.slot_end_time)}
      </p>
      <p className="meta">
        Status: <StatusBadge status={appt.status} />
        {appt.reason ? ` · ${appt.reason}` : ""}
      </p>
      {statusNote(appt.status) ? (
        <p className={`status-note status-note-${appt.status}`}>{statusNote(appt.status)}</p>
      ) : null}
      <p className="meta">
        {appt.consultation_type === "video" ? "Video call" : "In-person at clinic"}
      </p>
      {appt.status === "booked" && appt.consultation_type === "video" && appt.video_meeting_url ? (
        <p style={{ marginTop: 8 }}>
          <a className="btn" href={appt.video_meeting_url} target="_blank" rel="noreferrer">
            Join Video
          </a>{" "}
          <span className="meta">Opens in a new tab, no app needed.</span>
        </p>
      ) : null}
      {error ? <p className="sample-note">{error}</p> : null}
      {isActionable(appt) ? (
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
      {rescheduling && isActionable(appt) ? (
        <div style={{ marginTop: 12 }}>
          <label htmlFor={`date-${appt.id}`}>New date</label>
          <input
            id={`date-${appt.id}`}
            type="date"
            min={todayIso()}
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
          />
          {slotsLoading ? <p>Loading slots…</p> : null}
          {!slotsLoading && slots.length === 0 ? <p>No slots on this date.</p> : null}
          <div className="slot-grid">
            {slots.map((s) => (
              <button
                key={s.id}
                disabled={s.is_booked}
                className={`slot ${s.is_booked ? "slot-booked" : newSlotId === s.id ? "slot-sel" : "slot-avail"}`}
                onClick={() => setNewSlotId(s.id)}
              >
                {formatTime12h(s.start_time)}{s.is_booked ? " · Booked" : ""}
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

function requestNote(status: ApiAppointmentRequest["status"]): string {
  if (status === "pending") return "Doctor approval ka wait hai.";
  if (status === "approved") return "Approved ho gai hai.";
  return "Doctor ne decline kar di, dobara book karo.";
}

function RequestCard({ req }: { req: ApiAppointmentRequest }) {
  return (
    <div className="card">
      <h3>Dr. {req.doctor_name}</h3>
      <p className="meta">
        {formatDayLabel(req.requested_date)}, {req.requested_date} at {formatTime12h(req.requested_time)}
      </p>
      <p className="meta">
        Status: <StatusBadge status={req.status === "approved" ? "booked" : req.status} />
        {req.reason ? ` · ${req.reason}` : ""}
      </p>
      <p className={`status-note status-note-${req.status === "approved" ? "booked" : req.status}`}>
        {requestNote(req.status)}
      </p>
      <p className="meta">
        {req.consultation_type === "video" ? "Video call" : "In-person at clinic"}
      </p>
      {req.status === "approved" && req.consultation_type === "video" && req.video_meeting_url ? (
        <p style={{ marginTop: 8 }}>
          <a className="btn" href={req.video_meeting_url} target="_blank" rel="noreferrer">
            Join Video
          </a>{" "}
          <span className="meta">Opens in a new tab, no app needed.</span>
        </p>
      ) : null}
    </div>
  );
}

const NAV = [
  { href: "/patient", label: "My Appointments" },
  { href: "/booking", label: "Book again" },
  { href: "/find-doctors", label: "Find Doctors" },
  { href: "/", label: "Home" },
];

export default function PatientDashboardPage() {
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [requests, setRequests] = useState<ApiAppointmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    if (!loggedIn) {
      setLoading(false);
      return;
    }
    Promise.all([fetchMyAppointments(), fetchAppointmentRequests()])
      .then(([appts, reqs]) => {
        setAppointments(appts);
        setRequests(reqs);
      })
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
    <DashboardLayout title="Patient" nav={NAV} active="/patient">
      <h1>Patient dashboard</h1>
      <p>Your appointments, upcoming first. A new booking waits for the doctor — you will see Approved here once the doctor approves it.</p>
      {!loggedIn ? (
        <p className="sample-note">
          Please <Link href="/login">login</Link> to see your appointments.
        </p>
      ) : null}
      {error ? <p className="sample-note">{error}</p> : null}
      {loading ? <p>Loading your appointments…</p> : null}

      {!loading && loggedIn ? (
        <>
          <div className="dash-stats">
            <div className="dash-stat"><b>{upcoming.length}</b><span>Upcoming</span></div>
            <div className="dash-stat"><b>{appointments.length}</b><span>Total visits</span></div>
            <div className="dash-stat"><b>{past.length}</b><span>Past / cancelled</span></div>
          </div>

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

          <h2>My requests</h2>
          <p>
            Times you asked for when no slot was free. The doctor approves
            or declines each one — you will see Approved here when it is
            confirmed.
          </p>
          {requests.length === 0 ? (
            <p>No requests yet.</p>
          ) : (
            <div className="grid">
              {requests.map((r) => (
                <RequestCard key={r.id} req={r} />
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
    </DashboardLayout>
  );
}
