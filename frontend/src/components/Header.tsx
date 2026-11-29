import Link from "next/link";

export default function Header() {
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo">Clinic<span>Book</span></Link>
        <nav className="nav">
          <Link href="/find-doctors">Find Doctors</Link>
          <Link href="/booking">Book Appointment</Link>
          <Link href="/patient">Patient</Link>
          <Link href="/doctor">Doctor</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/login">Login</Link>
        </nav>
      </div>
    </header>
  );
}
