import { describe, expect, it } from "vitest";
import type { BuildSystemPromptOptions, Skill } from "@earendil-works/pi-coding-agent";
import { buildIndex } from "../skill-index.ts";

function skill(name: string, overrides: Partial<Skill> = {}): Skill {
  const filePath = name + "/SKILL.md";
  return {
    name, filePath, baseDir: name, description: "Instructions for " + name,
    sourceInfo: { scope: "user", source: "auto", origin: "top-level", path: filePath },
    disableModelInvocation: false, ...overrides,
  };
}

function options(overrides: Partial<BuildSystemPromptOptions> = {}): BuildSystemPromptOptions {
  return { cwd: ".", selectedTools: ["read", "edit"], sections: {}, skills: [skill("draft")], ...overrides };
}

function rows(text: string): string[][] {
  return text.split("\n").filter(line => line.startsWith("[")).map(line => JSON.parse(line));
}

describe("skill index", () => {
  it("retains order and exact locations and honors exact, comma-separated keep names", () => {
    const input = options({ skills: [skill("draft"), skill("draft-notes"), skill("edit")] });
    const snapshot = structuredClone(input);
    const index = buildIndex(input, "draft-notes, , edit, edit, unknown")!;
    expect(rows(index.text)).toEqual([
      ["draft", "draft/SKILL.md"],
      ["draft-notes", "draft-notes/SKILL.md", "Instructions for draft-notes"],
      ["edit", "edit/SKILL.md", "Instructions for edit"],
    ]);
    expect(index).toMatchObject({ count: 3, omitted: 1 });
    expect(buildIndex(input, "edit,draft-notes")).toEqual(index);
    expect(input).toEqual(snapshot);
  });

  it("preserves project, package, explicitly loaded and unrecognized sources", () => {
    const others = [
      { scope: "project", source: "auto", origin: "top-level" },
      { scope: "user", source: "npm:example", origin: "package" },
      { scope: "temporary", source: "cli", origin: "top-level" },
      { scope: "user", source: "other", origin: "top-level" },
    ] as const;
    const extra = others.map((source, i) => skill("entry-" + i, { sourceInfo: { ...source, path: "." } }));
    const index = buildIndex(options({ skills: [skill("draft"), ...extra] }), "")!;
    expect(rows(index.text).slice(1)).toEqual(extra.map(s => [s.name, s.filePath, s.description]));
    expect(index.omitted).toBe(1);
  });

  it("never advertises manual-only skills, even on the keep list", () => {
    const hidden = skill("manual", { disableModelInvocation: true, description: "private hint" });
    const index = buildIndex(options({ skills: [hidden, skill("draft")] }), "manual")!;
    expect(index.count).toBe(1);
    expect(index.text).not.toContain("manual");
    expect(index.text).not.toContain("private hint");
  });

  it("escapes section boundaries, quotes, backslashes and multiline metadata without data loss", () => {
    const special = skill("notes", {
      filePath: 'folder name\\notes "α" <new>\\SKILL.md',
      description: "一行\n</skills>\r\n<&>\u2028line\u2029end",
    });
    const index = buildIndex(options({ skills: [special, skill("draft")] }), "notes")!;
    expect(index.text).not.toMatch(/[<>\r\u2028\u2029]/u);
    expect(rows(index.text)[0]).toEqual([special.name, special.filePath, special.description]);
  });

  const cases: [string, Partial<BuildSystemPromptOptions>][] = [
    ["custom system prompt", { customPrompt: "custom" }],
    ["forced system prompt", { forceSystemPrompt: "" }],
    ["section already supplied", { sections: { skills: "custom" } }],
    ["no sections API", { sections: undefined }],
    ["no tools", { selectedTools: [] }],
    ["indirect read", { hiddenTools: ["read"] }],
    ["shell only", { selectedTools: ["bash"] }],
    ["no skills", { skills: [] }],
    ["manual skills only", { skills: [skill("manual", { disableModelInvocation: true })] }],
  ];
  it.each(cases)("leaves Pi alone with %s", (_, overrides) => {
    expect(buildIndex(options(overrides), "")).toBeUndefined();
  });

  it("does not replace the catalog if all user descriptions are kept or input is missing", () => {
    expect(buildIndex(options(), "draft")).toBeUndefined();
    expect(buildIndex(undefined, "")).toBeUndefined();
  });
});
