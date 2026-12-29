# Timeline data

Fight timelines live in `data/timelines/`. Their JSON format is described in [data/timelines/README.md](../data/timelines/README.md). This page covers where the numbers come from and how to update them.

## Where the data comes from
Every timeline is built from [FFLogs](https://www.fflogs.com) reports of the **top 100 speed-ranked clears** of the encounter (FFLogs `fightRankings`, metric speed), unless the timeline's section below says otherwise. Times are measured from the start of the phase, using FFLogs' phase transitions.

**Events (casts):**
- These come from the boss's `cast` events. The time is the median across logs.
- Casts seen in fewer than half the logs are dropped.
- Same-named casts within 1.5 s are one event. Mirrored or alternate versions are listed as `variants:` in `note`.

**Damage:** this comes from the players' damage-taken events (`damage`, not `calculateddamage`). Boss auto-attacks are left out, and so is FFLogs' combined-DoTs entry (ability 500000), which repeats the other DoT ticks.
- `unmitigatedDamage` is the median `unmitigatedAmount` for each hit on each target, as a **healer or caster** takes it. This is the damage before mitigation and shields. Other roles are converted with the [role multipliers](#damage-by-role) first.
  - A hit fully absorbed by a shield has no `unmitigatedAmount`, so it is skipped.
  - So are hits taken under a vulnerability debuff (`multiplier` above 1).
- `tankUnmitigatedDamage` is the median for tanks only, on events that hit tanks and others. On tank-only events, `unmitigatedDamage` is the tank median instead.
- **DoTs:** when several DoTs tick on a player at the same moment, FFLogs splits the total evenly between them, whatever each one really did. Only ticks that landed alone are measured.
- `ignoresMitigation` marks fixed-damage DoTs. FFLogs always divides by the active mitigation, so these land for a steady amount while their `unmitigatedAmount` spreads out.
- `damageType` comes from the ability's FFLogs damage type: 128 is physical, 1024 is magical, 32 is darkness/unaspected.
- `hits` is the most common number of hits each target takes from one use of the ability.
- `kind` and `targets` come from who got hit:
  - 7 or more players (all 4 in a 4-player fight) → `raidwide` / `party`.
  - Tanks only → `tankbuster`. It is `mt` or `ot` when that tank took it in at least 70% of logs, and `tanks` otherwise. The MT is the tank that took the most boss auto-attacks in that log.
  - 2–6 players of mixed roles → `stack` / `party`.
  - One non-tank → `spread` / `random`.
  - Mostly 0-damage hits, which only hurt players who failed a gaze or similar check → `info` / `none`.

### Damage by role
FFLogs' `unmitigatedAmount` already has armor and traits such as Tank Mastery taken off, so each role shows a different amount for the same hit. No gear calculation is needed: the logs already include it. The same rules apply to every fight:
- **Healers and casters are the base (1).** They take the same amount.
- **`defaults.damageTaken`** in the timeline has a multiplier for the other roles, for each damage type. `bun run analyze` measures it and `import-damage` writes it.
- **Tanks use an event's `tankUnmitigatedDamage` if it has one,** and the tank multiplier if not. Some hits treat tanks differently, such as Spinelash, which does about 5 times as much to them.
- Fixed damage and darkness damage aren't scaled.

| | tank | melee | physical ranged |
|---|---:|---:|---:|
| Dancing Mad P1, magical | 0.654 | 1.079 | 1.089 |
| The Final Verse (Quantum 40), magical | 0.746 | 1.038 | 1.032 |
| The Final Verse (Quantum 40), physical | – | 0.953 | 0.974 |

**How they are measured:** only hits that land on the whole party at once count. Each player's amount is divided by the healer and caster average. Each ability's median counts once, and the multiplier is the median over abilities. A tank multiplier needs at least 3 abilities; without one, tanks take the base value. Quantum 40's physical row comes from Spinelash alone.

**Gear:** the multipliers describe the gear in the logs used. That is exact enough for synced or fixed-stat fights. In a fight without a sync, a less geared party takes more; analyze newer logs to update it.

**By hand:** when you write an event yourself, use what a healer or caster takes. FFLogs gives DoTs no damage type, so the analyzer doesn't convert them; use the healer and caster values in the summary's `byRole`.

**Matching damage to events:**
- Damage is matched to events by ability id (including the variant ids) first, then by name, within −3 s to +15 s of the cast.
- A match must appear in at least half the logs, so avoidable AoEs that clipped a few players don't count as damage.
- Events with no measurable damage are `kind: "info"`, `targets: "none"`, and drop out of the damage table.

## Adding a fight
**Set up FFLogs access (once):**
1. Create an API client at <https://www.fflogs.com/api/clients/>. The redirect URL isn't used, and "Public Client" must stay unticked.
2. Copy `.env.example` to `.env` in the main checkout and fill in the client id and secret. Git ignores `.env`; never commit it.

Git worktrees use the main checkout's `.env` automatically. A `.env` in the worktree itself takes priority.

**Analyze a phase:**
```sh
bun run analyze --raid "dancing mad" --phase 1
```
This writes a cast summary and a damage summary to `.fflogs/out/`, then prints the import commands from the next section to run on them.

- If the name matches several encounters, pass `--encounter <id>` instead. The error lists the ids.
- `--phase 0` covers the whole fight, for encounters without FFLogs phases.
- `--logs 8` is a cheap first try. Use the default 100 for real data.
- `--join-dots` makes one row per DoT application instead of one per tick.
- `--difficulty` and `--page` choose which rankings to use.
- For a 4-player fight, pass `--party-size 4` to import-timeline.

**API cost:** FFLogs allows a limited number of points an hour (usually 3,600). A new log costs about 6, or more for a whole fight, and the script stops before fetching if there aren't enough left. Fetched logs are cached in `.fflogs/cache/`, so re-runs and interrupted runs don't pay twice. The cache can be deleted at any time.

## Updating a timeline
```sh
bun run import-timeline <casts.json> --id dancing-mad-p1 --name "Dancing Mad (P1)" --boss Kefka \
  --category dawntrail-ultimate --category-name "Dawntrail Ultimate"
bun run import-damage <damage.json> --id dancing-mad-p1 [--dry-run] [--overwrite]
```

Hand edits are safe:
- `import-timeline` keeps `kind`, `targets`, `damageType`, the damage values, `ignoresMitigation`, `hits` and `note` for any event whose `id` is unchanged, as well as the timeline's `notes`, `defaults` and `phases`.
- `import-damage` only changes events that are placeholders or have no damage yet, unless you pass `--overwrite`. It always updates `defaults.damageTaken`, and warns if that changed while older damage was kept; use `--overwrite` then, and redo any hand edits.
- So you can correct a `kind` or `targets` by hand and re-run either one.
- Events you make yourself go in `manual/<id>.json` (see below). Any in the main file are dropped, with a warning listing their ids.

`--exclude <id,id,...>` on import-timeline leaves out abilities such as auto-attacks and repeated ground AoEs.

`import-damage` also prints common damage that matched no event (add those by hand) and low-confidence `kind`/`targets` guesses.

## Hand-made events
Events the cast data can't give (DoTs, random or rare mechanics, an enrage) go in `data/timelines/manual/<id>.json`. Set `"manualEvents": true` in the main timeline, and the planner merges the two when the fight loads. Importing never touches the manual file.

**Always list a random mechanic**, even at 50/50, and use the worst damage it can do. A plan has to work whichever version you get. Put the odds in the event's `note`.

## Phase markers
`phases` (a name and a start time each) is written by hand. The timeline draws a label in the ruler and a line through the lanes at each start. Leave it out for a single-phase timeline.

## Placeholder damage
`--placeholder-damage <n>` (on import-timeline) fills events that have no damage with stand-in values: `raidwide`, `party`, `magical`, `<n>`, and **`placeholder: true`**. **These are not real fight data.** `bun run validate` warns about them and the app shows a banner. Replace them with `import-damage` or by hand.

No timeline currently uses placeholders.

## The Final Verse (Quantum 40)
FFLogs lists this fight as "Eminent Grief" (encounter 4548). Difficulty 101 is Quantum 40: the boss had the same max HP (19,313,403) in every log sampled. Difficulty 100 covers the lower quantum levels.

- **Clears used:** 100 from speed ranks 401–500. The fastest clears end before the last boss cast at about 9:02.
- **Hand-made events:** the DoTs, Chains of Condemnation, Self-Destruct, Hellish Torment and the enrage are in `data/timelines/manual/final-verse-q40.json`.
- **Edited in the main file:** Hellish Earth, which is two abilities (one for the tank, one for everyone else), and some notes.
- **Poison:** the first two applications use the third one's value, because they always tick together with other DoTs.
- **Chains of Condemnation** is random: it appears in about half of clears at each of its four spots.
- **Self-Destruct** happens 3 times in 54% of clears, 4 times in 43% and 5 times in 3%. Each is about 125k, 175k or 225k on a healer or caster, depending on the kill order. Slots 1–4 use the worst value seen in that slot; the rare fifth (about 125k at 6:38) isn't listed.
- **Hellish Torment** (about 530k, 365k on tanks) is cast at about 2:53 if an Arcane Font is still up, or early if the tank dies. None of the 100 clears had it. The values come from 5 casts in other reports. The clears at speed ranks 1 and 3 took it and survived with 50–64% mitigation plus shields.
- **Enrage:** Hellish Earth at about 9:20, for 10 million. It comes from [two pulls that reached it](https://www.fflogs.com/reports/2zdXMxL6bc1KHhaY) (fights 22 and 23).
- **Left out:** auto-attacks, Dark Vengeance (about 500 every 3 s) and avoidable ground AoEs.
- **Max HP:** the same in every clear, because Pilgrim's Traverse gear sets the stats: tank 274.7k, healer 173.2k, melee 191.4k, physical ranged 191.2k, caster 173.3k.
- **Shield HP per potency:** measured from shield sizes. Eukrasian Prognosis II, Concitation and Holos all give 67–68 for healers. Stem the Tide gives about 52 for tanks.

## Reference: Dancing Mad max HP by role
From the same 100 FFLogs clears (P1, 2026-12-17). Each player's most common `maxHitPoints` during the phase, then the median for each role. These agree within 0.4% with the app's defaults (`DEFAULT_MAX_HP` in `shared/jobs.ts` and the timeline's `defaults`: tank 325k, melee 227k, ranged 226k, healer 205k, caster 205k), which come from the 7.5x BiS sets. See [data/jobs/README.md](../data/jobs/README.md).

| role | median max HP | jobs |
|---|---:|---|
| tank | 325,133 | PLD / DRK / GNB 325,133, WAR 325,333 |
| melee | 226,728 | DRG / RPR ~227,550, MNK / SAM / VPR / NIN ~226,650 |
| ranged | 226,458 | BRD / DNC / MCH ~226,460 |
| healer | 205,177 | WHM / SCH / AST / SGE ~205,180 |
| caster | 205,207 | BLM / SMN / RDM / PCT ~205,210 |
