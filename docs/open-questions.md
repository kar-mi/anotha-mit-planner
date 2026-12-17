# Open questions

Assumptions in the damage model that haven't been checked against real data yet. Each entry says what the app assumes now, why it matters, and how to settle it. When one is settled, update the code or data and move it to **Settled** with the answer.

## Is FFLogs' `unmitigatedAmount` before Tank Mastery?
**Assumed now:** yes. Tanks always get Tank Mastery's 20% reduction on top of a timeline's `unmitigatedDamage` (`ROLE_TRAIT_MIT` in `shared/jobs.ts`). The hit breakdown lists it as "Tank Mastery 20% (trait)".

**Why it matters:** if FFLogs already strips the trait out of `unmitigatedAmount`, tankbusters are counted 20% too low. Dancing Mad's Revolting Ruin III is about 980k.

**How to check:** in the same logs, compare `unmitigatedAmount` on tanks with non-tanks for one raidwide, such as Light of Judgment.
- About equal: the value is before the trait, which is the current model.
- Tanks about 80% of the others: the trait is already included. Remove the tank entry from `ROLE_TRAIT_MIT`, or scale tank damage.

## Shield HP per potency
**Assumed now:**
- Healers: about 80 HP per potency.
- Tanks: about 50 HP per potency.

These come from the heal formula with 7.5x BiS stats (see [data/jobs/README.md](../data/jobs/README.md)). The level-100 healing coefficient isn't published, so it was taken from level 90.

**Why it matters:** every potency shield scales with these. That covers Divine Benison, Galvanize, Eukrasian shields, Holos, Haima, Guardian and Bloodwhetting.

**How to check:** in logs from that gear, find what a known shield absorbs at full size. Take a Divine Benison (500p) that broke, or a non-crit Adloquium Galvanize (540p). Divide the full shield size (absorbed amount when it breaks) by the potency. Do the same for a tank shield, such as Bloodwhetting's Stem the Tide (400p). Then update `DEFAULT_POTENCY_TO_HP` and the timeline's `defaults`.

## Galvanize and Eukrasian shields: replace or fail?
**Assumed now:** they share one stack group, and the newest shield replaces the older one.

**Why it matters:** the tooltips say the effects "cannot be stacked". In game, the second shield may simply fail to apply. That would make, for example, Eukrasian Prognosis over Galvanize worth nothing, instead of replacing it.

**How to check:** in a log, look for a Sage shield cast on players who already have Galvanize, and see which status remains.

## Haima / Panhaima: 5 or 6 barriers?
**Assumed now:** the first barrier plus 5 refreshes (`stacks: 5`), which is 6 barriers. This follows the tooltip wording: "Grants 5 stacks… when the barrier is completely absorbed, a stack is consumed and a new barrier is applied".

**How to check:** in a log, count how many times the barrier status is reapplied before the stacks run out.

## Whose max HP do Shake It Off and Improvised Finish use?
**Assumed now:** the target's ("15% of maximum HP"). Divine Veil uses the caster's max HP, as its tooltip says ("your maximum HP").

**How to check:** in a log, compare the shield sizes on a tank and on a DPS from the same cast.

## Not modelled, possibly worth adding
- **Tank Tenacity:** at BiS, Tenacity reduces tanks' damage taken by about 2%.
- **Crit shields:** Catalyze and Differential Diagnosis double the shield on a crit, and Recitation guarantees one.
- **Heals and regens:** they need HP carried between events.

## Settled
- **Max HP per role:** the FFLogs medians over 100 Dancing Mad clears agree with the BiS-based defaults within 0.4% (see [timeline-data.md](timeline-data.md)).
- **Tank Mastery value:** 20% for all four tanks from level 1. This is from the game's trait text (XIVAPI Trait 317–320).
