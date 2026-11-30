import Link from "next/link";
import type { Doctor } from "@/data/doctors";

export default function DoctorCard({ doctor }: { doctor: Doctor }) {
  return (
    <article className="card">
      <h3>{doctor.name}</h3>
      <div className="speciality">{doctor.speciality}</div>
      <p className="meta">{doctor.experienceYears} years experience · {doctor.clinic}, {doctor.city}</p>
      <p className="meta">Rating {doctor.rating} / 5 · Fee Rs {doctor.fee}</p>
      <p>
        <span className="badge">Available today</span>
      </p>
      <p>
        <Link className="btn" href={`/doctors/${doctor.id}`}>View profile</Link>{" "}
        <Link className="btn btn-outline" href={`/booking?doctor=${doctor.id}`}>Book now</Link>
      </p>
    </article>
  );
}
