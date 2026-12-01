"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchDoctorToday,
  isLoggedIn,
  type ApiAppointment,
} from "@/lib/api";

function shortTime(t: string): string {
  return t.slice(0, 5);
}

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

  return (
    <div className="container page">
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
        appointments.length === 0 ? (
          <p>No appointments booked for today.</p>
        ) : (
          <div className="grid">
            {appointments.map((a) => (
              <div className="card" key={a.id}>
                <h3>{a.patient_name}</h3>
                <p className="meta">
                  {shortTime(a.slot_start_time)} – {shortTime(a.slot_end_time)}
                </p>
                <p className="meta">
                  Status: <span className="badge">{a.status}</span>
                  {a.reason ? ` · ${a.reason}` : ""}
                </p>
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
