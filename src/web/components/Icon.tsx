import { useState } from "react";

/**
 * A champion or item icon from the Data Dragon CDN. Falls back to an empty
 * placeholder when there is no URL or the image fails to load (e.g. offline).
 */
export function Icon({ src, className = "icon" }: { src: string | undefined; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (!src || failedSrc === src) return <span className={`${className} placeholder`} />;
  return (
    <img
      className={className}
      src={src}
      alt=""
      onError={() => {
        setFailedSrc(src);
      }}
    />
  );
}
