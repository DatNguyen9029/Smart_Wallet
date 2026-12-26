"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export interface SlidingTabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  ariaLabel?: string;
}

interface SlidingTabsProps<T extends string> {
  items: ReadonlyArray<SlidingTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "md";
}

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = "",
  size = "md",
}: SlidingTabsProps<T>) {
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hasMountedRef = useRef(false);

  const positionPill = useCallback(
    (animate: boolean) => {
      const pill = pillRef.current;
      const activeTab = tabRefs.current.get(value);
      if (!pill || !activeTab) return;

      const nextTransform = `translateX(${activeTab.offsetLeft}px)`;
      const nextWidth = `${activeTab.offsetWidth}px`;

      if (!animate) {
        const prevTransition = pill.style.transition;
        pill.style.transition = "none";
        pill.style.transform = nextTransform;
        pill.style.width = nextWidth;
        void pill.offsetWidth;
        pill.style.transition = prevTransition;
      } else {
        pill.style.transform = nextTransform;
        pill.style.width = nextWidth;
      }
    },
    [value]
  );

  useLayoutEffect(() => {
    positionPill(hasMountedRef.current);
    hasMountedRef.current = true;
  }, [positionPill, items.length]);

  useEffect(() => {
    const handleResize = () => positionPill(false);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [positionPill]);

  const sizeClass =
    size === "sm" ? "min-h-[30px] px-2.5 py-1 text-xs" : "min-h-[36px] px-3 py-1.5 text-sm";

  return (
    <div
      className={`t-tabs ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              if (el) tabRefs.current.set(item.value, el);
              else tabRefs.current.delete(item.value);
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={item.ariaLabel}
            onClick={() => onChange(item.value)}
            className={`t-tab inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold ${sizeClass}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
