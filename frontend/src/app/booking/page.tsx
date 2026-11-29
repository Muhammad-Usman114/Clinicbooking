"use client";

import { useState } from "react";

const sampleSlots = ["09:00", "10:00", "11:00", "12:00", "16:00", "17:00", "18:00"];

export default function BookingPage() {
  const [slot, setSlot] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="container page">
      <h1>Book an appointment</h1>
      <p className="sample-note">Day 1 demo: pick a sample slot below. Real slot booking against the Django API arrives on Day 2.</p>
      <p>Choose a time slot:</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {sampleSlots.map((s) => (
          <button key={s} className={slot === s ? "btn" : "btn btn-outline"} onClick={() => { setSlot(s); setConfirmed(false); }}>
            {s}
          </button>
        ))}
      </div>
      {slot ? (
        <p style={{ marginTop: 16 }}>
          <button className="btn" onClick={() => setConfirmed(true)}>Confirm {slot} appointment</button>
        </p>
      ) : null}
      {confirmed ? <p style={{ color: "#0f766e", fontWeight: 600 }}>Demo booking confirmed for {slot}. No real appointment was created yet.</p> : null}
    </div>
  );
}
