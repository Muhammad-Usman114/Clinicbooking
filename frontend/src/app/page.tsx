import SearchBar from "@/components/SearchBar";
import DoctorCard from "@/components/DoctorCard";
import { fetchDoctors, toCardDoctor } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let doctors: Awaited<ReturnType<typeof fetchDoctors>> = [];
  let apiDown = false;
  try {
    doctors = await fetchDoctors();
  } catch {
    apiDown = true;
  }
  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Book a doctor appointment in minutes</h1>
          <p>Search doctors by speciality and city, check their available slots, and book online.</p>
          <SearchBar />
        </div>
      </section>
      <div className="container">
        {apiDown ? (
          <p className="sample-note">The clinic API is not reachable right now. Start the Django backend and refresh to see live doctor data.</p>
        ) : null}
        <h2>Popular doctors</h2>
        <div className="grid">
          {doctors.map((doctor) => (
            <DoctorCard key={doctor.id} doctor={toCardDoctor(doctor)} />
          ))}
        </div>
        {!apiDown && doctors.length === 0 ? <p>No doctors available yet.</p> : null}
      </div>
    </>
  );
}
