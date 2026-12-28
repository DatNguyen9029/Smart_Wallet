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
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink-soft">{dateLabel}</p>
        <NicknameEditor />
      </div>
      <div>
        <h1 className="font-display text-[2.05rem] leading-[1.12] font-medium tracking-tight text-ink sm:text-4xl">
          {greeting}, {displayName}.
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          Hôm nay bạn muốn ghi khoản gì vào sổ?
        </p>
      </div>
    </section>
  );
}
