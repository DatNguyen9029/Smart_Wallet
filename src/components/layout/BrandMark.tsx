import Link from "next/link";
import Image from "next/image";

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
  const titleSize = size === "sm" ? "text-base" : "text-lg";
  const imageHeightClass = size === "sm" ? "h-8" : "h-9";

  return (
    <Link
      href={href}
      className={`t-press inline-flex items-center gap-2.5 rounded-lg ${className}`}
    >
      <Image
        src="/icons/Logo_khong_nen.png"
        alt=""
        width={512}
        height={423}
        unoptimized
        className={`shrink-0 ${imageHeightClass} w-auto`}
      />
      <span
        className={`font-display font-semibold leading-tight text-ink ${titleSize}`}
      >
        Ví Thông Minh
      </span>
    </Link>
  );
}
