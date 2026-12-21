"use client";

import { useState } from "react";

// A card's cover photo. With no photo, or one that fails to load, the HSD
// logo shows instead, so no card is left blank.
export function CoverImage({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false);
  const show = src && !broken;
  return (
    <div className="flex aspect-video w-full shrink-0 items-center justify-center overflow-hidden bg-slate-50 sm:w-56">
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- external/Storage images, no optimizer needed
        <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- local placeholder */}
          <img src="/hsd-logo.png" alt="" loading="lazy" className="h-auto w-1/2 dark:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element -- local placeholder */}
          <img src="/hsd-logo-white.png" alt="" loading="lazy" className="hidden h-auto w-1/2 dark:block" />
        </>
      )}
    </div>
  );
}
