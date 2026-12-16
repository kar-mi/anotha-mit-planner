import { useEffect, useState } from "react";
import { Banner, Heading, PageLayout, Stack, Text } from "@primer/react";
import { assetUrl } from "./lib/basePath.ts";

interface TimelineIndex {
  categories: { id: string; name: string; timelines: { id: string; name: string }[] }[];
}

export function App() {
  const [index, setIndex] = useState<TimelineIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(assetUrl("data/timelines/index.json"))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<TimelineIndex>;
      })
      .then(setIndex)
      .catch((err: unknown) => setError(String(err)));
  }, []);

  const fightCount = index?.categories.reduce((n, c) => n + c.timelines.length, 0) ?? 0;

  return (
    <PageLayout>
      <PageLayout.Header>
        <Heading as="h1">Mitigation Planner</Heading>
      </PageLayout.Header>
      <PageLayout.Content>
        <Stack gap="normal">
          <Text as="p">Plan raid mitigation cooldowns against fight timelines.</Text>
          {error && (
            <Banner variant="critical" title="Could not load timelines" description={error} hideTitle={false} />
          )}
          {index && (
            <Text as="p">
              {fightCount === 0 ? "No timelines yet." : `${fightCount} timelines available.`}
            </Text>
          )}
        </Stack>
      </PageLayout.Content>
    </PageLayout>
  );
}
