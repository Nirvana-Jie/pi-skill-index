import type { BuildSystemPromptOptions, Skill } from "@earendil-works/pi-coding-agent";

const instructions = [
  "Available skills as JSON rows [name, absolute path, optional description].",
  "When a skill matches the task or is requested, use read to load its file and follow its instructions.",
  "Resolve relative paths from the skill file's directory. Use absolute paths in tool calls.",
];

function autoUserSkill({ sourceInfo }: Skill): boolean {
  return sourceInfo?.scope === "user" && sourceInfo.origin === "top-level" && sourceInfo.source === "auto";
}

// Pi encloses this section in XML tags. Keep each JSON record on one line.
function encodeRow(row: string[]): string {
  return JSON.stringify(row)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

export function buildIndex(options: BuildSystemPromptOptions | undefined, keepNames: string) {
  if (!options?.sections || options.sections.skills !== undefined ||
      options.customPrompt !== undefined || options.forceSystemPrompt !== undefined ||
      !options.selectedTools?.includes("read") || options.hiddenTools?.includes("read")) {
    return undefined;
  }

  const keep = new Set(keepNames.split(",").map(name => name.trim()).filter(Boolean));
  const visible = (options.skills ?? []).filter(skill => !skill.disableModelInvocation);
  let omitted = 0;
  const rows = visible.map(skill => {
    const row = [skill.name, skill.filePath];
    if (autoUserSkill(skill) && !keep.has(skill.name)) {
      omitted++;
    } else {
      row.push(skill.description);
    }
    return encodeRow(row);
  });

  if (omitted === 0) return undefined;
  return { text: [...instructions, ...rows].join("\n"), omitted, count: visible.length };
}
