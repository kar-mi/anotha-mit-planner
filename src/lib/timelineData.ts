import { mergeManualEvents } from "../../shared/manualEvents.ts";
import { ManualEventsSchema, TimelineIndexSchema, TimelineSchema } from "../../shared/schema.ts";
import type { Timeline, TimelineIndex } from "../../shared/types.ts";
import { assetUrl } from "./basePath.ts";

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(assetUrl(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

export async function fetchTimelineIndex(): Promise<TimelineIndex> {
  return TimelineIndexSchema.parse(await getJson("data/timelines/index.json"));
}

export async function fetchTimeline(id: string): Promise<Timeline> {
  const file = `${encodeURIComponent(id)}.json`;
  const timeline = TimelineSchema.parse(await getJson(`data/timelines/${file}`));
  if (!timeline.manualEvents) return timeline;
  const manual = ManualEventsSchema.parse(await getJson(`data/timelines/manual/${file}`));
  return TimelineSchema.parse(mergeManualEvents(timeline, manual));
}
