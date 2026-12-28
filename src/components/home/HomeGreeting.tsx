"use client";

import { NicknameEditor } from "@/components/personalization/NicknameEditor";
import { useLocalProfile } from "@/components/personalization/useLocalProfile";

interface HomeGreetingProps {
  greeting: string;
  dateLabel: string;
}

export function HomeGreeting({ greeting, dateLabel }: HomeGreetingProps) {
  const { displayName } = useLocalProfile();

  return (
    <section className="t-fade-up t-stagger-1 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-vermilion">
          {dateLabel}
        </p>
        <NicknameEditor />
      </div>
      <div>
        <h1 className="font-display text-[2.1rem] leading-[1.1] font-medium tracking-tight text-ink sm:text-4xl">
          {greeting}, <span className="ink-underline">{displayName}</span>.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Hôm nay bạn muốn ghi khoản gì vào sổ?
        </p>
      </div>
    </section>
  );
}
