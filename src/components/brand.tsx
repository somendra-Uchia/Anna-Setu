import Link from "next/link";

export function BrandLogo({
  href = "/",
  label = "AnnaSetu",
  sublabel,
  inverted = false,
}: {
  href?: string;
  label?: string;
  sublabel?: string;
  inverted?: boolean;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group focus:outline-none">
      <span
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-[1.03] ${
          inverted ? "bg-white/15 text-white" : "bg-[#173F32] text-[#F6F4EC]"
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none">
          {/* Bowl + bridge arc + leaf representing dignified food rescue */}
          <path
            d="M4 15.5C4 20.194 8.477 23.5 14 23.5C19.523 23.5 24 20.194 24 15.5H4Z"
            fill="currentColor"
            fillOpacity="0.92"
          />
          <path
            d="M6.5 13C8.2 9.4 10.9 7.5 14 7.5C17.1 7.5 19.8 9.4 21.5 13"
            stroke="#8FD1A9"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M14 4.5C15.8 4.5 17 5.8 17 7.4C15.3 7.4 14 6.2 14 4.5Z"
            fill="#8FD1A9"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-heading font-bold text-lg tracking-tight ${
            inverted ? "text-white" : "text-[#173F32]"
          }`}
        >
          {label}
        </span>
        {sublabel && (
          <span
            className={`text-[11px] font-medium mt-0.5 ${
              inverted ? "text-white/75" : "text-[#5D6B63]"
            }`}
          >
            {sublabel}
          </span>
        )}
      </span>
    </Link>
  );
}
