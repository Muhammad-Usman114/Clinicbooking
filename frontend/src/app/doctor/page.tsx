"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import {
  approveAppointment,
  declineAppointment,
  fetchDoctorPending,
  fetchDoctorToday,
  formatTime12h,
  isLoggedIn,
  type ApiAppointment,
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    if (!loggedIn) {
      setLoading(false);
      return;
    }
    Promise.all([fetchDoctorToday(), fetchDoctorPending()])
      .then(([today, pend]) => {
        setAppointments(today);
        setPending(pend);
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load today's appointments.")
      )
      .finally(() => setLoading(false));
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
