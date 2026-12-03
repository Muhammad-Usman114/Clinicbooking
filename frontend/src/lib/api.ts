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
  photo_url: string;
  offers_video: boolean;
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
    photo_url: d.photo_url || "",
    offers_video: d.offers_video,
  };
}

export type ApiUser = {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: "patient" | "doctor" | "none";
  patient_id: number | null;
  doctor_id: number | null;
  is_staff: boolean;
};

export type ApiAppointment = {
  id: number;
  patient: number;
  doctor: number;
  doctor_name: string;
  doctor_photo_url: string;
  patient_name: string;
  slot: number;
  slot_date: string;
  slot_start_time: string;
  slot_end_time: string;
  status: "pending" | "booked" | "completed" | "cancelled" | "declined" | "no_show";
  consultation_type: "in_person" | "video";
  video_meeting_url: string;
  reason: string;
  created_at: string;
};

/* ---- JWT token storage (Day 3) ---- */

const ACCESS_KEY = "clinicbook_access";
const REFRESH_KEY = "clinicbook_refresh";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_KEY);
}

export function setTokens(access: string, refresh: string): void {
  window.localStorage.setItem(ACCESS_KEY, access);
  window.localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

export function isLoggedIn(): boolean {
  return getAccessToken() !== null;
}

async function refreshAccessToken(): Promise<string | null> {
  const refresh = window.localStorage.getItem(REFRESH_KEY);
  if (!refresh) return null;
  const res = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access: string };
  window.localStorage.setItem(ACCESS_KEY, data.access);
  return data.access;
}

/** Fetch with the JWT access token; refreshes once on a 401. */
async function authFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  let token = getAccessToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  let res = await fetch(`${API_URL}${path}`, { ...options, headers, cache: "no-store" });
  if (res.status === 401 && token) {
    const fresh = await refreshAccessToken();
    if (fresh) {
      headers["Authorization"] = `Bearer ${fresh}`;
      res = await fetch(`${API_URL}${path}`, { ...options, headers, cache: "no-store" });
    }
  }
  return res;
}

async function authJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await authFetch(path, options);
  if (!res.ok) {
    let detail = `API ${path} returned ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (typeof body === "object" && body !== null) {
        const first = Object.values(body)[0];
        if (typeof first === "string") detail = first;
        else if (Array.isArray(first) && typeof first[0] === "string") detail = first[0];
      }
    } catch {
      // keep the generic message
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

/** POST /auth/token/ — log in with username + password, store the tokens. */
export async function loginUser(username: string, password: string): Promise<ApiUser> {
  const data = await authJson<{ access: string; refresh: string }>(
    "/auth/token/",
    { method: "POST", body: JSON.stringify({ username, password }) }
  );
  setTokens(data.access, data.refresh);
  return fetchMe();
}

export type RegisterInput = {
  username: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: "patient";
  phone?: string;
};

/** POST /auth/register/ — create the account, store the returned tokens.
 * Day 7: patients only. Doctors are added by the admin. */
export async function registerUser(input: RegisterInput): Promise<ApiUser> {
  const data = await authJson<ApiUser & { access: string; refresh: string }>(
    "/auth/register/",
    { method: "POST", body: JSON.stringify(input) }
  );
  setTokens(data.access, data.refresh);
  return data;
}

export async function fetchMe(): Promise<ApiUser> {
  return authJson<ApiUser>("/auth/me/");
}

export async function fetchMyAppointments(): Promise<ApiAppointment[]> {
  return authJson<ApiAppointment[]>("/appointments/");
}

export async function createAppointment(
  slotId: number,
  reason = "",
  consultationType: "in_person" | "video" = "in_person"
): Promise<ApiAppointment> {
  return authJson<ApiAppointment>("/appointments/", {
    method: "POST",
    body: JSON.stringify({ slot: slotId, reason, consultation_type: consultationType }),
  });
}

export async function approveAppointment(id: number): Promise<ApiAppointment> {
  return authJson<ApiAppointment>(`/appointments/${id}/approve/`, { method: "POST" });
}

export async function declineAppointment(id: number): Promise<ApiAppointment> {
  return authJson<ApiAppointment>(`/appointments/${id}/decline/`, { method: "POST" });
}

export async function cancelAppointment(id: number): Promise<ApiAppointment> {
  return authJson<ApiAppointment>(`/appointments/${id}/cancel/`, { method: "POST" });
}

export async function rescheduleAppointment(
  id: number,
  slotId: number
): Promise<ApiAppointment> {
  return authJson<ApiAppointment>(`/appointments/${id}/reschedule/`, {
    method: "POST",
    body: JSON.stringify({ slot: slotId }),
  });
}

export async function fetchDoctorToday(): Promise<ApiAppointment[]> {
  return authJson<ApiAppointment[]>("/appointments/today/");
}

export async function fetchDoctorPending(): Promise<ApiAppointment[]> {
  return authJson<ApiAppointment[]>("/appointments/pending/");
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`API ${path} returned ${res.status}`);
  return res.json() as Promise<T>;
}

export async function fetchDoctors(params?: {
  speciality?: string;
  city?: string;
  search?: string;
  min_rating?: string;
  offers_video?: boolean;
  available_date?: string;
}): Promise<ApiDoctor[]> {
  const query = new URLSearchParams();
  if (params?.speciality) query.set("speciality", params.speciality);
  if (params?.city) query.set("city", params.city);
  if (params?.search) query.set("search", params.search);
  if (params?.min_rating) query.set("min_rating", params.min_rating);
  if (params?.offers_video === true) query.set("offers_video", "true");
  if (params?.offers_video === false) query.set("offers_video", "false");
  if (params?.available_date) query.set("available_date", params.available_date);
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

export type NextSlot = { date: string; start_time: string; end_time: string };

function isoDay(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** First free slot for a doctor, today first, then the next 2 days.
 * Returns null when nothing is free or the API is down — callers show
 * the card without a next-slot line instead of failing. */
export async function fetchNextSlot(doctorId: number): Promise<NextSlot | null> {
  for (let offset = 0; offset < 3; offset++) {
    try {
      const slots = await fetchSlots(doctorId, isoDay(offset));
      const free = slots.find((s) => !s.is_booked);
      if (free) return { date: free.date, start_time: free.start_time, end_time: free.end_time };
    } catch {
      return null;
    }
  }
  return null;
}

/** "09:00" -> "9:00 AM"; "16:30" -> "4:30 PM". */
export function formatTime12h(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-12-03" -> "Today" / "Tomorrow" / "Fri, 5 Dec". */
export function formatDayLabel(dateIso: string): string {
  const today = isoDay(0);
  const tomorrow = isoDay(1);
  if (dateIso === today) return "Today";
  if (dateIso === tomorrow) return "Tomorrow";
  const d = new Date(`${dateIso}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export async function fetchSpecialities(): Promise<ApiSpeciality[]> {
  return getJson<ApiSpeciality[]>("/specialities/");
}

/* ---- Reviews (Day 4) ---- */

export type ApiReview = {
  id: number;
  doctor: number;
  patient: number;
  patient_name: string;
  appointment: number | null;
  rating: number;
  comment: string;
  created_at: string;
};

export async function fetchReviews(doctorId: number): Promise<ApiReview[]> {
  return getJson<ApiReview[]>(`/reviews/?doctor=${doctorId}`);
}

export async function createReview(input: {
  doctor: number;
  rating: number;
  comment?: string;
  appointment?: number;
}): Promise<ApiReview> {
  return authJson<ApiReview>("/reviews/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/* ---- Admin dashboard (Day 4, staff only) ---- */

export type ApiClinic = {
  id: number;
  name: string;
  city: string;
  address: string;
  phone: string;
};

export type ApiAdminUser = {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: "admin" | "doctor" | "patient" | "none";
  is_staff: boolean;
  is_active: boolean;
  date_joined: string;
};

export type ApiAdminStats = {
  doctors: number;
  patients: number;
  appointments: number;
  booked_appointments: number;
  reviews: number;
  clinics: number;
  specialities: number;
  users: number;
};

export async function fetchAdminStats(): Promise<ApiAdminStats> {
  return authJson<ApiAdminStats>("/admin/stats/");
}

export async function fetchClinics(): Promise<ApiClinic[]> {
  return getJson<ApiClinic[]>("/clinics/");
}

export async function createClinic(input: {
  name: string;
  city: string;
  address?: string;
  phone?: string;
}): Promise<ApiClinic> {
  return authJson<ApiClinic>("/clinics/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateClinic(
  id: number,
  input: Partial<ApiClinic>
): Promise<ApiClinic> {
  return authJson<ApiClinic>(`/clinics/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteClinic(id: number): Promise<void> {
  const res = await authFetch(`/clinics/${id}/`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Could not delete clinic (${res.status}).`);
}

export async function createSpeciality(input: {
  name: string;
  description?: string;
}): Promise<ApiSpeciality> {
  return authJson<ApiSpeciality>("/specialities/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateSpeciality(
  id: number,
  input: Partial<ApiSpeciality>
): Promise<ApiSpeciality> {
  return authJson<ApiSpeciality>(`/specialities/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteSpeciality(id: number): Promise<void> {
  const res = await authFetch(`/specialities/${id}/`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Could not delete speciality (${res.status}).`);
}

/** Staff see every doctor, including unavailable ones. */
export async function fetchDoctorsForAdmin(): Promise<ApiDoctor[]> {
  return authJson<ApiDoctor[]>("/doctors/");
}

export async function updateDoctor(
  id: number,
  input: {
    fee?: string;
    is_available?: boolean;
    qualification?: string;
    experience_years?: number;
    clinic?: number | null;
    speciality?: number;
  }
): Promise<ApiDoctor> {
  return authJson<ApiDoctor>(`/doctors/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** Staff see every appointment; patients see only their own. */
export async function fetchAdminAppointments(): Promise<ApiAppointment[]> {
  return fetchMyAppointments();
}

export async function setAppointmentStatus(
  id: number,
  status: ApiAppointment["status"]
): Promise<ApiAppointment> {
  return authJson<ApiAppointment>(`/appointments/${id}/set-status/`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export async function fetchUsers(): Promise<ApiAdminUser[]> {
  return authJson<ApiAdminUser[]>("/users/");
}

export async function setUserActive(
  id: number,
  isActive: boolean
): Promise<ApiAdminUser> {
  return authJson<ApiAdminUser>(`/users/${id}/set-active/`, {
    method: "POST",
    body: JSON.stringify({ is_active: isActive }),
  });
}

/* ---- Day 7: admin doctor creation, availability, slots, requests ---- */

export type AdminDoctorInput = {
  username: string;
  first_name: string;
  last_name: string;
  email?: string;
  password: string;
  speciality: number;
  clinic?: number | null;
  fee?: string;
  qualification?: string;
  experience_years?: number;
  bio?: string;
  photo_url?: string;
  offers_video?: boolean;
};

/** POST /api/admin/doctors/ — staff only. Creates the login user and
 * the doctor profile in one call. */
export async function createDoctorAsAdmin(
  input: AdminDoctorInput
): Promise<ApiDoctor> {
  return authJson<ApiDoctor>("/admin/doctors/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export type ApiAvailability = {
  id: number;
  doctor: number;
  weekday: number;
  weekday_name: string;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  is_active: boolean;
};

export async function fetchAvailability(doctorId?: number): Promise<ApiAvailability[]> {
  const suffix = doctorId ? `?doctor=${doctorId}` : "";
  return authJson<ApiAvailability[]>(`/admin/availability/${suffix}`);
}

export async function createAvailability(input: {
  doctor: number;
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes?: number;
}): Promise<ApiAvailability> {
  return authJson<ApiAvailability>("/admin/availability/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteAvailability(id: number): Promise<void> {
  const res = await authFetch(`/admin/availability/${id}/`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Could not delete availability (${res.status}).`);
}

export async function generateSlots(
  doctorId: number,
  daysAhead = 14
): Promise<{ doctor: number; days_ahead: number; created: number }> {
  return authJson<{ doctor: number; days_ahead: number; created: number }>(
    "/admin/availability/generate/",
    {
      method: "POST",
      body: JSON.stringify({ doctor: doctorId, days_ahead: daysAhead }),
    }
  );
}

export type ApiAdminSlot = {
  id: number;
  doctor: number;
  doctor_name: string;
  date: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
  appointment_status: string | null;
  patient_name: string | null;
};

/** GET /api/admin/slots/?doctor=&date= — staff only. Every slot with
 * its state and, when booked, who holds it. */
export async function fetchAdminSlots(params?: {
  doctor?: number;
  date?: string;
}): Promise<ApiAdminSlot[]> {
  const query = new URLSearchParams();
  if (params?.doctor) query.set("doctor", String(params.doctor));
  if (params?.date) query.set("date", params.date);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return authJson<ApiAdminSlot[]>(`/admin/slots/${suffix}`);
}

export type ApiAppointmentRequest = {
  id: number;
  patient: number;
  doctor: number;
  doctor_name: string;
  patient_name: string;
  requested_date: string;
  requested_time: string;
  consultation_type: "in_person" | "video";
  reason: string;
  status: "pending" | "approved" | "declined";
  appointment: number | null;
  appointment_id: number | null;
  video_meeting_url: string;
  created_at: string;
};

export async function createAppointmentRequest(input: {
  doctor: number;
  requested_date: string;
  requested_time: string;
  consultation_type?: "in_person" | "video";
  reason?: string;
}): Promise<ApiAppointmentRequest> {
  return authJson<ApiAppointmentRequest>("/appointment-requests/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchAppointmentRequests(): Promise<ApiAppointmentRequest[]> {
  return authJson<ApiAppointmentRequest[]>("/appointment-requests/");
}

export async function approveAppointmentRequest(
  id: number
): Promise<ApiAppointmentRequest> {
  return authJson<ApiAppointmentRequest>(
    `/appointment-requests/${id}/approve/`,
    { method: "POST" }
  );
}

export async function declineAppointmentRequest(
  id: number
): Promise<ApiAppointmentRequest> {
  return authJson<ApiAppointmentRequest>(
    `/appointment-requests/${id}/decline/`,
    { method: "POST" }
  );
}
