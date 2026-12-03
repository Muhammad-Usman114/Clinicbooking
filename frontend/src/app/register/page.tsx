"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  fetchSpecialities,
  registerUser,
  type ApiSpeciality,
} from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"patient" | "doctor">("patient");
  const [specialities, setSpecialities] = useState<ApiSpeciality[]>([]);
  const [speciality, setSpeciality] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchSpecialities()
      .then(setSpecialities)
      .catch(() => setError("Could not load specialities. Is the Django backend running?"));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const me = await registerUser({
        username: username.trim(),
        email: email.trim(),
        password,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        role,
        speciality: role === "doctor" && speciality ? Number(speciality) : undefined,
        phone: phone.trim() || undefined,
      });
      router.push(me.role === "doctor" ? "/doctor" : "/patient");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Link href="/" className="logo">Clinic<span>Book</span></Link>
        <h1>Create an account</h1>
        <p>
          Patients book appointments. Doctors register with a speciality and see
          their appointments for today.
        </p>
      {error ? <p className="sample-note">{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="first_name">First name</label>
        <input
          id="first_name"
          type="text"
          placeholder="Your first name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          required
        />
        <label htmlFor="last_name">Last name</label>
        <input
          id="last_name"
          type="text"
          placeholder="Your last name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          required
        />
        <label htmlFor="username">Username</label>
        <input
          id="username"
          type="text"
          placeholder="Pick a username for login"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
        <label htmlFor="role">I am registering as</label>
        <select
          id="role"
          value={role}
          onChange={(e) => setRole(e.target.value as "patient" | "doctor")}
          style={{ width: "100%", maxWidth: 420, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 15 }}
        >
          <option value="patient">Patient</option>
          <option value="doctor">Doctor</option>
        </select>
        {role === "doctor" ? (
          <>
            <label htmlFor="speciality">Speciality</label>
            <select
              id="speciality"
              value={speciality}
              onChange={(e) => setSpeciality(e.target.value)}
              required
              style={{ width: "100%", maxWidth: 420, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 15 }}
            >
              <option value="">Choose a speciality</option>
              {specialities.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </>
        ) : (
          <>
            <label htmlFor="phone">Phone (optional)</label>
            <input
              id="phone"
              type="text"
              placeholder="03xx-xxxxxxx"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </>
        )}
        <p style={{ marginTop: 16 }}>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Creating account…" : "Register"}
          </button>
        </p>
      </form>
      <p>
        Already have an account? <Link href="/login">Login</Link>.
      </p>
      </div>
    </div>
  );
}
