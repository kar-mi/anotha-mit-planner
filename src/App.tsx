import { useEffect, useState } from "react";
import { Banner, Heading, PageLayout, Stack, Text } from "@primer/react";
import { TimelineIndexSchema } from "../shared/schema.ts";
import type { TimelineIndex } from "../shared/types.ts";
import { assetUrl } from "./lib/basePath.ts";

export function App() {
  const [index, setIndex] = useState<TimelineIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(assetUrl("data/timelines/index.json"))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => setIndex(TimelineIndexSchema.parse(json)))
      .catch((err: unknown) => setError(String(err)));
  }, []);

  return (
    <PageLayout>
      <PageLayout.Header>
        <Heading as="h1">Mitigation Planner</Heading>
      </PageLayout.Header>
      <PageLayout.Content>
        <Stack gap="normal">
          <Text as="p">Plan raid mitigation cooldowns against fight timelines.</Text>
          {error && <Banner variant="critical" title="Could not load timelines" description={error} />}
          {index && index.categories.length === 0 && <Text as="p">No timelines yet.</Text>}
          {index?.categories.map((cat) => (
            <section key={cat.id}>
              <Heading as="h2" variant="small">
                {cat.name}
              </Heading>
              <ul>
                {cat.timelines.map((t) => (
                  <li key={t.id}>{t.name}</li>
                ))}
              </ul>
            </section>
          ))}
        </Stack>
      </PageLayout.Content>
    </PageLayout>
  );
}
