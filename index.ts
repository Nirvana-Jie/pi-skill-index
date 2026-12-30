import { formatSkillsForPrompt, type BuildSystemPromptOptions, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { buildIndex } from "./skill-index.ts";

export default function skillIndex(pi: ExtensionAPI) {
  pi.registerFlag("skill-index-keep", {
    type: "string",
    description: "Keep descriptions for these comma-separated skill names",
    default: process.env.PI_SKILL_INDEX_KEEP ?? "",
  });
  pi.registerFlag("no-skill-index", {
    type: "boolean",
    description: "Use Pi's original skills section for this run",
  });

  function preview(options: BuildSystemPromptOptions | undefined) {
    if (pi.getFlag("no-skill-index")) return undefined;
    const result = buildIndex(options, String(pi.getFlag("skill-index-keep") ?? ""));
    if (!result) return undefined;
    const original = formatSkillsForPrompt(options?.skills ?? []).trim().length;
    if (result.text.length >= original) return undefined;
    return { ...result, original };
  }

  pi.on("before_agent_start", ({ systemPromptOptions }) => {
    const result = preview(systemPromptOptions);
    if (result) systemPromptOptions.sections.skills = result.text;
  });

  pi.registerCommand("skill-index", {
    description: "Preview skill catalog size without sending a model request",
    handler: async (_args, ctx) => {
      const result = preview(ctx.getSystemPromptOptions?.());
      let message = "Skill index preview · Pi's original section is unchanged.";
      if (result) {
        const { count, omitted, original, text } = result;
        const saved = ((1 - text.length / original) * 100).toFixed(1);
        message = `Skill index preview · ${count} visible skills · ${omitted} descriptions omitted\n` +
          `${original} → ${text.length} characters (${saved}% smaller)`;
      }
      // Leave JSON and RPC stdout to Pi's protocol writer.
      if (ctx.mode === "print") console.error(message);
      else ctx.ui.notify(message, "info");
    },
  });
}
