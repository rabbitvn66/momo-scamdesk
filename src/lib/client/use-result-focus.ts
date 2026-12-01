"use client";

import { useCallback, useEffect, useRef } from "react";

/** Focus the newly rendered result or error without changing keyboard order. */
export function useResultFocus(trigger: unknown) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (trigger) ref.current?.focus({ preventScroll: false });
  }, [trigger]);
  return useCallback((element: HTMLElement | null) => { ref.current = element; }, []);
}
