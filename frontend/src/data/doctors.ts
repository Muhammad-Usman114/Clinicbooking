export type Doctor = {
  id: number;
  name: string;
  speciality: string;
  clinic: string;
  city: string;
  experienceYears: number;
  fee: number;
  rating: number;
};

/**
 * Day 2: doctor data now comes from the Django API (/api/doctors/).
 * The sampleDoctors list from Day 1 has been removed; see src/lib/api.ts.
 */
