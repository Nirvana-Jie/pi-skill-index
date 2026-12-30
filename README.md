# pi-skill-index

[中文说明](README.zh-CN.md)

A smaller skill catalog for [Pi](https://github.com/earendil-works/pi). The model still sees every eligible skill name and file location. You choose which user skills need a description. Commands such as `/skill:release-notes` work as before.

**Try it in a fresh session.** This command previews the change without adding a package to your settings or asking a model to generate a response.

```sh
pi -e git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0 --no-session -p /skill-index
```

Example output from the synthetic CLI test on Pi 1.12.0

```text
Skill index preview · 41 visible skills · 40 descriptions omitted
14879 → 4847 characters (67.4% smaller)
```

The preview measures the skill section only, in JavaScript string length units. Results depend on descriptions and path lengths. The example measures prompt size. It makes no prediction about latency, cost, or skill selection accuracy.

## Install and use

Tested with Pi 1.12.0. Pi loads the TypeScript source directly and provides the extension API. No build step or additional runtime packages are needed.

```sh
pi install git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0
pi
```

In Pi, run `/skill-index` to preview the counts. In print mode the preview goes to stderr. The preview uses the base prompt settings. Other extensions can still change a turn after this extension runs.

Keep descriptions for skills whose names alone are ambiguous. For example, a request about a migration might match a phrase in the description of `release-notes` but miss the name. Compare the same task in fresh sessions.

```sh
pi --skill-index-keep release-notes,api-guide
pi --no-skill-index
```

Set `PI_SKILL_INDEX_KEEP` to a comma-separated list of exact skill names for a persistent preference. The CLI list takes precedence. To force a specific skill, type `/skill:release-notes` in Pi. Keeping a description never makes a manual-only skill visible.

To uninstall, remove the same source you installed and start a new session.

```sh
pi remove git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0
```

## What changes

| Skill source | What the model sees |
| --- | --- |
| Automatically discovered user skills | Name and absolute path |
| User skills on the keep list | Name, path and full description |
| Project, package and other sources | Name, path and full description |
| Skills with `disable-model-invocation: true` | Hidden from the index, still available by command |

The extension uses Pi's source metadata. It replaces only the structured `skills` section in `before_agent_start` with one JSON array per line. Original files, skill bodies, tool declarations and Pi's command registry stay intact. Names and paths keep their original order. Pi still reads a skill's instructions on demand.

The extension leaves Pi's section alone when another extension already supplied it, a custom or forced system prompt is present, the `read` tool is unavailable or indirect, or there is no shorter eligible catalog. Use a fresh session when comparing sizes. Earlier messages in existing sessions can still carry the old catalog.

**Privacy.** The extension does no network I/O and writes no files. The preview displays only counts and sizes. As with Pi's default catalog, the configured model provider can receive the skill names, absolute paths and retained descriptions during normal use. The extension does not anonymize prompts.

## Reproduce the measurements

With Node.js 22.19+ and `pi` on PATH, run the following in a checkout. The test command uses a pinned Vitest runner through npx.

```sh
npm test -- --reporter=verbose
```

The CLI tests generate 40 user skills, one project skill and one manual-only skill in an isolated temporary home. A loopback server captures Pi's actual requests and returns a fixed response. The tests check the preview against the outgoing catalog, install and remove the local package, and verify manual invocation, tool equality, overrides and a two-turn conversation. They require no provider account. The test runner may download Vitest on first use.
