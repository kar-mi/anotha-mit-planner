import type { PhaseCast } from "../phaseImport.ts";
import type { Log } from "./cache.ts";
import { distribution, median, push, timeClusters } from "./stats.ts";

/** The same ability cast again more than this many seconds later is a separate row. */
const CAST_GAP_SEC = 1.5;

export interface CastRow extends PhaseCast {
  /** Casts in one log -> number of logs. */
  castsPerLog: Record<number, number>;
}

/** Enemy casts, one row per ability + source + moment in the fight. `begincast` events are ignored. */
export function aggregateCasts(logs: Log[], names: ReadonlyMap<number, string>): CastRow[] {
  const byKey = new Map<string, { log: Log; tRel: number; abilityGameID: number; sourceName: string }[]>();
  for (const log of logs) {
    const actorName = new Map(log.fight.actors.map((a) => [a.id, a.name]));
    for (const e of log.streams.casts.flatMap((p) => p.data)) {
      if (e.type !== "cast" || e.abilityGameID === undefined) continue;
      const sourceName = actorName.get(e.sourceID ?? NaN) ?? `actor#${e.sourceID ?? "?"}`;
      push(byKey, `${e.abilityGameID}\t${sourceName}`, {
        log, abilityGameID: e.abilityGameID, sourceName, tRel: (e.timestamp - log.fight.phaseStart) / 1000,
      });
    }
  }

  const rows: CastRow[] = [];
  for (const samples of byKey.values()) {
    samples.sort((a, b) => a.tRel - b.tRel);
    for (const cluster of timeClusters(samples, CAST_GAP_SEC)) {
      const { abilityGameID, sourceName } = cluster[0]!;
      const perLog = new Map<Log, number>();
      for (const s of cluster) perLog.set(s.log, (perLog.get(s.log) ?? 0) + 1);
      rows.push({
        tRel: median(cluster.map((s) => s.tRel)),
        min: cluster[0]!.tRel,
        max: cluster.at(-1)!.tRel,
        abilityGameID,
        abilityName: names.get(abilityGameID) ?? `ability#${abilityGameID}`,
        sourceName,
        logsPresent: perLog.size,
        castsPerLog: distribution([...perLog.values()]),
      });
    }
  }
  return rows.sort((a, b) => a.tRel - b.tRel);
}
