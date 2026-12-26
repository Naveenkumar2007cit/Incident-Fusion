import React from "react";

export function Logo({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" fill="#176B5B" />
      <path
        d="M18 6L28 11.5V19C28 24.8 23.7 29.6 18 31C12.3 29.6 8 24.8 8 19V11.5L18 6Z"
        fill="#0E473C"
        stroke="#E2F1EE"
        strokeWidth="1.5"
      />
      <circle cx="13.5" cy="16" r="2.2" fill="#96F1B6" />
      <circle cx="22.5" cy="16" r="2.2" fill="#96F1B6" />
      <circle cx="18" cy="23" r="2.5" fill="#FFFFFF" />
      <path
        d="M13.5 16L18 23M22.5 16L18 23"
        stroke="#E2F1EE"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
