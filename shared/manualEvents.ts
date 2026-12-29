import type { ManualEvents, Timeline } from "./types.ts";

/** The timeline with its hand-made events added in time order (after main events at the same time). */
export function mergeManualEvents(timeline: Timeline, manual: ManualEvents): Timeline {
  return {
    ...timeline,
    durationSec: Math.max(timeline.durationSec, manual.durationSec ?? 0),
    events: [...timeline.events, ...manual.events].sort((a, b) => a.tSec - b.tSec),
  };
}
