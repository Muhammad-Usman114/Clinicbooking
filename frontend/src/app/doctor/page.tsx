"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import {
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

export default function DoctorDashboardPage() {
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    if (!loggedIn) {
      setLoading(false);
      return;
    }
    fetchDoctorToday()
      .then(setAppointments)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load today's appointments.")
      )
      .finally(() => setLoading(false));
  }, [loggedIn]);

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
            <div className="dash-stat"><b>{done}</b><span>Completed</span></div>
          </div>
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
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </DashboardLayout>
  );
}
