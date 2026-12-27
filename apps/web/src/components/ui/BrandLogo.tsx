interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 28 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#EFEFFF" />
      <path
        d="M7 20C7 14.477 11.477 10 17 10H20"
        stroke="#3157D5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M25 12C25 17.523 20.523 22 15 22H12"
        stroke="#3157D5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="3" fill="#0F9D85" />
    </svg>
  );
}
