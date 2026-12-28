"use client";

import { useState, type FormEvent } from "react";
import { Check, Pencil, X } from "lucide-react";
import { MAX_NICKNAME_LENGTH } from "@/lib/personalization/local-profile";
import { useLocalProfile } from "@/components/personalization/useLocalProfile";

export function NicknameEditor() {
  const { displayName, saveNickname } = useLocalProfile();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function openEditor() {
    setDraft(displayName === "bạn" ? "" : displayName);
    setEditing(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveNickname(draft);
    setEditing(false);
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={openEditor}
        className="t-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-soft underline decoration-dotted underline-offset-2 hover:bg-paper-deep hover:text-ink"
        aria-label={`Đổi cách gọi hiện tại là ${displayName}`}
      >
        <Pencil className="h-3 w-3" />
        Đổi cách gọi
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="t-fade-up flex w-full flex-wrap items-center gap-1.5"
    >
      <label htmlFor="local-nickname" className="sr-only">
        Biệt danh hiển thị trên thiết bị này
      </label>
      <input
        id="local-nickname"
        type="text"
        value={draft}
        autoFocus
        maxLength={MAX_NICKNAME_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Ví dụ: Minh, Mẹ, An…"
        className="field-paper min-w-0 flex-1 px-2.5 py-1.5 text-xs"
      />
      <button
        type="submit"
        className="t-press inline-flex items-center gap-1 rounded-lg bg-moss px-2.5 py-1.5 text-[11px] font-semibold text-paper hover:bg-moss-deep"
      >
        <Check className="h-3 w-3" />
        Lưu
      </button>
      <button
        type="button"
        onClick={() => setEditing(false)}
        aria-label="Hủy đổi cách gọi"
        className="t-press inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-soft hover:bg-paper-deep"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <p className="w-full text-[10px] leading-snug text-ink-soft">
        Chỉ lưu trên thiết bị này, không gửi lên máy chủ.
      </p>
    </form>
  );
}
