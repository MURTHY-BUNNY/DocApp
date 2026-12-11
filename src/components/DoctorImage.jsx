import { useState } from 'react';

const FALLBACK_IMAGE = '/images/doctor-clinical-fallback.jpg';

export default function DoctorImage({ src, alt, ...props }) {
  const [failedSource, setFailedSource] = useState(null);
  const hasProfileImage = Boolean(src) && failedSource !== src;
  const imageSource = hasProfileImage ? src : FALLBACK_IMAGE;

  return (
    <img
      {...props}
      src={imageSource}
      alt={hasProfileImage ? alt : ''}
      aria-hidden={hasProfileImage ? undefined : 'true'}
      onError={() => {
        if (hasProfileImage && src !== FALLBACK_IMAGE) setFailedSource(src);
      }}
    />
  );
}
