"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearTokens, fetchMe, isLoggedIn, type ApiUser } from "@/lib/api";

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<ApiUser | null>(null);

  useEffect(() => {
    if (!isLoggedIn()) {
      setUser(null);
      return;
    }
    fetchMe()
      .then(setUser)
      .catch(() => setUser(null));
  }, [pathname]);

  function logout() {
    clearTokens();
    setUser(null);
    router.push("/");
    router.refresh();
  }

  const dashboardHref = user?.role === "doctor" ? "/doctor" : "/patient";

  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo">Clinic<span>Book</span></Link>
        <nav className="nav">
          <Link href="/find-doctors">Find Doctors</Link>
          <Link href="/booking">Book Appointment</Link>
          {user ? (
            <>
              <Link href={dashboardHref}>
                {user.role === "doctor" ? "Doctor" : "Patient"}
              </Link>
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  logout();
                }}
              >
                Logout ({user.username})
              </a>
            </>
          ) : (
            <>
              <Link href="/patient">Patient</Link>
              <Link href="/doctor">Doctor</Link>
              <Link href="/login">Login</Link>
            </>
          )}
          <Link href="/admin">Admin</Link>
        </nav>
      </div>
    </header>
  );
}
