/**
 * Wires the store to the browser: startup from the URL hash / autosaved draft,
 * keeping `#f=<fight>` in the address bar, draft autosave, and reacting to
 * share links pasted into an already-open tab.
 */
import { parseHash, replaceHash } from "../lib/hashRoute.ts";
import { storeDeps, usePlanStore } from "./planStore.ts";

const AUTOSAVE_MS = 400;

/** True if replacing the current plan would lose work that isn't in My plans. */
export function hasUnsavedWork(): boolean {
  const { plan, savedPlan } = usePlanStore.getState();
  return !!plan && plan !== savedPlan && plan.placements.length > 0;
}

export function startPersistence(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false;

  const writeDraft = () => {
    timer = undefined;
    const { plan, savedId, source } = usePlanStore.getState();
    if (!plan) return;
    try {
      storeDeps.storage.saveDraft({ plan, savedId, source });
    } catch (err) {
      usePlanStore.getState().setNotice({ variant: "warning", title: "Autosave failed", lines: [String(err)] });
    }
  };
  const flush = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      writeDraft();
    }
  };

  const unsubscribe = usePlanStore.subscribe((s, prev) => {
    if (!started) return;
    if (s.timeline && s.timeline.id !== prev.timeline?.id) replaceHash({ fight: s.timeline.id });
    if (s.plan !== prev.plan || s.savedId !== prev.savedId || s.source !== prev.source) {
      clearTimeout(timer);
      timer = setTimeout(writeDraft, AUTOSAVE_MS);
    }
  });

  const onHashChange = () => {
    const route = parseHash(location.hash);
    const s = usePlanStore.getState();
    if (route.share) {
      if (hasUnsavedWork() && !confirm("Open the shared plan? Your current plan has changes that aren't saved to My plans.")) {
        if (s.timeline) replaceHash({ fight: s.timeline.id });
        return;
      }
      void s.openShareCode(route.share).then(() => {
        const t = usePlanStore.getState().timeline;
        if (t) replaceHash({ fight: t.id });
      });
    } else if (route.fight && route.fight !== s.timeline?.id) {
      if (hasUnsavedWork() && !confirm("Switch fights? Your current plan has changes that aren't saved to My plans.")) {
        if (s.timeline) replaceHash({ fight: s.timeline.id });
        return;
      }
      void s.selectFight(route.fight);
    }
  };

  const route = parseHash(location.hash);
  void usePlanStore
    .getState()
    .init({ shareCode: route.share, fightId: route.fight })
    .finally(() => {
      started = true;
      const t = usePlanStore.getState().timeline;
      if (t) replaceHash({ fight: t.id });
      writeDraft();
    });

  window.addEventListener("hashchange", onHashChange);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", flush);
  return () => {
    flush();
    unsubscribe();
    window.removeEventListener("hashchange", onHashChange);
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", flush);
  };
}
