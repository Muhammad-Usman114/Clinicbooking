"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import {
  approveAppointment,
  approveAppointmentRequest,
  declineAppointment,
  declineAppointmentRequest,
  fetchAppointmentRequests,
  fetchDoctorPending,
  fetchDoctorToday,
  fetchMe,
  fetchSlots,
  formatDayLabel,
  formatTime12h,
  isLoggedIn,
  type ApiAppointment,
  type ApiAppointmentRequest,
  type ApiTimeSlot,
} from "@/lib/api";

const NAV = [
  { href: "/doctor", label: "Today's queue" },
  { href: "/find-doctors", label: "Find Doctors" },
  { href: "/", label: "Home" },
];

function VideoButton({ appt }: { appt: ApiAppointment }) {
  if (appt.status !== "booked" || appt.consultation_type !== "video" || !appt.video_meeting_url) {
    return null;
  }
  return (
    <p style={{ marginTop: 8 }}>
      <a className="btn" href={appt.video_meeting_url} target="_blank" rel="noreferrer">
        Join Video
      </a>{" "}
      <span className="meta">Opens in a new tab, no app needed.</span>
    </p>
  );
}

export default function DoctorDashboardPage() {
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [pending, setPending] = useState<ApiAppointment[]>([]);
  const [requests, setRequests] = useState<ApiAppointmentRequest[]>([]);
  const [mySlots, setMySlots] = useState<ApiTimeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [requestBusyId, setRequestBusyId] = useState<number | null>(null);
  const [loggedIn] = useState(() => isLoggedIn());

  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  useEffect(() => {
    if (!loggedIn) {
      setLoading(false);
      return;
    }
    Promise.all([fetchDoctorToday(), fetchDoctorPending(), fetchAppointmentRequests()])
      .then(([today, pend, reqs]) => {
        setAppointments(today);
        setPending(pend);
        setRequests(reqs.filter((r) => r.status === "pending"));
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load today's appointments.")
      )
      .finally(() => setLoading(false));
    // Day 7: my own slots for today and tomorrow, so the doctor can see
    // which times are free and which are taken.
    fetchMe()
      .then((me) => {
        if (!me.doctor_id) return;
        return Promise.all([
          fetchSlots(me.doctor_id, todayIso),
          fetchSlots(me.doctor_id, tomorrowIso),
        ]);
      })
      .then((lists) => {
        if (lists) setMySlots([...(lists[0] ?? []), ...(lists[1] ?? [])]);
      })
      .catch(() => {
        // Slots are a nice-to-have here; the queue above still works.
      });
  }, [loggedIn]);

  async function onApprove(id: number) {
    setBusyId(id);
    setError("");
    try {
      const next = await approveAppointment(id);
      setPending((prev) => prev.filter((a) => a.id !== id));
      if (next.slot_date === new Date().toISOString().slice(0, 10)) {
        setAppointments((prev) => [...prev, next].sort((a, b) =>
          a.slot_start_time.localeCompare(b.slot_start_time)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function onDecline(id: number) {
    setBusyId(id);
    setError("");
    try {
      await declineAppointment(id);
      setPending((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decline failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function onApproveRequest(id: number) {
    setRequestBusyId(id);
    setError("");
    try {
      await approveAppointmentRequest(id);
      setRequests((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed.");
    } finally {
      setRequestBusyId(null);
    }
  }

  async function onDeclineRequest(id: number) {
    setRequestBusyId(id);
    setError("");
    try {
      await declineAppointmentRequest(id);
      setRequests((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decline failed.");
    } finally {
      setRequestBusyId(null);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const waiting = appointments.filter((a) => a.status === "booked").length;
  const done = appointments.filter((a) => a.status === "completed").length;

  return (
    <DashboardLayout title="Doctor" nav={NAV} active="/doctor">
      <h1>Doctor dashboard</h1>
      <p>Your appointments for today, {today}.</p>
      {!loggedIn ? (
        <p className="sample-note">
          Please <Link href="/login">login</Link> with a doctor account to see
          today&apos;s appointments.
        </p>
      ) : null}
      {error ? <p className="sample-note">{error}</p> : null}
      {loading ? <p>Loading today&apos;s appointments…</p> : null}

      {!loading && loggedIn && !error ? (
        <>
          <div className="dash-stats">
            <div className="dash-stat"><b>{appointments.length}</b><span>Today</span></div>
            <div className="dash-stat"><b>{waiting}</b><span>Waiting</span></div>
            <div className="dash-stat"><b>{pending.length}</b><span>Pending requests</span></div>
            <div className="dash-stat"><b>{done}</b><span>Completed</span></div>
          </div>

          <h2>Pending requests</h2>
          <p>New bookings wait for you here. Approve to confirm, or decline to free the slot.</p>
          {pending.length === 0 ? (
            <p>No pending requests.</p>
          ) : (
            <div className="grid">
              {pending.map((a) => (
                <div className="card" key={a.id}>
                  <h3>{a.patient_name}</h3>
                  <p className="meta">
                    {a.slot_date} at {formatTime12h(a.slot_start_time)} – {formatTime12h(a.slot_end_time)}
                  </p>
                  <p className="meta">
                    {a.consultation_type === "video" ? "Video call" : "In-person at clinic"}
                    {a.reason ? ` · ${a.reason}` : ""}
                  </p>
                  <p className="meta">
                    Status: <StatusBadge status={a.status} />
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button
                      className="btn"
                      onClick={() => onApprove(a.id)}
                      disabled={busyId === a.id}
                    >
                      {busyId === a.id ? "Working…" : "Approve"}
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => onDecline(a.id)}
                      disabled={busyId === a.id}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2>Appointment requests</h2>
          <p>
            Patients who found no free slot and asked for a time instead.
            Approve to create that slot and confirm the visit, or decline
            and nothing is booked.
          </p>
          {requests.length === 0 ? (
            <p>No appointment requests.</p>
          ) : (
            <div className="grid">
              {requests.map((r) => (
                <div className="card" key={r.id}>
                  <h3>{r.patient_name}</h3>
                  <p className="meta">
                    {formatDayLabel(r.requested_date)}, {r.requested_date} at {formatTime12h(r.requested_time)}
                  </p>
                  <p className="meta">
                    {r.consultation_type === "video" ? "Video call" : "In-person at clinic"}
                    {r.reason ? ` · ${r.reason}` : ""}
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button
                      className="btn"
                      onClick={() => onApproveRequest(r.id)}
                      disabled={requestBusyId === r.id}
                    >
                      {requestBusyId === r.id ? "Working…" : "Approve"}
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => onDeclineRequest(r.id)}
                      disabled={requestBusyId === r.id}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2>My slots</h2>
          <p>Your times for today and tomorrow — free or taken, at a glance. The admin sets your weekly hours.</p>
          {mySlots.length === 0 ? (
            <p>No slots for today or tomorrow yet.</p>
          ) : (
            <div className="slot-grid">
              {mySlots.map((s) => (
                <span
                  key={s.id}
                  className={`slot ${s.is_booked ? "slot-booked" : "slot-avail"}`}
                >
                  {formatDayLabel(s.date)} {formatTime12h(s.start_time)}
                  {s.is_booked ? " · Taken" : " · Free"}
                </span>
              ))}
            </div>
          )}

          <h2>Today&apos;s queue</h2>
          {appointments.length === 0 ? (
            <p>No appointments booked for today.</p>
          ) : (
            <div className="grid">
              {appointments.map((a) => (
                <div className="card" key={a.id}>
                  <h3>{a.patient_name}</h3>
                  <p className="meta">
                    {formatTime12h(a.slot_start_time)} – {formatTime12h(a.slot_end_time)}
                  </p>
                  <p className="meta">
                    Status: <StatusBadge status={a.status} />
                    {a.reason ? ` · ${a.reason}` : ""}
                  </p>
                  <p className="meta">
                    {a.consultation_type === "video" ? "Video call" : "In-person at clinic"}
                  </p>
                  <VideoButton appt={a} />
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </DashboardLayout>
  );
}
