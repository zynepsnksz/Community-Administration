import Image from "next/image";

// HSD logo files are served exactly as uploaded (unoptimized: no re-encoding);
// they are only scaled, keeping the 1235x358 aspect ratio.
const RATIO = 358 / 1235;

export function Logo({
  width,
  priority,
  alt = "HSD Hitit",
  className = "",
}: {
  width: number;
  priority?: boolean;
  alt?: string;
  className?: string;
}) {
  const height = Math.round(width * RATIO);
  return (
    <>
      <Image
        src="/hsd-logo.png"
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        unoptimized
        className={`h-auto dark:hidden ${className}`}
      />
      <Image
        src="/hsd-logo-white.png"
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        unoptimized
        className={`hidden h-auto dark:block ${className}`}
      />
    </>
  );
}
