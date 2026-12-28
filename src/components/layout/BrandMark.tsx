import Link from "next/link";

interface BrandMarkProps {
  href?: string;
  className?: string;
  size?: "sm" | "md";
}

export function BrandMark({
  href = "/",
  className = "",
  size = "md",
}: BrandMarkProps) {
  const markSize = size === "sm" ? "h-8 w-8 text-base" : "h-10 w-10 text-xl";
  const titleSize = size === "sm" ? "text-base" : "text-lg";

  return (
    <Link
      href={href}
      className={`t-press inline-flex items-center gap-2.5 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`font-display flex shrink-0 items-center justify-center rounded-[0.7rem] border border-moss-deep/40 bg-moss font-semibold leading-none text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] ${markSize}`}
      >
        V
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-vermilion">
          Sổ chi tiêu
        </span>
        <span
          className={`font-display font-semibold leading-tight text-ink ${titleSize}`}
        >
          Ví Thông Minh
        </span>
      </span>
    </Link>
  );
}
