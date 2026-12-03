import Link from "next/link";
import type { Doctor } from "@/data/doctors";
import DoctorPhoto from "@/components/DoctorPhoto";
import { formatDayLabel, formatTime12h, type NextSlot } from "@/lib/api";

export function initials(name: string): string {
  const parts = name.replace(/^Dr\.?\s*/i, "").trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase() || "DR";
}

export function stars(rating: number): string {
  const full = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

export default function DoctorCard({
  doctor,
  nextSlot,
}: {
  doctor: Doctor;
  nextSlot?: NextSlot | null;
}) {
  return (
    <article className="card doc-card">
      <div className="doc-top">
        <DoctorPhoto name={doctor.name} photoUrl={doctor.photo_url} />
        <div className="doc-main">
          <h3>Dr. {doctor.name}</h3>
          <div className="speciality">{doctor.speciality}</div>
          <p className="meta">
            <span className="stars" aria-label={`Rated ${doctor.rating} out of 5`}>{stars(doctor.rating)}</span>{" "}
            {doctor.rating} / 5 · {doctor.experienceYears} years experience
          </p>
          <p className="meta">{doctor.clinic}, {doctor.city}</p>
          {doctor.offers_video ? (
            <p className="meta"><span className="badge">Video consultation available</span></p>
          ) : null}
        </div>
        <div className="doc-fee">
          <b>Rs {doctor.fee}</b>
          per visit
        </div>
      </div>
      {nextSlot ? (
        <p className="next-slot">
          Next free slot: <b>{formatDayLabel(nextSlot.date)} {formatTime12h(nextSlot.start_time)}</b>
        </p>
      ) : (
        <p className="next-slot">
          <span className="badge">Available today</span>
        </p>
      )}
      <div className="doc-actions">
        <Link className="btn" href={`/doctors/${doctor.id}`}>View profile</Link>{" "}
        <Link className="btn btn-outline" href={`/booking?doctor=${doctor.id}`}>Book now</Link>
      </div>
    </article>
  );
}
