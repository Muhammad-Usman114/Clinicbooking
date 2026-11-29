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

## Day 1 status

Day 1 is setup only. Backend models, admin, health endpoint and JWT-ready
settings are in place. Frontend has the shared layout, deep-teal theme and
all 8 routes as working pages. Home page uses sample doctor data, clearly
labelled as sample. No real appointments are booked yet.

Day 2 will add: real doctor list API wired to the frontend, doctor detail
from the API, and the booking slot picker backed by TimeSlot data.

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
