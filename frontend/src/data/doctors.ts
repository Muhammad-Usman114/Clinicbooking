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
 * SAMPLE DATA ONLY — clearly labelled on the home page.
 * Day 2 replaces this with data from the Django API (/api/doctors/).
 */
export const sampleDoctors: Doctor[] = [
  { id: 1, name: "Dr. Ayesha Khan", speciality: "Cardiology", clinic: "City Care Clinic", city: "Rawalpindi", experienceYears: 12, fee: 2500, rating: 4.8 },
  { id: 2, name: "Dr. Bilal Ahmed", speciality: "Dermatology", clinic: "Skin Health Centre", city: "Islamabad", experienceYears: 8, fee: 2000, rating: 4.7 },
  { id: 3, name: "Dr. Sara Malik", speciality: "Pediatrics", clinic: "City Care Clinic", city: "Rawalpindi", experienceYears: 10, fee: 1800, rating: 4.9 },
  { id: 4, name: "Dr. Usman Tariq", speciality: "Orthopedics", clinic: "Bone and Joint Clinic", city: "Islamabad", experienceYears: 15, fee: 3000, rating: 4.6 },
  { id: 5, name: "Dr. Hina Shah", speciality: "General Physician", clinic: "Family Health Clinic", city: "Rawalpindi", experienceYears: 6, fee: 1500, rating: 4.8 },
  { id: 6, name: "Dr. Ahmed Raza", speciality: "Neurology", clinic: "Neuro Care Centre", city: "Islamabad", experienceYears: 14, fee: 3500, rating: 4.7 },
];

export const specialities = [
  "Cardiology",
  "Dermatology",
  "Pediatrics",
  "Orthopedics",
  "General Physician",
  "Neurology",
];
