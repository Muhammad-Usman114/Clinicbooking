"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { registerUser } from "@/lib/api";

/** Day 7: public registration is patients only. Doctors are added by
 * the clinic admin — nobody can sign up as a doctor by themselves. */
export default function RegisterPage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await registerUser({
        username: username.trim(),
        email: email.trim(),
        password,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        role: "patient",
        phone: phone.trim() || undefined,
      });
      router.push("/patient");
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
          Register as a patient to book appointments. Doctors are added
          by the clinic admin only — you cannot register as a doctor here.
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
        <label htmlFor="phone">Phone (optional)</label>
        <input
          id="phone"
          type="text"
          placeholder="03xx-xxxxxxx"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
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
