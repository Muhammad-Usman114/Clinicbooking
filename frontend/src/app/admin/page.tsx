"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/DashboardLayout";
import {
  createAvailability,
  createClinic,
  createDoctorAsAdmin,
  createSpeciality,
  deleteAvailability,
  deleteClinic,
  deleteSpeciality,
  fetchAdminAppointments,
  fetchAdminSlots,
  fetchAdminStats,
  fetchAvailability,
  fetchClinics,
  fetchDoctorsForAdmin,
  fetchMe,
  fetchSpecialities,
  fetchUsers,
  formatTime12h,
  generateSlots,
  isLoggedIn,
  setAppointmentStatus,
  setUserActive,
  updateDoctor,
  WEEKDAY_NAMES,
  type ApiAdminSlot,
  type ApiAdminStats,
  type ApiAdminUser,
  type ApiAppointment,
  type ApiAvailability,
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
        { href: "/admin#availability", label: "Availability" },
        { href: "/admin#slots", label: "Slots" },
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

      <div id="doctors">
        <DoctorsSection
          doctors={doctors}
          onChanged={setDoctors}
          specialities={specialities}
          clinics={clinics}
        />
      </div>
      <div id="availability"><AvailabilitySection doctors={doctors} /></div>
      <div id="slots"><SlotsSection doctors={doctors} /></div>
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
  specialities,
  clinics,
}: {
  doctors: ApiDoctor[];
  onChanged: (next: ApiDoctor[]) => void;
  specialities: ApiSpeciality[];
  clinics: ApiClinic[];
}) {
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [speciality, setSpeciality] = useState("");
  const [clinic, setClinic] = useState("");
  const [fee, setFee] = useState("");
  const [qualification, setQualification] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(id: number, fee: string, isAvailable: boolean) {
    setError("");
    try {
      const updated = await updateDoctor(id, { fee, is_available: isAvailable });
      onChanged(doctors.map((d) => (d.id === id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update doctor.");
    }
  }

  async function addDoctor() {
    if (!username.trim() || !firstName.trim() || !lastName.trim() || !speciality || password.length < 8) {
      setError("Fill in username, first and last name, speciality, and a password of at least 8 characters.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const created = await createDoctorAsAdmin({
        username: username.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim() || undefined,
        password,
        speciality: Number(speciality),
        clinic: clinic ? Number(clinic) : null,
        fee: fee.trim() || "0",
        qualification: qualification.trim(),
      });
      onChanged([...doctors, created]);
      setUsername("");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setSpeciality("");
      setClinic("");
      setFee("");
      setQualification("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add doctor.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Doctors ({doctors.length})</h2>
      <p className="meta">
        Only the admin can add doctors. Nobody can register as a doctor
        by themselves — the new doctor logs in with the username and
        password you set here.
      </p>
      {error ? <p className="sample-note">{error}</p> : null}
      <div className="form-row">
        <input type="text" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
        <input type="text" placeholder="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        <input type="text" placeholder="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        <input type="email" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password (min 8)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <select value={speciality} onChange={(e) => setSpeciality(e.target.value)} aria-label="Speciality">
          <option value="">Speciality</option>
          {specialities.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select value={clinic} onChange={(e) => setClinic(e.target.value)} aria-label="Clinic">
          <option value="">Clinic (optional)</option>
          {clinics.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input type="text" placeholder="Fee Rs" value={fee} onChange={(e) => setFee(e.target.value)} />
        <input type="text" placeholder="Qualification (optional)" value={qualification} onChange={(e) => setQualification(e.target.value)} />
        <button className="btn" onClick={addDoctor} disabled={busy}>
          {busy ? "Adding…" : "Add doctor"}
        </button>
      </div>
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

/** Day 7: the admin decides each doctor's week. Pick a doctor, set
 * a weekday session, and generate slots from it. */
function AvailabilitySection({ doctors }: { doctors: ApiDoctor[] }) {
  const [doctorId, setDoctorId] = useState("");
  const [rows, setRows] = useState<ApiAvailability[]>([]);
  const [weekday, setWeekday] = useState("0");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("12:00");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!doctorId) {
      setRows([]);
      return;
    }
    fetchAvailability(Number(doctorId))
      .then(setRows)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load availability.")
      );
  }, [doctorId]);

  async function add() {
    if (!doctorId) return;
    setError("");
    setMessage("");
    try {
      const created = await createAvailability({
        doctor: Number(doctorId),
        weekday: Number(weekday),
        start_time: start,
        end_time: end,
      });
      setRows((prev) => [...prev, created].sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add availability.");
    }
  }

  async function remove(id: number) {
    setError("");
    try {
      await deleteAvailability(id);
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete availability.");
    }
  }

  async function generate() {
    if (!doctorId) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await generateSlots(Number(doctorId), 14);
      setMessage(`${result.created} new slots created for the next 14 days.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate slots.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Weekly availability</h2>
      <p className="meta">
        You decide which days and timings each doctor works. Slots are
        only created from these hours — change the hours here, then press
        Generate slots.
      </p>
      {error ? <p className="sample-note">{error}</p> : null}
      {message ? <p className="status-note status-note-booked">{message}</p> : null}
      <div className="form-row">
        <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Doctor">
          <option value="">Choose a doctor</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select value={weekday} onChange={(e) => setWeekday(e.target.value)} aria-label="Weekday">
          {WEEKDAY_NAMES.map((name, i) => (
            <option key={name} value={i}>{name}</option>
          ))}
        </select>
        <label htmlFor="avail-start">From</label>
        <input id="avail-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        <label htmlFor="avail-end">To</label>
        <input id="avail-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        <button className="btn" onClick={add} disabled={!doctorId}>Add session</button>
        <button className="btn btn-outline" onClick={generate} disabled={!doctorId || busy}>
          {busy ? "Generating…" : "Generate slots (next 14 days)"}
        </button>
      </div>
      {doctorId && rows.length === 0 ? (
        <p>No weekly hours set for this doctor yet.</p>
      ) : null}
      {rows.length > 0 ? (
        <table className="table">
          <thead>
            <tr><th>Day</th><th>Hours</th><th>Slot length</th><th>Active</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.weekday_name}</td>
                <td>{formatTime12h(r.start_time)} – {formatTime12h(r.end_time)}</td>
                <td>{r.slot_minutes} min</td>
                <td>{r.is_active ? "Yes" : "No"}</td>
                <td>
                  <button className="btn btn-outline" onClick={() => remove(r.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

/** Day 7: every slot for a doctor and date, with its state and who
 * holds it. This answers "which slots filled up, which are free". */
function SlotsSection({ doctors }: { doctors: ApiDoctor[] }) {
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<ApiAdminSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!doctorId) {
      setSlots([]);
      return;
    }
    setLoading(true);
    fetchAdminSlots({ doctor: Number(doctorId), date })
      .then(setSlots)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load slots.")
      )
      .finally(() => setLoading(false));
  }, [doctorId, date]);

  const free = slots.filter((s) => !s.is_booked).length;
  const taken = slots.length - free;

  function slotLabel(s: ApiAdminSlot): string {
    if (!s.is_booked) return "Available";
    if (s.appointment_status === "pending") return "Pending approval";
    if (s.appointment_status === "booked") return "Booked";
    return s.appointment_status ?? "Booked";
  }

  return (
    <section>
      <h2>Slots</h2>
      <p className="meta">
        See every slot for a doctor on a date, and who holds it. Slots
        are created from the weekly availability above.
      </p>
      {error ? <p className="sample-note">{error}</p> : null}
      <div className="form-row">
        <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Doctor">
          <option value="">Choose a doctor</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <label htmlFor="slot-date">Date</label>
        <input id="slot-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      {doctorId && !loading ? (
        <p className="meta">
          {slots.length} slots · {free} available · {taken} taken
        </p>
      ) : null}
      {loading ? <p>Loading slots…</p> : null}
      {doctorId && !loading && slots.length === 0 ? (
        <p>No slots for this doctor on this date. Add weekly hours above and press Generate slots.</p>
      ) : null}
      {slots.length > 0 ? (
        <table className="table">
          <thead>
            <tr><th>Time</th><th>Status</th><th>Patient</th></tr>
          </thead>
          <tbody>
            {slots.map((s) => (
              <tr key={s.id}>
                <td>{formatTime12h(s.start_time)} – {formatTime12h(s.end_time)}</td>
                <td>
                  <span className={`badge ${s.is_booked ? "" : "badge-free"}`}>{slotLabel(s)}</span>
                </td>
                <td>{s.patient_name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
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
