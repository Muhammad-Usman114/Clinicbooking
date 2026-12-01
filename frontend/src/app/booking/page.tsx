"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  createAppointment,
  fetchDoctors,
  fetchSlots,
  isLoggedIn,
  type ApiDoctor,
  type ApiTimeSlot,
} from "@/lib/api";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function shortTime(t: string): string {
  return t.slice(0, 5);
}

function BookingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [doctorId, setDoctorId] = useState(searchParams.get("doctor") ?? "");
  const [date, setDate] = useState(todayIso());
  const [slots, setSlots] = useState<ApiTimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [slotId, setSlotId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    fetchDoctors()
      .then(setDoctors)
      .catch(() => setError("Could not load doctors. Is the Django backend running?"));
  }, []);

  useEffect(() => {
    if (!doctorId || !date) {
      setSlots([]);
      return;
    }
    setLoading(true);
    setSlotId(null);
    setBooked(false);
    fetchSlots(Number(doctorId), date)
      .then((data) => {
        setSlots(data);
        setError("");
      })
      .catch(() => setError("Could not load time slots. Is the Django backend running?"))
      .finally(() => setLoading(false));
  }, [doctorId, date]);

  const selectedDoctor = doctors.find((d) => String(d.id) === doctorId);
  const selectedSlot = slots.find((s) => s.id === slotId);

  async function confirmBooking() {
    if (!selectedSlot) return;
    if (!loggedIn) {
      router.push("/login");
      return;
    }
    setBooking(true);
    setError("");
    try {
      await createAppointment(selectedSlot.id, reason.trim());
      setBooked(true);
      setSlots((prev) =>
        prev.map((s) => (s.id === selectedSlot.id ? { ...s, is_booked: true } : s))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed. Try another slot.");
    } finally {
      setBooking(false);
    }
  }

  return (
    <div className="container page">
      <h1>Book an appointment</h1>
      <p>Pick a doctor and a date to see real time slots from the clinic API. Booked slots are shown as unavailable.</p>
      {!loggedIn ? (
        <p className="sample-note">
          Please <Link href="/login">login</Link> or{" "}
          <Link href="/register">create an account</Link> to book an appointment.
        </p>
      ) : null}
      {error ? <p className="sample-note">{error}</p> : null}

      <label htmlFor="doctor">Doctor</label>
      <select
        id="doctor"
        value={doctorId}
        onChange={(e) => setDoctorId(e.target.value)}
        style={{ width: "100%", maxWidth: 420, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 15 }}
      >
        <option value="">Choose a doctor</option>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name} — {d.speciality_name} (Rs {Number(d.fee)})
          </option>
        ))}
      </select>

      <label htmlFor="date">Date</label>
      <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />

      {doctorId && date ? (
        <>
          <p style={{ marginTop: 20 }}>Choose a time slot{selectedDoctor ? ` with ${selectedDoctor.name}` : ""} on {date}:</p>
          {loading ? <p>Loading slots…</p> : null}
          {!loading && slots.length === 0 ? <p>No slots for this doctor on this date yet.</p> : null}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {slots.map((s) => (
              <button
                key={s.id}
                disabled={s.is_booked}
                className={s.is_booked ? "slot-booked" : slotId === s.id ? "btn" : "btn btn-outline"}
                onClick={() => { setSlotId(s.id); setBooked(false); }}
              >
                {shortTime(s.start_time)}{s.is_booked ? " · Booked" : ""}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {selectedSlot ? (
        <>
          <label htmlFor="reason">Reason for visit (optional)</label>
          <input
            id="reason"
            type="text"
            placeholder="e.g. Fever for 3 days"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <p style={{ marginTop: 16 }}>
            <button className="btn" onClick={confirmBooking} disabled={booking || !loggedIn}>
              {booking ? "Booking…" : `Confirm ${shortTime(selectedSlot.start_time)} appointment`}
            </button>
          </p>
        </>
      ) : null}
      {booked && selectedSlot ? (
        <p style={{ color: "#0f766e", fontWeight: 600 }}>
          Appointment booked with {selectedDoctor?.name} for {shortTime(selectedSlot.start_time)} on {selectedSlot.date}.{" "}
          <Link href="/patient">View it on your patient dashboard</Link>.
        </p>
      ) : null}
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense fallback={<div className="container page"><h1>Book an appointment</h1><p>Loading…</p></div>}>
      <BookingForm />
    </Suspense>
  );
}
