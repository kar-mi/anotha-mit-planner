/** Minimal FFLogs v2 GraphQL client. Needs FFLOGS_CLIENT_ID / FFLOGS_CLIENT_SECRET (see docs/timeline-data.md). */
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";

export interface Actor { id: number; name: string; type: string; subType: string }
export interface FightTarget { code: string; fightID: number }
export interface Encounter { encounterId: number; name: string }
export interface AbilityInfo { gameID: number; name: string; type: number }
export interface Fight {
  actors: Actor[];
  startTime: number;
  endTime: number;
  phaseTransitions: { id: number; startTime: number }[];
}

/**
 * Bun loads `.env` from the current checkout. In a git worktree without its own,
 * fall back to the main checkout's, so one file serves every worktree.
 */
async function credentials(): Promise<{ id: string; secret: string }> {
  let env: Record<string, string | undefined> = Bun.env;
  if (!env.FFLOGS_CLIENT_ID || !env.FFLOGS_CLIENT_SECRET) {
    const git = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: import.meta.dir });
    const file = Bun.file(join(dirname(git.stdout.toString().trim()), ".env"));
    if (git.success && (await file.exists())) env = parseEnv(await file.text());
  }
  const { FFLOGS_CLIENT_ID: id, FFLOGS_CLIENT_SECRET: secret } = env;
  if (!id || !secret) {
    throw new Error("Set FFLOGS_CLIENT_ID and FFLOGS_CLIENT_SECRET in .env, here or in the main checkout (see .env.example).");
  }
  return { id, secret };
}

export async function getAccessToken(): Promise<string> {
  const { id, secret } = await credentials();
  const res = await fetch("https://www.fflogs.com/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  // Never print the response body: it can hold a token.
  const body = (await res.json().catch(() => ({}))) as { access_token?: string };
  if (!res.ok || !body.access_token) throw new Error(`FFLogs auth failed (HTTP ${res.status}). Check the credentials in .env.`);
  return body.access_token;
}

export async function gql(token: string, query: string, variables: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch("https://www.fflogs.com/api/v2/client", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const text = await res.text();
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    // Outages and throttling come back as HTML.
    throw new Error(`FFLogs returned non-JSON (HTTP ${res.status}); try again later. Fetched logs are cached.`);
  }
  if (body.errors) throw new Error(`FFLogs GraphQL error: ${JSON.stringify(body.errors)}`);
  if (!body.data) throw new Error(`FFLogs returned no data (HTTP ${res.status}).`);
  return body.data;
}

export async function rateLimit(token: string): Promise<{ limitPerHour: number; pointsSpentThisHour: number; pointsResetIn: number }> {
  return (await gql(token, `query { rateLimitData { limitPerHour pointsSpentThisHour pointsResetIn } }`)).rateLimitData;
}

export async function findEncounter(token: string, by: { raid?: string; encounterId?: number }): Promise<Encounter> {
  if (by.encounterId !== undefined) {
    const data = await gql(token, `query($id: Int!) { worldData { encounter(id: $id) { id name } } }`, { id: by.encounterId });
    if (!data.worldData.encounter) throw new Error(`No encounter with id ${by.encounterId}`);
    return { encounterId: by.encounterId, name: data.worldData.encounter.name };
  }
  const data = await gql(token, `query { worldData { zones { encounters { id name } } } }`);
  const needle = by.raid!.toLowerCase();
  const matches: Encounter[] = (data.worldData.zones ?? [])
    .flatMap((z: any) => z.encounters ?? [])
    .filter((e: any) => String(e.name).toLowerCase().includes(needle))
    .map((e: any) => ({ encounterId: e.id, name: e.name }));
  if (matches.length === 0) throw new Error(`No encounter matched "${by.raid}"`);
  if (matches.length > 1) {
    throw new Error(`"${by.raid}" matches several encounters; pass --encounter <id>:\n${matches.map((m) => `  ${m.encounterId}  ${m.name}`).join("\n")}`);
  }
  return matches[0]!;
}

/** Speed-ranked clears. `difficulty` omitted = FFLogs' default; `startPage` skips the fastest 50 x (startPage - 1). */
export async function fetchTopClears(
  token: string, encounterId: number, limit: number, opts: { difficulty?: number; startPage?: number } = {},
): Promise<FightTarget[]> {
  const targets: FightTarget[] = [];
  const startPage = opts.startPage ?? 1;
  const maxPages = startPage + Math.ceil(limit / 50) + 1;
  for (let page = startPage; targets.length < limit && page <= maxPages; page++) {
    const data = await gql(
      token,
      `query($encounterId: Int!, $page: Int!, $difficulty: Int) {
        worldData { encounter(id: $encounterId) { fightRankings(metric: speed, page: $page, difficulty: $difficulty) } }
      }`,
      { encounterId, page, difficulty: opts.difficulty },
    );
    const rankings = data.worldData.encounter?.fightRankings;
    const rows = rankings?.rankings;
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const { report } of rows) {
      if (report?.code && report.fightID !== undefined) targets.push({ code: report.code, fightID: Number(report.fightID) });
      if (targets.length >= limit) break;
    }
    if (rankings.hasMorePages === false) break;
  }
  return targets;
}

export async function fetchFight(token: string, target: FightTarget): Promise<Fight> {
  const data = await gql(
    token,
    `query($code: String!, $fightIDs: [Int]) {
      reportData { report(code: $code) {
        masterData { actors { id name type subType } }
        fights(fightIDs: $fightIDs) { startTime endTime phaseTransitions { id startTime } }
      } }
    }`,
    { code: target.code, fightIDs: [target.fightID] },
  );
  const report = data.reportData.report;
  const fight = report?.fights?.[0];
  if (!fight) throw new Error(`Fight ${target.fightID} not found in report ${target.code}`);
  return {
    actors: report.masterData.actors,
    startTime: fight.startTime,
    endTime: fight.endTime,
    phaseTransitions: fight.phaseTransitions ?? [],
  };
}

export async function resolveAbilityNames(token: string, ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  if (unique.length === 0) return new Map();
  const aliases = unique.map((id) => `a${id}: ability(id: ${id}) { name }`).join("\n");
  const data = await gql(token, `query { gameData { ${aliases} } }`);
  return new Map(unique.map((id) => [id, data.gameData[`a${id}`]?.name ?? `ability#${id}`]));
}

/** Report-wide ability list. `type` is FFLogs' damage-school code (see DAMAGE_TYPE_CODES in damage.ts). */
export async function fetchAbilities(token: string, code: string): Promise<AbilityInfo[]> {
  const data = await gql(
    token,
    `query($code: String!) { reportData { report(code: $code) { masterData { abilities { gameID name type } } } } }`,
    { code },
  );
  return (data.reportData.report.masterData.abilities ?? []).map((a: any) => ({ gameID: a.gameID, name: a.name, type: Number(a.type) }));
}
