# ClinicBook — Clinic Appointment System

A full-stack clinic appointment booking system. Patients find doctors, book
time slots, and manage visits. Doctors manage their schedule and appointments.
Admins manage doctors, patients, specialties and clinics.

Stack: Next.js 14 + TypeScript frontend, Django REST Framework backend,
PostgreSQL database, JWT authentication.

Repo: `clinicbooking` (public, owner Muhammad-Usman114)

## Project structure

```
clinicbooking/
  backend/    Django project `clinicbook`, app `appointments`
  frontend/   Next.js 14 TypeScript app (App Router)
```

## Day 2 status

Day 2 wires the frontend to the real Django API. Home, find-doctors and
doctor detail pages fetch doctors from `/api/doctors/` (with speciality and
city filters); the booking page fetches real TimeSlots from `/api/slots/`
for the chosen doctor and date, showing available vs booked states. Seed
data comes from `python manage.py seed_demo_data`: 6 specialities, 3 clinics,
6 doctors and hourly slots for 3 days. No sample doctor data is used anywhere
now. The deep-teal theme is unchanged.

Day 3 will add: real appointment booking against the API, patient reviews,
and doctor/admin dashboards.

## Day 3 status

Day 3 wires JWT auth end to end. Register (`POST /api/auth/register/`,
patient or doctor with a speciality) and login (`POST /api/auth/token/`)
return Simple JWT tokens; the frontend stores them and refreshes the access
token on a 401. Booking (`POST /api/appointments/` with a TimeSlot) creates
a real appointment and marks the slot booked — a booked slot cannot be
booked twice. The patient dashboard lists upcoming and past appointments
with cancel (`POST /api/appointments/<id>/cancel/`, frees the slot) and
reschedule (`POST /api/appointments/<id>/reschedule/`, same doctor, frees
the old slot and books the new one). The doctor dashboard lists today's
appointments (`GET /api/appointments/today/`). Patients only ever see their
own appointments; doctors only theirs. The deep-teal theme is unchanged.

Day 4 will add: patient reviews and the admin dashboard.

## Day 4 status

Day 4 adds patient reviews and a staff admin dashboard. Reviews: anyone can
list a doctor's reviews (`GET /api/reviews/?doctor=<id>`, newest first);
logged-in patients create one (`POST /api/reviews/`, rating 1-5, optional
comment and appointment — the appointment must be the patient's own and can
only be reviewed once). The doctor's average rating in `DoctorSerializer`
updates as reviews are added. The doctor page shows the review list with
stars and a review form for logged-in patients. Seed data adds two demo
reviews (Ayesha Khan 5/5, Usman Tariq 4/5) from completed demo appointments.
Admin dashboard (`/admin`, staff only): stats counts (`GET /api/admin/stats/`),
doctors table with fee and availability editing (staff see unavailable
doctors too), clinics and specialities full CRUD, all appointments with a
status changer (`POST /api/appointments/<id>/set-status/`), and a users
table with activate/deactivate (`POST /api/users/<id>/set-active/`).
The doctor's "today" list now shows booked appointments only. The deep-teal
theme is unchanged.

## Day 5 status

Day 5 is a UI fix to match the approved design (the Day 1–4 build worked
but did not look like the design Usman approved). Fonts are now Outfit
headings + DM Sans body. Home has the deep-slate navy hero band with the
search inside it, speciality tiles, top-rated doctors with their next free
slot, How it works in 3 steps, and a trust strip. Doctor cards have an
avatar circle with initials, stars, fee on the right and the next free slot.
Find Doctors has a left filter sidebar (speciality, city, fee range,
available today), active filters as teal chips, a result count and sorting.
The doctor profile has an avatar header and a sticky booking box with a
teal border, a 7-day date strip and a slot grid. Login/Register use a
centred card on a mint background. Patient, doctor and admin dashboards
share one slate-sidebar layout. No gradients or glass effects — flat,
readable and user friendly. All booking, auth, review and admin behaviour
is unchanged.

Day 6 will add: advanced search filters and availability management
(moved from Day 5).

## Backend setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# edit .env with your PostgreSQL details, never commit .env
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Backend runs at http://127.0.0.1:8000
Health check: GET http://127.0.0.1:8000/api/health/
Admin: http://127.0.0.1:8000/admin/

## Frontend setup

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Frontend runs at http://localhost:3000
It expects the backend at http://127.0.0.1:8000 (see `NEXT_PUBLIC_API_URL`).

## Environment

Backend database is configured for PostgreSQL through environment variables
in `.env` (see `backend/.env.example`). Without a PostgreSQL server, set
`DATABASE_URL` to a local Postgres database. Do not commit real secrets.

## Pages

- `/` Home with search (speciality, location, date) and doctor cards
- `/find-doctors` Doctor search and filters
- `/doctors/[id]` Doctor profile
- `/booking` Booking flow (Day 1: demo picker with sample slots)
- `/login` and `/register`
- `/patient` Patient dashboard
- `/doctor` Doctor dashboard
- `/admin` Admin dashboard
