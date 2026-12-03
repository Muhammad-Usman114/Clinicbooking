"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  createAppointment,
  createAppointmentRequest,
  fetchDoctors,
  fetchSlots,
  formatTime12h,
  isLoggedIn,
  type ApiDoctor,
  type ApiTimeSlot,
} from "@/lib/api";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Booking flow (approved design): 3 short steps, one column, one teal
 * button per step. Step 1 pick a slot, step 2 details, step 3 confirm. */
function BookingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [doctorId, setDoctorId] = useState(searchParams.get("doctor") ?? "");
  const [date, setDate] = useState(searchParams.get("date") ?? todayIso());
  const [initialSlot] = useState(searchParams.get("slot") ?? "");
  const [slots, setSlots] = useState<ApiTimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [slotId, setSlotId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [consultationType, setConsultationType] = useState<"in_person" | "video">("in_person");
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const [loggedIn] = useState(() => isLoggedIn());
  // Day 7: request a time when no slot is free.
  const [showRequest, setShowRequest] = useState(false);
  const [requestTime, setRequestTime] = useState("10:00");
  const [requestReason, setRequestReason] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState("");

  const freeSlots = slots.filter((s) => !s.is_booked);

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
        if (initialSlot) {
          const pre = data.find((s) => String(s.id) === initialSlot && !s.is_booked);
          if (pre) setSlotId(pre.id);
        }
      })
      .catch(() => setError("Could not load time slots. Is the Django backend running?"))
      .finally(() => setLoading(false));
  }, [doctorId, date, initialSlot]);

  const selectedDoctor = doctors.find((d) => String(d.id) === doctorId);
  const selectedSlot = slots.find((s) => s.id === slotId);
  const step = booked ? 3 : selectedSlot ? 2 : 1;

  async function confirmBooking() {
    if (!selectedSlot) return;
    if (!loggedIn) {
      router.push("/login");
      return;
    }
    setBooking(true);
    setError("");
    try {
      await createAppointment(selectedSlot.id, reason.trim(), consultationType);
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

  async function sendRequest() {
    if (!doctorId || !loggedIn) {
      router.push("/login");
      return;
    }
    setRequestBusy(true);
    setRequestError("");
    try {
      await createAppointmentRequest({
        doctor: Number(doctorId),
        requested_date: date,
        requested_time: requestTime,
        consultation_type: consultationType,
        reason: requestReason.trim(),
      });
      setRequestSent(true);
      setShowRequest(false);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : "Request failed. Try again.");
    } finally {
      setRequestBusy(false);
    }
  }

  return (
    <div className="container page" style={{ maxWidth: 760 }}>
      <h1>Book an appointment</h1>
      <p>Pick a doctor and a date to see real time slots from the clinic API. Booked slots are shown as unavailable.</p>

      <div className="chips" aria-label="Booking steps" style={{ marginTop: 16 }}>
        <span className={`chip${step >= 1 ? " on" : ""}`}>1 · Slot{step > 1 ? " ✓" : ""}</span>
        <span className={`chip${step >= 2 ? " on" : ""}`}>2 · Details{step > 2 ? " ✓" : ""}</span>
        <span className={`chip${step >= 3 ? " on" : ""}`}>3 · Confirm</span>
      </div>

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
        style={{ width: "100%", maxWidth: 420 }}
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
          <div className="slot-grid">
            {slots.map((s) => (
              <button
                key={s.id}
                disabled={s.is_booked}
                className={`slot ${s.is_booked ? "slot-booked" : slotId === s.id ? "slot-sel" : "slot-avail"}`}
                onClick={() => { setSlotId(s.id); setBooked(false); }}
              >
                {formatTime12h(s.start_time)}{s.is_booked ? " · Booked" : ""}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {doctorId && date && !loading && freeSlots.length === 0 ? (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>No slots left?</h3>
          <p className="meta">
            All times for {selectedDoctor?.name ?? "this doctor"} on {date} are
            taken. Ask for a time instead — if the doctor is free, they will
            approve it and you will see Approved on your dashboard.
          </p>
          {requestSent ? (
            <p style={{ color: "var(--green)", fontWeight: 700 }}>
              Request sent, doctor approval ka wait hai.{" "}
              <Link href="/patient">See it on your patient dashboard</Link>.
            </p>
          ) : (
            <>
              {!showRequest ? (
                <p style={{ marginTop: 12 }}>
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      if (!loggedIn) {
                        router.push("/login");
                        return;
                      }
                      setShowRequest(true);
                    }}
                  >
                    Request an appointment
                  </button>
                </p>
              ) : (
                <>
                  {requestError ? <p className="sample-note">{requestError}</p> : null}
                  <label htmlFor="request-time">Preferred time</label>
                  <input
                    id="request-time"
                    type="time"
                    value={requestTime}
                    onChange={(e) => setRequestTime(e.target.value)}
                  />
                  <label>How do you want to consult?</label>
                  <div className="consult-choice" role="radiogroup" aria-label="Consultation type">
                    <label className="filter-option">
                      <input
                        type="radio"
                        name="request-consultation"
                        checked={consultationType === "in_person"}
                        onChange={() => setConsultationType("in_person")}
                      />
                      In-person at clinic
                    </label>
                    <label className="filter-option">
                      <input
                        type="radio"
                        name="request-consultation"
                        checked={consultationType === "video"}
                        onChange={() => setConsultationType("video")}
                      />
                      Video call
                    </label>
                  </div>
                  <label htmlFor="request-reason">Reason for visit (optional)</label>
                  <input
                    id="request-reason"
                    type="text"
                    placeholder="e.g. Fever for 3 days"
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                  />
                  <p style={{ marginTop: 16 }}>
                    <button className="btn" onClick={sendRequest} disabled={requestBusy}>
                      {requestBusy ? "Sending…" : "Send request"}
                    </button>{" "}
                    <button className="btn btn-outline" onClick={() => setShowRequest(false)}>
                      Cancel
                    </button>
                  </p>
                </>
              )}
            </>
          )}
        </div>
      ) : null}

      {selectedSlot ? (
        <>
          <div className="summary-box">
            <div className="rowline"><span>Doctor</span><b>{selectedDoctor?.name}</b></div>
            <div className="rowline"><span>Date</span><b>{selectedSlot.date}</b></div>
            <div className="rowline"><span>Time</span><b>{formatTime12h(selectedSlot.start_time)} – {formatTime12h(selectedSlot.end_time)}</b></div>
            <div className="rowline"><span>Fee (pay at clinic)</span><b>Rs {selectedDoctor ? Number(selectedDoctor.fee) : ""}</b></div>
          </div>
          <label>How do you want to consult?</label>
          <div className="consult-choice" role="radiogroup" aria-label="Consultation type">
            <label className="filter-option">
              <input
                type="radio"
                name="consultation"
                checked={consultationType === "in_person"}
                onChange={() => setConsultationType("in_person")}
              />
              In-person at clinic
            </label>
            {selectedDoctor?.offers_video === false ? (
              <p className="meta">This doctor does not offer video consultation.</p>
            ) : (
              <label className="filter-option">
                <input
                  type="radio"
                  name="consultation"
                  checked={consultationType === "video"}
                  onChange={() => setConsultationType("video")}
                />
                Video call
              </label>
            )}
          </div>
          <p className="meta">
            {consultationType === "video"
              ? "Video call opens in a new tab when the doctor approves. No app needed."
              : "Visit the clinic at your slot time. Pay the fee at the clinic."}
          </p>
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
              {booking ? "Booking…" : `Confirm ${formatTime12h(selectedSlot.start_time)} appointment`}
            </button>
          </p>
        </>
      ) : null}
      {booked && selectedSlot ? (
        <p style={{ color: "var(--green)", fontWeight: 700 }}>
          Request sent to {selectedDoctor?.name} for {formatTime12h(selectedSlot.start_time)} on {selectedSlot.date}.
          Doctor approval ka wait hai — once approved you will see Approved on your patient dashboard.{" "}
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
