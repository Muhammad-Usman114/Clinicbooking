import type { Doctor } from "@/data/doctors";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api";

export type ApiDoctor = {
  id: number;
  name: string;
  speciality: number;
  speciality_name: string;
  clinic: number | null;
  clinic_name: string | null;
  clinic_city: string | null;
  qualification: string;
  experience_years: number;
  fee: string;
  bio: string;
  is_available: boolean;
  rating: number;
};

export type ApiTimeSlot = {
  id: number;
  doctor: number;
  date: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
};

export type ApiSpeciality = {
  id: number;
  name: string;
  description: string;
};

/** Map an API doctor to the shape DoctorCard renders. */
export function toCardDoctor(d: ApiDoctor): Doctor {
  return {
    id: d.id,
    name: d.name,
    speciality: d.speciality_name,
    clinic: d.clinic_name ?? "",
    city: d.clinic_city ?? "",
    experienceYears: d.experience_years,
    fee: Number(d.fee),
    rating: d.rating,
  };
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`API ${path} returned ${res.status}`);
  return res.json() as Promise<T>;
}

export async function fetchDoctors(params?: {
  speciality?: string;
  city?: string;
}): Promise<ApiDoctor[]> {
  const query = new URLSearchParams();
  if (params?.speciality) query.set("speciality", params.speciality);
  if (params?.city) query.set("city", params.city);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return getJson<ApiDoctor[]>(`/doctors/${suffix}`);
}

export async function fetchDoctor(id: string): Promise<ApiDoctor | null> {
  try {
    return await getJson<ApiDoctor>(`/doctors/${id}/`);
  } catch {
    return null;
  }
}

export async function fetchSlots(
  doctorId: number,
  date: string
): Promise<ApiTimeSlot[]> {
  return getJson<ApiTimeSlot[]>(`/slots/?doctor=${doctorId}&date=${date}`);
}

export async function fetchSpecialities(): Promise<ApiSpeciality[]> {
  return getJson<ApiSpeciality[]>("/specialities/");
}
