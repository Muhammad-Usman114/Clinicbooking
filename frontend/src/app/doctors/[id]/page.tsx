import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchDoctor } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function DoctorProfilePage({ params }: { params: { id: string } }) {
  const doctor = await fetchDoctor(params.id);
  if (!doctor) notFound();
  return (
    <div className="container page">
      <h1>{doctor.name}</h1>
      <p className="speciality" style={{ color: "#0f766e", fontWeight: 600 }}>{doctor.speciality_name}</p>
      <p>{doctor.qualification}</p>
      <p>{doctor.experience_years} years experience · {doctor.clinic_name}, {doctor.clinic_city}</p>
      <p>Rating {doctor.rating} / 5 · Consultation fee Rs {Number(doctor.fee)}</p>
      {doctor.bio ? <p>{doctor.bio}</p> : null}
      <p><Link className="btn" href={`/booking?doctor=${doctor.id}`}>Book an appointment</Link></p>
      <h2>Reviews</h2>
      <div className="placeholder">Patient reviews will appear here once the Review API is wired up (Day 3).</div>
    </div>
  );
}
