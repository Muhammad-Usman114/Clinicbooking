import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import DoctorCard from "@/components/DoctorCard";
import {
  fetchDoctors,
  fetchNextSlot,
  fetchSpecialities,
  toCardDoctor,
  type NextSlot,
} from "@/lib/api";

export const dynamic = "force-dynamic";

const FALLBACK_SPECIALITIES = [
  "Cardiology",
  "Dermatology",
  "Pediatrics",
  "Orthopedics",
  "General Physician",
  "Neurology",
];

export default async function HomePage() {
  let doctors: Awaited<ReturnType<typeof fetchDoctors>> = [];
  let apiDown = false;
  let specialities: string[] = FALLBACK_SPECIALITIES;
  try {
    doctors = await fetchDoctors();
    const specs = await fetchSpecialities();
    if (specs.length > 0) specialities = specs.map((s) => s.name);
  } catch {
    apiDown = true;
  }

  // Next free slot for each doctor (today first). A failure hides the
  // slot line on that card instead of breaking the page.
  const nextSlots = new Map<number, NextSlot | null>();
  if (!apiDown) {
    const results = await Promise.all(
      doctors.map(async (d) => {
        try {
          return [d.id, await fetchNextSlot(d.id)] as const;
        } catch {
          return [d.id, null] as const;
        }
      })
    );
    results.forEach(([id, slot]) => nextSlots.set(id, slot));
  }
  const topDoctors = [...doctors].sort((a, b) => b.rating - a.rating);

  return (
    <>
      <section className="hero hero-navy">
        <div className="container">
          <h1>Find a doctor. <span className="hl">Book in a minute.</span></h1>
          <p>Search by speciality, city or doctor name — see real free slots.</p>
          <SearchBar />
        </div>
      </section>

      <div className="container">
        {apiDown ? (
          <p className="sample-note">The clinic API is not reachable right now. Start the Django backend and refresh to see live doctor data.</p>
        ) : null}

        <h2 className="section-title">Browse by speciality</h2>
        <p className="section-sub">Tap a speciality to see its doctors.</p>
        <div className="tile-grid">
          {specialities.map((name) => (
            <Link key={name} className="tile" href={`/find-doctors?speciality=${encodeURIComponent(name)}`}>
              <b>{name}</b>
              <span>Find doctors →</span>
            </Link>
          ))}
        </div>

        <h2 className="section-title">Top-rated doctors</h2>
        <p className="section-sub">Highest rated first, with the next free slot on each card.</p>
        <div className="grid">
          {topDoctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={toCardDoctor(doctor)}
              nextSlot={nextSlots.get(doctor.id) ?? null}
            />
          ))}
        </div>
        {!apiDown && doctors.length === 0 ? <p>No doctors available yet.</p> : null}

        <h2 className="section-title">How it works</h2>
        <div className="steps">
          <div className="step-card">
            <span className="step-num">1</span>
            <h3>Search a doctor</h3>
            <p>Pick a speciality and city, then compare doctors by rating, experience and fee.</p>
          </div>
          <div className="step-card">
            <span className="step-num">2</span>
            <h3>Pick a date and slot</h3>
            <p>Open the doctor profile, choose a day and a free time slot. Booked slots are never shown as free.</p>
          </div>
          <div className="step-card">
            <span className="step-num">3</span>
            <h3>Doctor approves, then visit</h3>
            <p>Send your request, the doctor approves it, and you see Approved on your patient dashboard. For video, join from the dashboard.</p>
          </div>
        </div>

        <div className="trust-strip" aria-label="Why patients trust ClinicBook">
          <span><b>✓</b> Verified doctors</span>
          <span><b>✓</b> Doctor approval in a tap</span>
          <span><b>✓</b> Pay at clinic</span>
          <span><b>✓</b> No double booking</span>
        </div>
      </div>
    </>
  );
}
