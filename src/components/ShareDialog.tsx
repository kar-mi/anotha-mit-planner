import { useEffect, useRef, useState } from "react";
import { Banner, Button, Dialog, Spinner, Stack, Text, TextInput } from "@primer/react";
import { CheckIcon, CopyIcon, DownloadIcon } from "@primer/octicons-react";
import { encodePlan, LONG_URL_CHARS } from "../../shared/share.ts";
import { shareUrl } from "../lib/hashRoute.ts";
import { exportCurrentPlan } from "../lib/planIO.ts";
import { usePlanStore } from "../state/planStore.ts";

interface Props {
  onClose: () => void;
}

export function ShareDialog({ onClose }: Props) {
  const plan = usePlanStore((s) => s.plan);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!plan) return;
    let cancelled = false;
    encodePlan(plan)
      .then((code) => !cancelled && setUrl(shareUrl(code)))
      .catch((err) => !cancelled && setError(String(err)));
    return () => {
      cancelled = true;
    };
  }, [plan]);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (permissions, insecure context): select it for manual copy.
      inputRef.current?.select();
    }
  };

  return (
    <Dialog title="Share plan" onClose={onClose} width="large" footerButtons={[{ content: "Done", onClick: onClose }]}>
      <Stack gap="normal">
        <Text as="p" size="small" className="fgColor-muted">
          The link contains the whole plan, so anyone with it sees this exact version. Changes you make later aren't
          reflected; share again to send an update.
        </Text>
        {error && <Banner variant="critical" title="Couldn't create a link" description={error} />}
        {!url && !error && <Spinner size="small" />}
        {url && (
          <Stack gap="condensed">
            <Text as="label" htmlFor="share-url" weight="semibold">
              Link
            </Text>
            <div style={{ display: "flex", gap: "var(--stack-gap-condensed)" }}>
              <TextInput
                id="share-url"
                ref={inputRef}
                value={url}
                readOnly
                monospace
                className="flex-fill"
                onFocus={(e) => e.target.select()}
                aria-describedby="share-len"
              />
              <Button leadingVisual={copied ? CheckIcon : CopyIcon} variant="primary" onClick={() => void copy()}>
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <Text id="share-len" size="small" className="fgColor-muted">
              {url.length.toLocaleString()} characters · {plan?.placements.length ?? 0} skills
            </Text>
          </Stack>
        )}
        {url && url.length > LONG_URL_CHARS && (
          <Banner
            variant="warning"
            title="This link is long"
            description="Some chat apps cut off long links. If it doesn't open for the other person, send a plan file instead."
          />
        )}
        <Stack direction="horizontal" gap="condensed" align="center">
          <Button leadingVisual={DownloadIcon} onClick={exportCurrentPlan}>
            Download plan file
          </Button>
          <Text size="small" className="fgColor-muted">
            They can open it with Import in the plan menu.
          </Text>
        </Stack>
      </Stack>
    </Dialog>
  );
}
