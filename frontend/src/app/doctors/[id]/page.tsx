import Link from "next/link";
import { notFound } from "next/navigation";
import { sampleDoctors } from "@/data/doctors";

export default function DoctorProfilePage({ params }: { params: { id: string } }) {
  const doctor = sampleDoctors.find((d) => d.id === Number(params.id));
  if (!doctor) notFound();
  return (
    <div className="container page">
      <h1>{doctor.name}</h1>
      <p className="speciality" style={{ color: "#0f766e", fontWeight: 600 }}>{doctor.speciality}</p>
      <p>{doctor.experienceYears} years experience · {doctor.clinic}, {doctor.city}</p>
      <p>Rating {doctor.rating} / 5 · Consultation fee Rs {doctor.fee}</p>
      <p className="sample-note">Sample data: this profile is a sample entry. Real profiles from the Django API arrive on Day 2.</p>
      <p><Link className="btn" href="/booking">Book an appointment</Link></p>
      <h2>Reviews</h2>
      <div className="placeholder">Patient reviews will appear here once the Review API is wired up (Day 3).</div>
    </div>
  );
}
