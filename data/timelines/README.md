# Timelines

Static fight timelines. Each `<id>.json` is validated against `TimelineSchema` in `shared/schema.ts`, and must be listed in `index.json` under its `category`. Run `bun run validate`; CI runs it too.

## Format
```jsonc
{
  "id": "dancing-mad-p1",            // lowercase-kebab, equals the filename
  "name": "Dancing Mad (P1)",
  "boss": "Kefka",
  "category": "dawntrail-ultimate",  // must match the index.json category
  "level": 100,                      // gates which skills/levels are available
  "partySize": 8,                    // optional: 4 or 8 (default 8)
  "durationSec": 189,                // enrage / end of the timeline
  "manualEvents": true,              // optional: more events are in manual/<id>.json
  "source": { "logs": 30, "encounterId": 1085, "generatedFrom": "...", "generatedAt": "2026-12-16" },
  "phases": [{ "name": "P2", "startSec": 190 }],   // optional
  "defaults": {                      // optional gear assumptions for this fight (e.g. ilvl sync)
    "source": "ilvl sync 795; 7.5x BiS via xivgear.app",
    "maxHp": { "tank": 325000, "healer": 205000 },   // per role; missing roles use shared/jobs.ts
    "damageTaken": {                 // relative to healers and casters; written by import-damage
      "magical": { "tank": 0.654, "melee": 1.079, "ranged": 1.089 }
    },
    "shieldPotencyToHp": 80,         // healer potency shields -> HP
    "tankPotencyToHp": 50            // tank potency shields -> HP
  },
  "notes": ["TODO: ..."],            // optional maintainer notes
  "events": [                        // sorted by tSec, unique ids
    {
      "id": "revolting-ruin-iii-1",  // stable: <slug(name)>-<occurrence>
      "tSec": 16.2,                  // seconds from pull (or phase start)
      "name": "Revolting Ruin III",
      "abilityId": 50179,
      "kind": "tankbuster",          // raidwide | tankbuster | shared-tb | stack | spread | dot | enrage | info
      "damageType": "magical",       // physical | magical | darkness (optional until known)
      "targets": "mt",               // party | mt | ot | tanks | random | none
      "unmitigatedDamage": 250000,   // per hit, on a healer or caster (on the tank if only tanks are hit); optional
      "tankUnmitigatedDamage": 180000, // optional: tanks' value, when tanks and others are both hit
      "ignoresMitigation": true,     // optional: fixed damage (some DoTs)
      "hits": 1,                     // optional multi-hit count
      "note": "...",                 // optional
      "placeholder": true            // optional: damage fields are stand-ins, not real data
    }
  ]
}
```

## Hand-made events
`manual/<id>.json` holds events that don't come from cast data. It has `id`, `events` (same format), and optional `notes` and `durationSec` (if they run past the main timeline's end). See [docs/timeline-data.md](../../docs/timeline-data.md#hand-made-events).

## Data source
How timelines are built from FFLogs, how to update them, and placeholder damage: see [docs/timeline-data.md](../../docs/timeline-data.md).
