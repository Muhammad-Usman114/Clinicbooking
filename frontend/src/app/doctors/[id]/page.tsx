import { notFound } from "next/navigation";
import { fetchDoctor, fetchDoctors, fetchReviews, toCardDoctor } from "@/lib/api";
import ReviewForm from "@/components/ReviewForm";
import ProfileBookingBox from "@/components/ProfileBookingBox";
import DoctorCard, { stars } from "@/components/DoctorCard";
import DoctorPhoto from "@/components/DoctorPhoto";

export const dynamic = "force-dynamic";

export default async function DoctorProfilePage({ params }: { params: { id: string } }) {
  const doctor = await fetchDoctor(params.id);
  if (!doctor) notFound();
  const reviews = await fetchReviews(doctor.id);
  const allDoctors = await fetchDoctors({ speciality: doctor.speciality_name }).catch(() => []);
  const similar = allDoctors.filter((d) => d.id !== doctor.id).slice(0, 3);

  return (
    <div className="container page">
      <div className="profile-layout">
        <div>
          <div className="profile-head">
            <DoctorPhoto name={doctor.name} photoUrl={doctor.photo_url} large />
            <div>
              <h1>Dr. {doctor.name}</h1>
              <p className="speciality" style={{ color: "var(--teal)", fontWeight: 700 }}>{doctor.speciality_name}</p>
              <p style={{ color: "var(--ink-2)", marginTop: 6 }}>
                <span className="stars" aria-label={`Rated ${doctor.rating} out of 5`}>{stars(doctor.rating)}</span>{" "}
                {doctor.rating} / 5 · {doctor.experience_years} years experience
              </p>
              <p style={{ color: "var(--ink-2)" }}>
                Consultation fee <strong>Rs {Number(doctor.fee)}</strong> · Pay at clinic
              </p>
            </div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h2 style={{ fontSize: 19, marginTop: 0 }}>About</h2>
            <p style={{ color: "var(--ink-2)", marginTop: 8 }}>{doctor.bio || `${doctor.name} practises ${doctor.speciality_name}.`}</p>
            <p style={{ color: "var(--ink-2)", marginTop: 8 }}><strong>Qualification:</strong> {doctor.qualification || "—"}</p>
            <p style={{ color: "var(--ink-2)", marginTop: 4 }}>
              <strong>Clinic:</strong> {doctor.clinic_name ?? "—"}{doctor.clinic_city ? `, ${doctor.clinic_city}` : ""}
            </p>
            <p style={{ marginTop: 8 }}>
              {doctor.is_available ? <span className="badge">Available for booking</span> : <span className="badge">Not available right now</span>}{" "}
              {doctor.offers_video ? <span className="badge">Video consultation available</span> : null}
            </p>
          </div>

          <h2 style={{ marginTop: 32 }}>Patient reviews ({reviews.length})</h2>
          {reviews.length === 0 ? (
            <p style={{ color: "var(--ink-2)", marginTop: 8 }}>No reviews yet. Be the first to review Dr. {doctor.name}.</p>
          ) : (
            <div className="grid">
              {reviews.map((r) => (
                <div className="card" key={r.id}>
                  <p>
                    <span className="stars">{stars(r.rating)}</span>{" "}
                    <strong>{r.rating} / 5</strong>
                  </p>
                  {r.comment ? <p style={{ color: "var(--ink-2)", marginTop: 6 }}>{r.comment}</p> : null}
                  <p className="meta">
                    {r.patient_name} · {r.created_at.slice(0, 10)}
                  </p>
                </div>
              ))}
            </div>
          )}
          <ReviewForm doctorId={doctor.id} />
        </div>

        <ProfileBookingBox doctorId={doctor.id} doctorName={doctor.name} fee={Number(doctor.fee)} />
      </div>

      {similar.length > 0 ? (
        <>
          <h2 style={{ marginTop: 40 }}>Similar doctors</h2>
          <p style={{ color: "var(--ink-2)" }}>Other {doctor.speciality_name} doctors you may like.</p>
          <div className="grid">
            {similar.map((d) => (
              <DoctorCard key={d.id} doctor={toCardDoctor(d)} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
