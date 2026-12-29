# Open questions

Assumptions in the damage model that haven't been checked against real data yet. Each entry says what the app assumes now, why it matters, and how to settle it. When one is settled, update the code or data and move it to **Settled** with the answer.

## Shield HP per potency
**Assumed now:**
- Healers: about 80 HP per potency.
- Tanks: about 50 HP per potency.

This covers fights without measured values. The Final Verse (Quantum 40) uses measured ones: 68 and 52.

**A first look at Dancing Mad logs suggests both are too low:** about 84–87 for healers (Eukrasian Prognosis II, Holos) and 65–72 for tanks (Stem the Tide). That was 25 clears, without separating out healing buffs, so nothing has been changed yet.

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

## Whose max HP does Improvised Finish use?
**Assumed now:** the target's, like Shake It Off.

**How to check:** in a log, compare the shield sizes on a tank and on a DPS from the same cast.

## TODO: healing, regen and shield events
The planner treats every hit as if everyone starts at full HP. To plan recovery between hits, it needs:
- **HP carried from one event to the next,** instead of resetting to full.
- **Heals:** instant healing on the timeline (Lustrate, Druochole, Tetragrammaton), with a potency-to-HP value for healing.
- **Regens:** healing per tick over a duration (Medica III, Physis II, Kerachole's regen), landing between boss DoT ticks.
- **Shield events:** skill shields already work and carry over between hits. Still to add: shields as their own events alongside heals and regens, including crit shields (below).

**Why it matters:** DoTs are shown as one lump of damage, so many Quantum 40 DoTs look lethal when normal healing covers them.

## Not modelled, possibly worth adding
- **Tank Tenacity:** at BiS, Tenacity reduces tanks' damage taken by about 2%.
- **Crit shields:** Catalyze and Differential Diagnosis double the shield on a crit, and Recitation guarantees one.

## Settled
- **Max HP per role:** the FFLogs medians over 100 Dancing Mad clears agree with the BiS-based defaults within 0.4% (see [timeline-data.md](timeline-data.md)).
- **Tank Mastery:** already included in FFLogs' `unmitigatedAmount`, so the planner doesn't apply it. On the same hit, FFLogs gives a tank and a DPS the same `multiplier`, and tanks show about 65% (Dancing Mad P1) to 75% (Quantum 40) of what a healer takes. Every fight stores its own [role multipliers](timeline-data.md#damage-by-role).
- **Shake It Off** uses the target's max HP: its shields in Quantum 40 logs are 15% of each role's max HP. **Divine Veil** uses the caster's: 10% of the Paladin's on everyone.
