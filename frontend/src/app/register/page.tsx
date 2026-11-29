"use client";

export default function RegisterPage() {
  return (
    <div className="container page">
      <h1>Create an account</h1>
      <div className="placeholder">
        Day 1 placeholder. Patient and doctor registration against the Django API arrives on Day 3.
        <form onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="name">Full name</label>
          <input id="name" type="text" placeholder="Your full name" />
          <label htmlFor="email">Email</label>
          <input id="email" type="email" placeholder="you@example.com" />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" placeholder="Choose a password" />
          <p style={{ marginTop: 16 }}><button className="btn" type="submit">Register</button></p>
        </form>
      </div>
    </div>
  );
}
