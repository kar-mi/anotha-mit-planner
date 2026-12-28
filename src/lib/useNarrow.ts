import { useCallback, useSyncExternalStore } from "react";

/** Below Primer's "regular" breakpoint. Keep in sync with the max-width media queries in the components' CSS. */
export const NARROW_QUERY = "(max-width: 767.98px)";
/** The main pointer is a finger, so there may be no keyboard. */
export const COARSE_QUERY = "(pointer: coarse)";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

export const useNarrow = () => useMediaQuery(NARROW_QUERY);
