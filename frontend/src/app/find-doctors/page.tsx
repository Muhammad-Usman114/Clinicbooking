import DoctorCard from "@/components/DoctorCard";
import { fetchDoctors, toCardDoctor } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function FindDoctorsPage({
  searchParams,
}: {
  searchParams: { speciality?: string; location?: string; date?: string };
}) {
  let doctors: Awaited<ReturnType<typeof fetchDoctors>> = [];
  let apiDown = false;
  try {
    doctors = await fetchDoctors({
      speciality: searchParams.speciality || undefined,
      city: searchParams.location || undefined,
    });
  } catch {
    apiDown = true;
  }
  return (
    <div className="container page">
      <h1>Find doctors</h1>
      {apiDown ? (
        <p className="sample-note">The clinic API is not reachable right now. Start the Django backend and refresh to see live doctor data.</p>
      ) : null}
      {searchParams.speciality || searchParams.location || searchParams.date ? (
        <p>Showing results for {searchParams.speciality || "all specialities"}
          {searchParams.location ? ` in ${searchParams.location}` : ""}
          {searchParams.date ? ` on ${searchParams.date}` : ""}.</p>
      ) : null}
      <div className="grid">
        {doctors.map((doctor) => (
          <DoctorCard key={doctor.id} doctor={toCardDoctor(doctor)} />
        ))}
      </div>
      {!apiDown && doctors.length === 0 ? <p>No doctors match those filters yet.</p> : null}
    </div>
  );
}
