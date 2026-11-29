import SearchBar from "@/components/SearchBar";
import DoctorCard from "@/components/DoctorCard";
import { sampleDoctors } from "@/data/doctors";

export default function HomePage() {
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
        <p className="sample-note">
          Sample data: the doctors below are sample entries for design and Day 1 testing.
          Real doctor data from the Django API arrives on Day 2.
        </p>
        <h2>Popular doctors</h2>
        <div className="grid">
          {sampleDoctors.map((doctor) => (
            <DoctorCard key={doctor.id} doctor={doctor} />
          ))}
        </div>
      </div>
    </>
  );
}
