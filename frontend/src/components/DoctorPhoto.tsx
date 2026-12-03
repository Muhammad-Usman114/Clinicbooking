"use client";

import { useState } from "react";
import { initials } from "@/components/DoctorCard";

/** Round doctor photo with the initials avatar as fallback.
 * The photo URL comes from the API; if it fails to load (offline, slow
 * network) the initials circle shows instead of a broken image. */
export default function DoctorPhoto({
  name,
  photoUrl,
  large = false,
}: {
  name: string;
  photoUrl?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const cls = large ? "avatar avatar-lg" : "avatar";
  if (!photoUrl || failed) {
    return (
      <span className={cls} aria-hidden="true">
        {initials(name)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl}
      alt={`Dr. ${name}`}
      className="doc-photo"
      width={large ? 84 : 52}
      height={large ? 84 : 52}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
