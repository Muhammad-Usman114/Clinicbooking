import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchDoctor, fetchReviews } from "@/lib/api";
import ReviewForm from "@/components/ReviewForm";

export const dynamic = "force-dynamic";

function stars(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

export default async function DoctorProfilePage({ params }: { params: { id: string } }) {
  const doctor = await fetchDoctor(params.id);
  if (!doctor) notFound();
  const reviews = await fetchReviews(doctor.id);
  return (
    <div className="container page">
      <h1>{doctor.name}</h1>
      <p className="speciality" style={{ color: "#0f766e", fontWeight: 600 }}>{doctor.speciality_name}</p>
      <p>{doctor.qualification}</p>
      <p>{doctor.experience_years} years experience · {doctor.clinic_name}, {doctor.clinic_city}</p>
      <p>Rating {doctor.rating} / 5 · Consultation fee Rs {Number(doctor.fee)}</p>
      {doctor.bio ? <p>{doctor.bio}</p> : null}
      <p><Link className="btn" href={`/booking?doctor=${doctor.id}`}>Book an appointment</Link></p>

      <h2>Patient reviews ({reviews.length})</h2>
      {reviews.length === 0 ? (
        <p>No reviews yet. Be the first to review Dr. {doctor.name}.</p>
      ) : (
        <div className="grid">
          {reviews.map((r) => (
            <div className="card" key={r.id}>
              <p>
                <span style={{ color: "#f59e0b" }}>{stars(r.rating)}</span>{" "}
                <strong>{r.rating} / 5</strong>
              </p>
              {r.comment ? <p>{r.comment}</p> : null}
              <p className="meta">
                {r.patient_name} · {r.created_at.slice(0, 10)}
              </p>
            </div>
          ))}
        </div>
      )}
      <ReviewForm doctorId={doctor.id} />
    </div>
  );
}
