"""Shared slot generation from a doctor's weekly availability (Day 7).

The admin sets weekly hours (DoctorAvailability rows); slots are then
generated from those rows. The seed command and the admin generate
endpoint both use this one helper so they can never drift apart.
"""
from datetime import date, datetime, time, timedelta

from django.utils import timezone

from .models import TimeSlot


def _slot_starts(start: time, end: time, slot_minutes: int):
    """Start times from start_time up to (not including) end_time."""
    starts = []
    current = datetime.combine(date.today(), start)
    stop = datetime.combine(date.today(), end)
    step = timedelta(minutes=slot_minutes)
    while current + step <= stop:
        starts.append(current.time())
        current += step
    return starts


def generate_slots(doctor, start_date, days, skip_past=False):
    """Create missing TimeSlots for a doctor from active availability rows.

    Returns the number of slots created. Existing slots are never
    duplicated (get_or_create on doctor+date+start_time). With
    skip_past, slots whose start time is already past today are not
    created — used by the admin generate button, not by the seed.
    """
    created = 0
    today = timezone.localdate()
    now = timezone.localtime(timezone.now())
    for offset in range(days):
        slot_date = start_date + timedelta(days=offset)
        rows = doctor.availabilities.filter(
            weekday=slot_date.weekday(), is_active=True
        )
        for row in rows:
            for start in _slot_starts(row.start_time, row.end_time, row.slot_minutes):
                if skip_past and slot_date == today and start <= now.time():
                    continue
                end_dt = datetime.combine(date.today(), start) + timedelta(
                    minutes=row.slot_minutes
                )
                _, was_created = TimeSlot.objects.get_or_create(
                    doctor=doctor,
                    date=slot_date,
                    start_time=start,
                    defaults={"end_time": end_dt.time(), "is_booked": False},
                )
                created += int(was_created)
    return created
