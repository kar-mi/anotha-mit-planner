# Job skills

These are skill tables for Dawntrail (7.x) at level 100. `index.ts` exposes them:
- `SKILLS_BY_JOB`: each job's own actions plus its role actions.
- `SKILLS_BY_ID`
- `skillsFor(job, level)`
- `JOB_INFO`

Every skill is checked against `SkillSchema` in `shared/schema.ts`, by `bun run validate` and by `tests/jobs.test.ts`.

## Where the numbers come from
Every skill has an `actionId`, the game's Action row id. The values were checked on 2026-12-17 against the 7.x tooltips from [XIVAPI](https://v2.xivapi.com/api/docs).

| Command | What it does |
|---|---|
| `bun run fetch-actions` | Snapshots every skill's Action row (name, level, recast, charges, icon, tooltip text) into `_source/actions.json`. Re-run after a patch, then `git diff` the snapshot. |
| `bun run audit` | Checks the tables against the snapshot. Name, level, recast and charges must match, and every modelled %, shield and duration must appear in the tooltip text. Intentional differences are listed with a reason in `EXPECTED` in `scripts/audit-skills.ts`. Add `--verbose` to print each tooltip. |
| `bun run fetch-icons` | Downloads each skill's 40px icon into `data/icons/<id>.png`. Pass `--force` to refresh. |

GCD shields come from a heal potency and a barrier percentage. For example, Adloquium is a 300-potency heal with a 180% barrier, which gives a 540-potency shield.

## What's modelled
- `mit`: % damage reduction. `damageType` is `all`, `physical` or `magical`. `mitSplit` builds the split skills, such as Feint, Addle, Dark Mind, Dark Missionary and Heart of Light.
- `shield`: either a % of max HP or a heal potency.
  - `hpPct` uses the target's max HP, or the caster's with `hpOf: "caster"` (Divine Veil).
  - Potency is converted with the plan's potency→HP setting for the caster's role: tank or healer/other.
  - `stacks` is for Haima and Panhaima: a broken barrier comes back, up to N more times. Each hit of a multi-hit event is absorbed separately.
- `maxhp`: a % increase to max HP.
- `invuln`: the hit is fully negated.
- `target`: `self`, `party` (enemy debuffs like Reprisal or Addle are modelled this way), or `target` (a single ally, chosen when placing).
- `gcd: true`: a GCD spell (Adloquium, Concitation, Eukrasian Diagnosis/Prognosis II, Neutral Sect Aspected Benefic/Helios Conjunction, Manifestation/Accession). `cooldownSec` is its recast. They're listed separately in the palette.
- **Stacking** (`stackGroup` on an effect):
  - The same effect doesn't stack on one target. Two Reprisals or two Addles count once.
  - Effects in the same group don't stack with each other. For mits, only the strongest counts, and the damage breakdown lists the rest as "doesn't stack". For shields, the newest overwrites the older one.
  - Groups: Troubadour / Tactician / Shield Samba; Kerachole / Taurochole; Scholar's Galvanize / Sage's Eukrasian shields.
- **Role traits:** tanks always have Tank Mastery's 20% (`ROLE_TRAIT_MIT` in `shared/jobs.ts`). It isn't a placeable skill, and the hit breakdown lists it as "(trait)".
- **Conditional effects** (`requiresCasterActive`): Intervention's extra 10% applies only if the Paladin's Rampart or Guardian is active when it's cast.

## Gear: max HP and shield HP per potency
Each value is resolved in this order: the party member's own HP or the plan setting, then the timeline's `defaults`, then the global defaults in `shared/jobs.ts`.

- **Max HP:** taken from The Balance's BiS sets, which xivgear.app computes (`https://api.xivgear.app/fulldata?page=bis|<job>|current`, or `…|ultimate|dmu`). The 7.5x item-level-790 sets, food included, give:
  - tanks 325.0–325.4k
  - melee 226.6–227.6k
  - physical ranged 226.5k
  - casters 205.2k
  - WHM 205.2k

  The defaults are tank 325k, healer 205k, melee 227k, ranged 226k and caster 205k. Dancing Mad syncs to item level 795, above this gear, so it uses the same values.
  FFLogs confirms them: the median `maxHitPoints` per role over 100 Dancing Mad P1 clears is tank 325,133, melee 226,728, ranged 226,458, healer 205,177 and caster 205,207, all within 0.4% of the defaults.
- **Healer potency→HP, about 80:** WHM BiS has MND 6841, DET 2807 and WD 158.
  - Heal per potency = f(HMP) × f(DET) × f(WD) × 1.3 (Maim and Mend II).
    - f(DET) = 1.119
    - f(WD) = (⌊440 × 115 / 1000⌋ + 158) / 100 = 2.08
    - f(HMP) = (⌊c × (MND − 440) / 440⌋ + 100) / 100
  - The level-100 healing coefficient c isn't published. 177 is the level-90 healing/damage ratio (569/1522 ÷ 195/390) times the level-100 damage coefficient 237. That gives ≈ 81.
- **Tank potency→HP, about 50:** the same formula with the tank coefficient (190/237 of the healer one), STR 6795, DET 3146, TEN 676, WD 158, job modifier 105, and no Maim and Mend. That gives ≈ 50.
- **To check against a real shield:** find a Divine Benison (500p) or Galvanize absorb from a log in this gear, and divide the absorbed amount by the potency. Then update `DEFAULT_POTENCY_TO_HP` and the timeline's `defaults`.

## Not modelled (yet)
Assumptions that still need checking against logs are tracked in [docs/open-questions.md](../../docs/open-questions.md).

- **Healing and regens:** Kerachole's regen, Benediction, Liturgy of the Bell, Macrocosmos, Exaltation's heal, and so on. Heal-only skills aren't in the tables.
- **Crit shields:** Catalyze and Differential Diagnosis, plus Zoe, Recitation and other heal-potency buffs.
- **Resource costs:** gauge, Aetherflow, Addersgall and MP (Sheltron, TBN, Sacred Soil, Kerachole…). Each skill's `note` mentions these.
- **Prerequisites:** Divine Caress (Temperance), Sun Sign and Neutral Sect shields (Neutral Sect), Consolation (Seraph), Manifestation/Accession (Seraphism), and cards (draws). They're modelled with the parent's recast, or as freely placeable GCDs, and noted in the skill.
- **Positional skills:** Passage of Arms (behind the Paladin), Sacred Soil and Collective Unconscious (standing in it).
- **Shake It Off:** +2% per buff consumed.
- **Galvanize vs Eukrasian shields:** in game the new shield may fail to apply rather than replace. Here the newest replaces the older one.
- **Tank Tenacity:** about 2% less damage taken at BiS.
- **Shared cooldowns:** Bloodwhetting/Nascent Flash share one, enforced through `cooldownGroup`. Skills in a group must have the same recast and charges, and `tests/jobs.test.ts` checks this. Kerachole and Taurochole no longer share a recast in 7.x. They just don't stack.
