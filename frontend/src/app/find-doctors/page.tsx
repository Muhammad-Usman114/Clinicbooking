"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import DoctorCard from "@/components/DoctorCard";
import {
  fetchDoctors,
  fetchNextSlot,
  fetchSpecialities,
  toCardDoctor,
  type NextSlot,
} from "@/lib/api";

type FeeRange = "any" | "under2000" | "2000to3000" | "over3000";
type SortKey = "rating" | "fee" | "experience";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function FindDoctorsContent() {
  const searchParams = useSearchParams();
  const [doctors, setDoctors] = useState<Awaited<ReturnType<typeof fetchDoctors>>>([]);
  const [specialities, setSpecialities] = useState<string[]>([]);
  const [apiDown, setApiDown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nextSlots, setNextSlots] = useState<Map<number, NextSlot | null>>(new Map());

  const [speciality, setSpeciality] = useState(searchParams.get("speciality") ?? "");
  const [city, setCity] = useState(searchParams.get("location") ?? "");
  const [feeRange, setFeeRange] = useState<FeeRange>("any");
  const [availableToday, setAvailableToday] = useState(false);
  const [sort, setSort] = useState<SortKey>("rating");

  useEffect(() => {
    Promise.all([fetchDoctors(), fetchSpecialities()])
      .then(([docs, specs]) => {
        setDoctors(docs);
        setSpecialities(specs.map((s) => s.name));
      })
      .catch(() => setApiDown(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (doctors.length === 0) return;
    Promise.all(
      doctors.map(async (d) => {
        try {
          return [d.id, await fetchNextSlot(d.id)] as const;
        } catch {
          return [d.id, null] as const;
        }
      })
    ).then((results) => setNextSlots(new Map(results)));
  }, [doctors]);

  const cities = useMemo(
    () => [...new Set(doctors.map((d) => d.clinic_city).filter((c): c is string => Boolean(c)))],
    [doctors]
  );

  const filtered = useMemo(() => {
    const today = todayIso();
    let list = doctors.filter((d) => {
      if (speciality && d.speciality_name !== speciality) return false;
      if (city && d.clinic_city !== city) return false;
      const fee = Number(d.fee);
      if (feeRange === "under2000" && fee >= 2000) return false;
      if (feeRange === "2000to3000" && (fee < 2000 || fee > 3000)) return false;
      if (feeRange === "over3000" && fee <= 3000) return false;
      if (availableToday) {
        const next = nextSlots.get(d.id);
        if (next ? next.date !== today : !d.is_available) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) =>
      sort === "fee" ? Number(a.fee) - Number(b.fee)
      : sort === "experience" ? b.experience_years - a.experience_years
      : b.rating - a.rating
    );
    return list;
  }, [doctors, speciality, city, feeRange, availableToday, sort, nextSlots]);

  const activeChips: { label: string; clear: () => void }[] = [];
  if (speciality) activeChips.push({ label: `Speciality: ${speciality}`, clear: () => setSpeciality("") });
  if (city) activeChips.push({ label: `City: ${city}`, clear: () => setCity("") });
  if (feeRange !== "any") activeChips.push({
    label: feeRange === "under2000" ? "Fee: under Rs 2,000" : feeRange === "2000to3000" ? "Fee: Rs 2,000–3,000" : "Fee: over Rs 3,000",
    clear: () => setFeeRange("any"),
  });
  if (availableToday) activeChips.push({ label: "Available today", clear: () => setAvailableToday(false) });

  function clearAll() {
    setSpeciality("");
    setCity("");
    setFeeRange("any");
    setAvailableToday(false);
  }

  return (
    <div className="container page">
      <h1>Find doctors</h1>
      <p>Filter by speciality, city and fee. Each card shows the next free slot.</p>
      {apiDown ? (
        <p className="sample-note">The clinic API is not reachable right now. Start the Django backend and refresh to see live doctor data.</p>
      ) : null}

      {activeChips.length > 0 ? (
        <div className="chips" aria-label="Active filters">
          {activeChips.map((chip) => (
            <button key={chip.label} type="button" className="chip on" onClick={chip.clear} title="Remove this filter">
              {chip.label} ×
            </button>
          ))}
          <button type="button" className="chip" onClick={clearAll}>Clear all</button>
        </div>
      ) : null}

      <div className="filter-layout">
        <aside className="filter-panel" aria-label="Filters">
          <h3>Filters</h3>
          <div className="filter-group">
            <span>Speciality</span>
            {["", ...specialities].map((s) => (
              <label key={s || "all"} className="filter-option">
                <input type="radio" name="speciality" checked={speciality === s} onChange={() => setSpeciality(s)} />
                {s || "All specialities"}
              </label>
            ))}
          </div>
          <div className="filter-group">
            <span>City</span>
            {["", ...cities].map((c) => (
              <label key={c || "all"} className="filter-option">
                <input type="radio" name="city" checked={city === c} onChange={() => setCity(c)} />
                {c || "All cities"}
              </label>
            ))}
          </div>
          <div className="filter-group">
            <span>Fee range</span>
            {(["any", "under2000", "2000to3000", "over3000"] as FeeRange[]).map((r) => (
              <label key={r} className="filter-option">
                <input type="radio" name="fee" checked={feeRange === r} onChange={() => setFeeRange(r)} />
                {r === "any" ? "Any fee" : r === "under2000" ? "Under Rs 2,000" : r === "2000to3000" ? "Rs 2,000 – 3,000" : "Over Rs 3,000"}
              </label>
            ))}
          </div>
          <div className="filter-group">
            <label className="filter-option">
              <input type="checkbox" checked={availableToday} onChange={(e) => setAvailableToday(e.target.checked)} />
              Available today
            </label>
          </div>
          <button type="button" className="btn btn-outline btn-block" onClick={clearAll}>Clear filters</button>
        </aside>

        <div>
          <div className="sort-row">
            <p><strong>{filtered.length}</strong> doctor{filtered.length === 1 ? "" : "s"} found</p>
            <label htmlFor="sort" style={{ fontWeight: 600 }}>Sort by</label>
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="rating">Highest rated</option>
              <option value="fee">Lowest fee</option>
              <option value="experience">Most experienced</option>
            </select>
          </div>
          {loading ? <p>Loading doctors…</p> : null}
          <div className="grid">
            {filtered.map((doctor) => (
              <DoctorCard
                key={doctor.id}
                doctor={toCardDoctor(doctor)}
                nextSlot={nextSlots.get(doctor.id) ?? null}
              />
            ))}
          </div>
          {!loading && !apiDown && filtered.length === 0 ? (
            <p>No doctors match those filters yet. <button type="button" className="btn btn-outline" onClick={clearAll}>Clear filters</button></p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function FindDoctorsPage() {
  return (
    <Suspense fallback={<div className="container page"><h1>Find doctors</h1><p>Loading…</p></div>}>
      <FindDoctorsContent />
    </Suspense>
  );
}
