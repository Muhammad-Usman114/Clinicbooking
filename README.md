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

## Day 6 status

Day 6 adds doctor photos, video consultation, and doctor approve / decline.

- Doctor photos: Doctor has a `photo_url` and `offers_video` flag
  (`backend/appointments/migrations/0002_*`). Seed data sets a demo
  portrait per doctor from randomuser.me, matching gender — these are
  demo photos only, not the real doctors. Doctor cards, the doctor
  profile and dashboards show the round photo, with the initials avatar
  as fallback if the photo fails to load. A "Video consultation
  available" badge shows when the doctor offers video.
- Video consultation: an appointment has a `consultation_type`
  (in-person or video). The booking page asks how the patient wants to
  consult. When a video appointment is approved, a free Jitsi link is
  created (`https://meet.jit.si/clinicbook-<appointment id>`) — no
  video SDK, no WebRTC built in. Patient and doctor dashboards show a
  Join Video button for approved video appointments; it opens in a new
  tab, no app needed.
- Approve / decline: a new booking is now `pending`, not booked. The
  slot stays held while it waits, so it cannot be double booked. The
  doctor dashboard has a Pending requests section at the top with
  Approve and Decline buttons (`POST /api/appointments/<id>/approve/`
  and `/decline/`, owning doctor only, pending only). Approve sets the
  status to booked and creates the video link for video appointments.
  Decline sets the status to declined and frees the slot. Cancel and
  reschedule now work for pending and booked appointments.
- Patient status: the patient dashboard shows the status in plain
  words with a coloured badge — Pending approval ("Doctor approval ka
  wait hai"), Approved ("Approved ho gai hai"), Declined ("Doctor ne
  decline kar di, dobara book karo"), plus Cancelled and Completed.
  The patient can tell at a glance whether the doctor approved it.

After pulling Day 6, run `python manage.py migrate` and
`python manage.py seed_demo_data` again in the backend, so the new
columns and the demo photos are there. Then run the backend and the
frontend as before.

## Day 7 status

Day 7 fixes a real gap Usman found while running the project: slots
came only from the seed, nobody could see or control them, and anyone
could register as a doctor. Now the admin is in control.

- Admin creates doctors: public registration is patients only — a
  doctor role is rejected with "Doctors are added by admin only".
  Staff add a doctor from the admin dashboard
  (`POST /api/admin/doctors/`), which creates the login user and the
  doctor profile in one call, with the username and password the admin
  sets. The register page no longer offers a doctor option.
- Weekly availability: a doctor has weekly hours
  (`DoctorAvailability`, migration 0003, weekday 0=Monday..6=Sunday,
  start/end time, slot length). The seed sets Mon-Sat, morning
  09:00-12:00 and evening 16:00-18:00, Sunday off, and slots are
  generated from those hours for the next 7 days. The admin sets hours
  per doctor in the admin dashboard and presses Generate slots
  (`POST /api/admin/availability/generate/`, next 14 days, skips past
  times and existing slots).
- Slot visibility: the admin Slots view (`GET /api/admin/slots/`,
  filter by doctor and date) shows every slot as Available (green),
  Pending approval (amber) or Booked (grey) with the patient name.
  The doctor dashboard has a My slots section for today and tomorrow.
- Appointment request: when a doctor/date has no free slot, the
  booking page shows "No slots left? Request an appointment" with a
  small form (preferred time, in-person/video, reason). The patient
  sees the request in My requests with plain status — Pending
  approval, Approved ("Approved ho gai hai"), Declined. The doctor
  sees requests separately from slot bookings and approves or declines
  them (`POST /api/appointment-requests/<id>/approve/` or `/decline/`,
  owning doctor only, pending only). Approving creates the slot if
  needed, makes a booked appointment (with a Jitsi link for video),
  and fails if that time is already booked. Declining creates nothing.
  The old slot-booking pending/approve flow is unchanged.

After pulling Day 7, run `python manage.py migrate` and
`python manage.py seed_demo_data` again in the backend, so the new
tables, weekly hours and slots are there. Then run the backend and the
frontend as before.

Day 8 will add: advanced search filters and availability management,
plus final polish and README.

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
