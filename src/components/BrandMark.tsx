import React from 'react';

interface BrandMarkProps {
  logoUrl?: string;
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ logoUrl, size = 36 }) => {
  if (
    logoUrl &&
    (logoUrl.startsWith('http://') ||
      logoUrl.startsWith('https://') ||
      logoUrl.startsWith('data:image/'))
  ) {
    return (
      <img
        src={logoUrl}
        alt="JEEVAN24"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className="rounded-lg object-cover shrink-0"
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="44" height="44" rx="11" fill="#071A1D" />
      <circle
        cx="22"
        cy="22"
        r="16.5"
        stroke="#14B8A6"
        strokeWidth="2.2"
        strokeDasharray="78 14"
        strokeLinecap="round"
      />
      <rect x="19" y="10.5" width="6" height="23" rx="2" fill="#E11D48" />
      <rect x="10.5" y="19" width="23" height="6" rx="2" fill="#E11D48" />
      <path
        d="M9 22H16L18.6 16.5L21.8 27.5L24.6 19.5L26.8 22H35"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
