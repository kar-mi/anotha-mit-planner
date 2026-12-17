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
  "durationSec": 189,                // enrage / end of the timeline
  "source": { "logs": 30, "encounterId": 1085, "generatedFrom": "...", "generatedAt": "2026-12-16" },
  "phases": [{ "name": "P2", "startSec": 190 }],   // optional
  "defaults": {                      // optional gear assumptions for this fight (e.g. ilvl sync)
    "source": "ilvl sync 795; 7.5x BiS via xivgear.app",
    "maxHp": { "tank": 325000, "healer": 205000 },   // per role; missing roles use shared/jobs.ts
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
      "unmitigatedDamage": 250000,   // per target per hit; median FFLogs unmitigatedAmount (optional)
      "hits": 1,                     // optional multi-hit count
      "note": "...",                 // optional
      "placeholder": true            // optional: damage fields are stand-ins, not real data
    }
  ]
}
```

## Importing from raid_analyzer
`phaseTimeline.ts` output (`out/<slug>-p<N>.json`) converts with:

```sh
bun run import-timeline <path/to/out/dancing-mad-p1.json> \
  --id dancing-mad-p1 --name "Dancing Mad (P1)" --boss Kefka \
  --category dawntrail-ultimate --category-name "Dawntrail Ultimate"
```

How the import works:
- Casts seen in fewer than half the logs are dropped (`--min-presence`).
- Same-named casts within 1.5 s are merged into one event (`--merge-window`), and their variant ids go into `note`.
- The analyzer only provides times and names, so every new event starts as `kind: "info"`, `targets: "none"`. Fill in `kind`, `damageType`, `targets`, `unmitigatedDamage` and `hits` by hand.
- Re-running the import keeps those annotations for any event whose `id` is unchanged, as well as `notes` and `defaults`.

## ⚠ Placeholder damage (needs updating)
`--placeholder-damage <n>` fills every event that has no damage data with stand-in values: `kind: "raidwide"`, `targets: "party"`, `damageType: "magical"`, `unmitigatedDamage: <n>`, and **`placeholder: true`**. The importer also adds a `TODO` entry to the timeline's `notes`.

These values exist only so the damage calculation and UI can be built. **They are not real fight data.** `bun run validate` warns about every timeline that still has placeholders, and the app labels those hits as placeholders.

To fix an event:
1. Set its real `kind`, `targets`, `damageType` and `unmitigatedDamage`. Get the damage from the median FFLogs `unmitigatedAmount`, either by extending raid_analyzer `phaseTimeline.ts` or reading logs by hand.
2. Delete `"placeholder": true`. Re-imports keep these edits.
3. Once no placeholders are left, remove the `TODO` note.

Currently using placeholders: `dancing-mad-p1.json` (all 47 events, 100,000 magical each).
