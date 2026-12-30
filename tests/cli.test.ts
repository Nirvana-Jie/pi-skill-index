import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const run = promisify(execFile);
const repo = resolve(import.meta.dirname, "..");
const fixture = await mkdtemp(join(tmpdir(), "pi-index-"));
const agent = join(fixture, "agent");
const project = join(fixture, "project");
const home = join(fixture, "home");
const description = "Use this skill to draft a release note from a list of changes. " +
  "Group the changes by audience, call out migration steps and check every issue number.";
const skillCount = 40;

interface Payload {
  messages: { role: string; content: string }[];
  tools: unknown[];
}

// This loopback endpoint sees only generated fixtures. It never runs a model.
const requests: Payload[] = [];
const server = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  requests.push(JSON.parse(Buffer.concat(chunks).toString()));
  const event = {
    id: "fixture", object: "chat.completion.chunk", model: "fixture",
    choices: [{ index: 0, delta: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
  };
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end("data: " + JSON.stringify(event) + "\n\ndata: [DONE]\n\n");
});

async function createSkill(base: string, name: string, hint: string, manual = false) {
  const dir = join(base, "skills", name);
  await mkdir(dir, { recursive: true });
  const text = [
    "---", "name: " + name, "description: " + JSON.stringify(hint),
    "disable-model-invocation: " + manual, "---", "Body marker for " + name,
  ].join("\n");
  await writeFile(join(dir, "SKILL.md"), text);
}

beforeAll(async () => {
  await Promise.all([agent, home, join(project, ".git")].map(dir => mkdir(dir, { recursive: true })));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = (server.address() as AddressInfo).port;
  const provider = {
    baseUrl: "http://127.0.0.1:" + port + "/v1", api: "openai-completions",
    apiKey: "$PI_FIXTURE_KEY", models: [{ id: "fixture", name: "Fixture" }],
  };
  await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: provider } }));
  for (let i = 0; i < skillCount; i++) await createSkill(agent, "draft-" + i, description + " Edition " + i);
  await createSkill(agent, "manual-only", "Hidden by default", true);
  await createSkill(join(project, ".pi"), "project-rule", "Preserve the project hint");
});

afterAll(async () => {
  server.close();
  await rm(fixture, { recursive: true, force: true });
});

beforeEach(async () => {
  // Do not let a failed install/removal assertion affect the next session.
  await writeFile(join(agent, "settings.json"), JSON.stringify({
    defaultProvider: "mock", defaultModel: "fixture", retry: { enabled: false },
  }));
});

async function pi(args: string[], keep = "") {
  const result = run("pi", ["--agent-dir", agent, ...args], {
    cwd: project, timeout: 15_000,
    env: {
      HOME: home, USERPROFILE: home, PATH: process.env.PATH, PI_OFFLINE: "1",
      PI_FIXTURE_KEY: "unused", PI_SKILL_INDEX_KEEP: keep, NO_COLOR: "1",
    },
  });
  // With piped stdin Pi waits for EOF before processing the prompt.
  result.child.stdin?.end();
  const { stdout, stderr } = await result;
  expect(stderr).not.toMatch(/Extension error|Failed to load extension|Unknown option/);
  return stdout + stderr;
}

const flags = ["--no-context-files", "--offline", "--no-session", "--approve"];
async function prompt(extra: string[], message = "Draft notes", keep = "") {
  const n = requests.length;
  await pi([...flags, ...extra, "-p", message], keep);
  expect(requests.length).toBe(n + 1);
  const { messages, tools } = requests[n];
  const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n");
  const section = system.match(/<skills>\n([\s\S]*?)\n<\/skills>/)?.[1] ?? "";
  return { section, tools, messages, rest: system.replace(section, "") };
}

it("keeps tools, project hints and manual invocation intact through install and removal", async () => {
  const stock = await prompt([]);
  expect(stock.section).toContain("<available_skills>");
  expect(stock.section).toContain(description);

  await pi(["install", repo]);
  expect((await pi(["list"])).includes(repo)).toBe(true);
  const compact = await prompt([]);
  expect(compact.tools).toEqual(stock.tools);
  expect(compact.rest).toBe(stock.rest);
  expect(compact.section).not.toContain(description);
  expect(compact.section).not.toContain("manual-only");
  expect(compact.section).not.toContain("Body marker");
  expect(compact.section).toContain("Preserve the project hint");
  expect(compact.section.length).toBeLessThan(stock.section.length / 2);
  const rows = compact.section.split("\n").filter(s => s.startsWith("[")).map(s => JSON.parse(s));
  expect(rows.length).toBe(skillCount + 1);
  for (let i = 0; i < skillCount; i++) {
    const name = "draft-" + i;
    expect(rows).toContainEqual([name, join(agent, "skills", name, "SKILL.md")]);
  }

  const beforePreview = requests.length;
  const stats = await pi([...flags, "-p", "/skill-index"]);
  expect(requests.length).toBe(beforePreview);
  expect(stats).toContain(stock.section.length + " → " + compact.section.length);
  expect(stats).not.toContain(fixture);
  expect(stats).toContain("41 visible skills · 40 descriptions omitted");
  expect(stats).not.toContain("draft-");
  console.log(stats.match(/Skill index preview.*\n.*characters .*/u)?.[0]);

  const kept = await prompt(["--skill-index-keep", "draft-1,draft-2"], "/skill:manual-only example", "draft-3");
  expect(kept.section.match(/Edition \d+/g)?.sort()).toEqual(["Edition 1", "Edition 2"]);
  expect(kept.section).not.toContain("manual-only");
  expect(JSON.stringify(kept.messages)).toContain("Body marker for manual-only");

  const configured = await prompt([], "Draft notes", "draft-3");
  expect(configured.section.match(/Edition \d+/g)).toEqual(["Edition 3"]);
  expect((await prompt(["--no-skill-index"])).section).toBe(stock.section);
  expect((await prompt(["--no-skills"])).section).toBe("");
  expect((await prompt(["--tools", "ls"])).section).toBe("");

  await pi(["remove", repo]);
  expect((await prompt([])).section).toBe(stock.section);
}, 60_000);

it("supports a one-run package without changing the next session", async () => {
  const result = await prompt(["-e", repo]);
  expect(result.section).toContain("JSON rows");
  expect((await prompt([])).section).toContain("<available_skills>");
}, 30_000);

it("keeps the catalog stable across turns and honors a custom system prompt", async () => {
  const first = requests.length;
  await pi([...flags, "-e", repo, "-p", "One", "Two"]);
  expect(requests.length - first).toBe(2);
  for (const request of requests.slice(first)) {
    const contents = JSON.stringify(request.messages);
    expect(contents.match(/Available skills as JSON rows/g)).toHaveLength(1);
    expect(contents).not.toContain(description);
  }
  const custom = ["--system-prompt", "A custom prompt"];
  const stock = await prompt(custom);
  const withExtension = await prompt([...custom, "-e", repo]);
  expect(withExtension.section).toEqual(stock.section);
  expect(withExtension.rest).toEqual(stock.rest);
}, 30_000);
