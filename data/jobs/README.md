# Job skills

These are skill tables for Dawntrail (7.x) at level 100. `index.ts` exposes them:
- `SKILLS_BY_JOB`: each job's own actions plus its role actions.
- `SKILLS_BY_ID`
- `skillsFor(job, level)`
- `JOB_INFO`

Every skill is checked against `SkillSchema` in `shared/schema.ts`, by `bun run validate` and by `tests/jobs.test.ts`.

## What's modelled
- `mit`: % damage reduction. `damageType` is `all`, `physical` or `magical`.
- `shield`: either a % of max HP (`hpPct`, with `hpOf: "caster"` for e.g. Divine Veil) or a heal potency. Potency is converted with the plan's `shieldPotencyToHp` setting.
- `maxhp`: a % increase to max HP.
- `invuln`: the hit is fully negated.
- `target`: `self`, `party` (enemy debuffs like Reprisal or Addle are modelled this way), or `target` (a single ally, chosen when placing).

## Not modelled (yet)
- **Healing and regens:** Kerachole's regen, Benediction, etc.
- **GCD shields:** Succor/Concitation, Eukrasian Prognosis, Adloquium, etc. Shield healers will look under-mitigated until these are added.
- **Resource costs:** gauge, Aetherflow, Addersgall and MP (Sheltron, TBN, Sacred Soil, Kerachole…). Each skill's `note` mentions these.
- **Stacking rules:** Troubadour, Tactician and Shield Samba don't stack with each other. This isn't enforced yet.
- **Bonuses and scaling:** Intervention's Rampart bonus, Shake It Off's per-buff bonus, and Panhaima/Haima stack refreshes are simplified.
- **Shared cooldowns:** Bloodwhetting/Nascent Flash share a cooldown, and this is enforced through `cooldownGroup`. Kerachole/Taurochole share one too, but that isn't enforced because their cooldowns differ.

The values were written from game knowledge and haven't been checked against a patch-note source. Check them against the in-game tooltips before relying on exact numbers.
