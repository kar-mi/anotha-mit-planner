import { Component, type ErrorInfo, type ReactNode } from "react";
import { Banner, Button, Stack } from "@primer/react";
import { STORAGE_KEYS } from "../lib/storage.ts";

interface State {
  error: Error | null;
}

/**
 * Last-resort fallback. The autosaved draft is reloaded on every visit, so a plan
 * that crashes rendering would otherwise break the app permanently; offer to drop it.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled UI error", error, info.componentStack);
  }

  private discardDraft = () => {
    try {
      localStorage.removeItem(STORAGE_KEYS.draft);
    } catch {
      // ignore
    }
    location.hash = "";
    location.reload();
  };

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ maxWidth: 720, margin: "var(--base-size-48) auto", padding: "0 var(--base-size-16)" }}>
        <Stack gap="normal">
          <Banner
            variant="critical"
            title="The planner hit an unexpected error"
            description={`${this.state.error.message}. Your saved plans are not affected.`}
          />
          <Stack direction="horizontal" gap="condensed">
            <Button variant="primary" onClick={() => location.reload()}>
              Reload
            </Button>
            <Button variant="danger" onClick={this.discardDraft}>
              Discard the unsaved draft and reload
            </Button>
          </Stack>
        </Stack>
      </div>
    );
  }
}
