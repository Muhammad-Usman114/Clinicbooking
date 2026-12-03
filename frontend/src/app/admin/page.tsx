"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import {
  createClinic,
  createSpeciality,
  deleteClinic,
  deleteSpeciality,
  fetchAdminAppointments,
  fetchAdminStats,
  fetchClinics,
  fetchDoctorsForAdmin,
  fetchMe,
  fetchSpecialities,
  fetchUsers,
  isLoggedIn,
  setAppointmentStatus,
  setUserActive,
  updateDoctor,
  type ApiAdminStats,
  type ApiAdminUser,
  type ApiAppointment,
  type ApiClinic,
  type ApiDoctor,
  type ApiSpeciality,
} from "@/lib/api";

const APPOINTMENT_STATUSES: ApiAppointment["status"][] = [
  "booked",
  "completed",
  "cancelled",
  "no_show",
];

/** Admin dashboard (Day 4): staff manage doctors, clinics, specialities,
 * appointments and users. Staff-only — the API enforces it too. */
export default function AdminDashboardPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [stats, setStats] = useState<ApiAdminStats | null>(null);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [clinics, setClinics] = useState<ApiClinic[]>([]);
  const [specialities, setSpecialities] = useState<ApiSpeciality[]>([]);
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [users, setUsers] = useState<ApiAdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedIn] = useState(() => isLoggedIn());

  useEffect(() => {
    if (!loggedIn) {
      setAllowed(false);
      setLoading(false);
      return;
    }
    fetchMe()
      .then((me) => {
        if (!me.is_staff) {
          setAllowed(false);
          setLoading(false);
          return;
        }
        setAllowed(true);
        return Promise.all([
          fetchAdminStats(),
          fetchDoctorsForAdmin(),
          fetchClinics(),
          fetchSpecialities(),
          fetchAdminAppointments(),
          fetchUsers(),
        ]).then(([s, d, c, sp, a, u]) => {
          setStats(s);
          setDoctors(d);
          setClinics(c);
          setSpecialities(sp);
          setAppointments(a);
          setUsers(u);
        });
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load the admin dashboard.");
        setAllowed(false);
      })
      .finally(() => setLoading(false));
  }, [loggedIn]);

  if (loading) {
    return (
      <div className="container page">
        <h1>Admin dashboard</h1>
        <p>Loading…</p>
      </div>
    );
  }

  if (!loggedIn || allowed === false) {
    return (
      <div className="container page">
        <h1>Admin dashboard</h1>
        <p className="sample-note">
          This dashboard is for staff only. Please{" "}
          <Link href="/login">login</Link> with a staff account.
        </p>
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Admin"
      active="/admin"
      nav={[
        { href: "/admin", label: "Overview" },
        { href: "/admin#doctors", label: "Doctors" },
        { href: "/admin#clinics", label: "Clinics" },
        { href: "/admin#specialities", label: "Specialities" },
        { href: "/admin#appointments", label: "Appointments" },
        { href: "/admin#users", label: "Users" },
      ]}
    >
      <h1>Admin dashboard</h1>
      <p>Clinic numbers first, then the tables that run the clinic.</p>
      {error ? <p className="sample-note">{error}</p> : null}

      {stats ? (
        <div className="stats">
          <div className="stat"><strong>{stats.doctors}</strong><span>Doctors</span></div>
          <div className="stat"><strong>{stats.patients}</strong><span>Patients</span></div>
          <div className="stat"><strong>{stats.appointments}</strong><span>Appointments</span></div>
          <div className="stat"><strong>{stats.booked_appointments}</strong><span>Booked now</span></div>
          <div className="stat"><strong>{stats.reviews}</strong><span>Reviews</span></div>
          <div className="stat"><strong>{stats.clinics}</strong><span>Clinics</span></div>
          <div className="stat"><strong>{stats.specialities}</strong><span>Specialities</span></div>
          <div className="stat"><strong>{stats.users}</strong><span>Users</span></div>
        </div>
      ) : null}

      <div id="doctors"><DoctorsSection doctors={doctors} onChanged={setDoctors} /></div>
      <div id="clinics">
        <ClinicsSection
          clinics={clinics}
          onChanged={setClinics}
          onError={setError}
        />
      </div>
      <div id="specialities">
        <SpecialitiesSection
          specialities={specialities}
          onChanged={setSpecialities}
          onError={setError}
        />
      </div>
      <div id="appointments"><AppointmentsSection appointments={appointments} onChanged={setAppointments} /></div>
      <div id="users"><UsersSection users={users} onChanged={setUsers} onError={setError} /></div>
    </DashboardLayout>
  );
}

function DoctorsSection({
  doctors,
  onChanged,
}: {
  doctors: ApiDoctor[];
  onChanged: (next: ApiDoctor[]) => void;
}) {
  const [error, setError] = useState("");

  async function save(id: number, fee: string, isAvailable: boolean) {
    setError("");
    try {
      const updated = await updateDoctor(id, { fee, is_available: isAvailable });
      onChanged(doctors.map((d) => (d.id === id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update doctor.");
    }
  }

  return (
    <section>
      <h2>Doctors ({doctors.length})</h2>
      {error ? <p className="sample-note">{error}</p> : null}
      <table className="table">
        <thead>
          <tr>
            <th>Doctor</th>
            <th>Speciality</th>
            <th>Clinic</th>
            <th>Fee (Rs)</th>
            <th>Rating</th>
            <th>Available</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {doctors.map((d) => (
            <DoctorRow key={d.id} doctor={d} onSave={save} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function DoctorRow({
  doctor,
  onSave,
}: {
  doctor: ApiDoctor;
  onSave: (id: number, fee: string, isAvailable: boolean) => Promise<void>;
}) {
  const [fee, setFee] = useState(String(Number(doctor.fee)));
  const [available, setAvailable] = useState(doctor.is_available);
  const [busy, setBusy] = useState(false);
  const changed = fee !== String(Number(doctor.fee)) || available !== doctor.is_available;

  return (
    <tr>
      <td>{doctor.name}</td>
      <td>{doctor.speciality_name}</td>
      <td>{doctor.clinic_name ?? "—"}</td>
      <td>
        <input
          type="text"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          style={{ maxWidth: 110 }}
          aria-label={`Fee for ${doctor.name}`}
        />
      </td>
      <td>{doctor.rating} / 5</td>
      <td>
        <input
          type="checkbox"
          checked={available}
          onChange={(e) => setAvailable(e.target.checked)}
          aria-label={`Available for ${doctor.name}`}
        />
      </td>
      <td>
        <button
          className="btn btn-outline"
          disabled={!changed || busy}
          onClick={async () => {
            setBusy(true);
            await onSave(doctor.id, fee, available);
            setBusy(false);
          }}
        >
          Save
        </button>
      </td>
    </tr>
  );
}

function ClinicsSection({
  clinics,
  onChanged,
  onError,
}: {
  clinics: ApiClinic[];
  onChanged: (next: ApiClinic[]) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");

  async function add() {
    if (!name.trim() || !city.trim()) return;
    try {
      const created = await createClinic({ name: name.trim(), city: city.trim(), phone: phone.trim() });
      onChanged([...clinics, created]);
      setName("");
      setCity("");
      setPhone("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not add clinic.");
    }
  }

  async function remove(id: number) {
    try {
      await deleteClinic(id);
      onChanged(clinics.filter((c) => c.id !== id));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not delete clinic.");
    }
  }

  return (
    <section>
      <h2>Clinics ({clinics.length})</h2>
      <div className="form-row">
        <input type="text" placeholder="Clinic name" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="text" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
        <input type="text" placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="btn" onClick={add}>Add clinic</button>
      </div>
      <table className="table">
        <thead>
          <tr><th>Name</th><th>City</th><th>Phone</th><th></th></tr>
        </thead>
        <tbody>
          {clinics.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>{c.city}</td>
              <td>{c.phone || "—"}</td>
              <td>
                <button className="btn btn-outline" onClick={() => remove(c.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function SpecialitiesSection({
  specialities,
  onChanged,
  onError,
}: {
  specialities: ApiSpeciality[];
  onChanged: (next: ApiSpeciality[]) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  async function add() {
    if (!name.trim()) return;
    try {
      const created = await createSpeciality({ name: name.trim(), description: description.trim() });
      onChanged([...specialities, created]);
      setName("");
      setDescription("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not add speciality.");
    }
  }

  async function remove(id: number) {
    try {
      await deleteSpeciality(id);
      onChanged(specialities.filter((s) => s.id !== id));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not delete speciality. It may still have doctors.");
    }
  }

  return (
    <section>
      <h2>Specialities ({specialities.length})</h2>
      <div className="form-row">
        <input type="text" placeholder="Speciality name" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="text" placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <button className="btn" onClick={add}>Add speciality</button>
      </div>
      <table className="table">
        <thead>
          <tr><th>Name</th><th>Description</th><th></th></tr>
        </thead>
        <tbody>
          {specialities.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{s.description || "—"}</td>
              <td>
                <button className="btn btn-outline" onClick={() => remove(s.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function AppointmentsSection({
  appointments,
  onChanged,
}: {
  appointments: ApiAppointment[];
  onChanged: (next: ApiAppointment[]) => void;
}) {
  const [error, setError] = useState("");

  async function changeStatus(id: number, status: ApiAppointment["status"]) {
    setError("");
    try {
      const updated = await setAppointmentStatus(id, status);
      onChanged(appointments.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update appointment.");
    }
  }

  return (
    <section>
      <h2>Appointments ({appointments.length})</h2>
      {error ? <p className="sample-note">{error}</p> : null}
      {appointments.length === 0 ? (
        <p>No appointments yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr><th>Patient</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th></tr>
          </thead>
          <tbody>
            {appointments.map((a) => (
              <tr key={a.id}>
                <td>{a.patient_name}</td>
                <td>Dr. {a.doctor_name}</td>
                <td>{a.slot_date}</td>
                <td>{a.slot_start_time.slice(0, 5)}</td>
                <td>
                  <select
                    value={a.status}
                    onChange={(e) => changeStatus(a.id, e.target.value as ApiAppointment["status"])}
                    aria-label={`Status for appointment ${a.id}`}
                  >
                    {APPOINTMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function UsersSection({
  users,
  onChanged,
  onError,
}: {
  users: ApiAdminUser[];
  onChanged: (next: ApiAdminUser[]) => void;
  onError: (msg: string) => void;
}) {
  async function toggleActive(user: ApiAdminUser) {
    try {
      const updated = await setUserActive(user.id, !user.is_active);
      onChanged(users.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update user.");
    }
  }

  return (
    <section>
      <h2>Users ({users.length})</h2>
      <table className="table">
        <thead>
          <tr><th>Username</th><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th></th></tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.username}</td>
              <td>{`${u.first_name} ${u.last_name}`.trim() || "—"}</td>
              <td>{u.email || "—"}</td>
              <td><span className="badge">{u.role}</span></td>
              <td>{u.is_active ? "Yes" : "No"}</td>
              <td>
                <button className="btn btn-outline" onClick={() => toggleActive(u)}>
                  {u.is_active ? "Deactivate" : "Activate"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
