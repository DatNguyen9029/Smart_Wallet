"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  getDisplayName,
  getInitialFromName,
  readLocalProfile,
  subscribeLocalProfile,
  writeLocalProfile,
} from "@/lib/personalization/local-profile";

export function useLocalProfile() {
  const nickname = useSyncExternalStore(
    subscribeLocalProfile,
    () => readLocalProfile().nickname,
    () => ""
  );

  const saveNickname = useCallback((next: string) => {
    writeLocalProfile(next);
  }, []);

  const displayName = getDisplayName(nickname);
  return {
    nickname,
    displayName,
    initial: getInitialFromName(displayName),
    saveNickname,
  };
}
