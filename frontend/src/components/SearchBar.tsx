"use client";

import { useEffect, useState } from "react";
import { fetchSpecialities } from "@/lib/api";

export default function SearchBar() {
  const [speciality, setSpeciality] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [specialities, setSpecialities] = useState<string[]>([]);

  useEffect(() => {
    fetchSpecialities()
      .then((data) => setSpecialities(data.map((s) => s.name)))
      .catch(() => setSpecialities([]));
  }, []);

  return (
    <form
      className="searchbar"
      onSubmit={(e) => {
        e.preventDefault();
        window.location.href = `/find-doctors?speciality=${encodeURIComponent(speciality)}&location=${encodeURIComponent(location)}&date=${encodeURIComponent(date)}`;
      }}
    >
      <select value={speciality} onChange={(e) => setSpeciality(e.target.value)} aria-label="Speciality">
        <option value="">All specialities</option>
        {specialities.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
      <input type="text" placeholder="Location, e.g. Rawalpindi" value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location" />
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      <button className="btn" type="submit">Search doctors</button>
    </form>
  );
}
