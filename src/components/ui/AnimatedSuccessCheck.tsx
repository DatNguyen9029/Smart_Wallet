"use client";

import { useEffect, useRef } from "react";

interface AnimatedSuccessCheckProps {
  active?: boolean;
  size?: number;
  className?: string;
}

export function AnimatedSuccessCheck({
  active = true,
  size = 44,
  className = "",
}: AnimatedSuccessCheckProps) {
  const pathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path || typeof path.getTotalLength !== "function") return;
    const len = Math.ceil(path.getTotalLength()) + 1;
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);
  }, [active]);

  return (
    <span
      className={`t-success-check inline-flex items-center justify-center rounded-full bg-emerald-100 text-emerald-700 ${className}`}
      data-state={active ? "in" : "out"}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.56)}
        height={Math.round(size * 0.56)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path ref={pathRef} d="M5 13l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}
