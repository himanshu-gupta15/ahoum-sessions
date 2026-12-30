import { useState } from "react";

interface Props {
  name: string;
  url: string | null;
  className?: string;
}

/** Falls back to initials when there is no picture or it fails to load. */
export function Avatar({ name, url, className = "size-9 text-sm" }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url && url !== failedUrl) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(url)}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-peacock-100 font-semibold text-peacock-700 ${className}`}
    >
      {initials}
    </span>
  );
}
