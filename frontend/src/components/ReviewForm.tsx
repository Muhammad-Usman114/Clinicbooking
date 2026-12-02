"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createReview, isLoggedIn } from "@/lib/api";

/** Patient review form for a doctor page (Day 4). Logged-in patients only;
 * anyone else sees a login prompt. On success the page data is refreshed
 * so the new review and the updated average rating show at once. */
export default function ReviewForm({ doctorId }: { doctorId: number }) {
  const router = useRouter();
  const [loggedIn] = useState(() => isLoggedIn());
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onSubmit() {
    setBusy(true);
    setError("");
    try {
      await createReview({ doctor: doctorId, rating, comment });
      setDone(true);
      setComment("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save review.");
    } finally {
      setBusy(false);
    }
  }

  if (!loggedIn) {
    return (
      <p>
        <a href="/login">Login</a> as a patient to write a review.
      </p>
    );
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3>Write a review</h3>
      {done ? <p className="badge">Thanks — your review is posted below.</p> : null}
      {error ? <p className="sample-note">{error}</p> : null}
      <label htmlFor="review-rating">Rating</label>
      <select
        id="review-rating"
        value={rating}
        onChange={(e) => setRating(Number(e.target.value))}
      >
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n} / 5 {n === 5 ? "— Excellent" : n === 1 ? "— Poor" : ""}
          </option>
        ))}
      </select>
      <label htmlFor="review-comment">Comment</label>
      <textarea
        id="review-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="How was your visit?"
        rows={3}
      />
      <p style={{ marginTop: 12 }}>
        <button className="btn" onClick={onSubmit} disabled={busy}>
          {busy ? "Posting…" : "Post review"}
        </button>
      </p>
    </div>
  );
}
