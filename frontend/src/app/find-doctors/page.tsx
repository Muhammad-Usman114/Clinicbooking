import DoctorCard from "@/components/DoctorCard";
import { sampleDoctors } from "@/data/doctors";

export default function FindDoctorsPage({
  searchParams,
}: {
  searchParams: { speciality?: string; location?: string; date?: string };
}) {
  const filtered = sampleDoctors.filter((d) => {
    if (searchParams.speciality && d.speciality !== searchParams.speciality) return false;
    if (searchParams.location && !d.city.toLowerCase().includes(searchParams.location.toLowerCase())) return false;
    return true;
  });
  return (
    <div className="container page">
      <h1>Find doctors</h1>
      <p className="sample-note">Sample data: filters run over sample doctors on Day 1. Live API search arrives on Day 2.</p>
      {searchParams.speciality || searchParams.location || searchParams.date ? (
        <p>Showing results for {searchParams.speciality || "all specialities"}
          {searchParams.location ? ` in ${searchParams.location}` : ""}
          {searchParams.date ? ` on ${searchParams.date}` : ""}.</p>
      ) : null}
      <div className="grid">
        {filtered.map((doctor) => (
          <DoctorCard key={doctor.id} doctor={doctor} />
        ))}
      </div>
      {filtered.length === 0 ? <p>No doctors match those filters yet.</p> : null}
    </div>
  );
}
