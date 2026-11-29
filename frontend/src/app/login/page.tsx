"use client";

export default function LoginPage() {
  return (
    <div className="container page">
      <h1>Login</h1>
      <div className="placeholder">
        Day 1 placeholder. JWT login against the Django API arrives on Day 3.
        <form onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" placeholder="you@example.com" />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" placeholder="Your password" />
          <p style={{ marginTop: 16 }}><button className="btn" type="submit">Login</button></p>
        </form>
      </div>
    </div>
  );
}
