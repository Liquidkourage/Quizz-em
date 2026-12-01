# .cursor: standing rules and the ub-mode skill

Instructions for AI agents working in this repo. Cursor loads them automatically; any other agent should read the
rules that match the files it is about to change.

## Contents

- `rules/*.mdc`: one rule per file. Frontmatter has `description`, optional `globs`, and `alwaysApply`.
- `skills/ub-mode/SKILL.md`: the ub-mode discipline, copied unchanged from upstream. Do not edit it; see
  [docs/ub-mode.md](../docs/ub-mode.md) for how it maps to this TypeScript repo.

- `mcp.json`: Cursor's MCP server list (the Responsively browser preview tool). Not used by other agents.

There is no `AGENTS.md` below this folder on purpose: `rules/` holds only `.mdc` rule files that Cursor loads by
name, and `skills/ub-mode` is vendored. This file describes both.

## The rules

| Rule | Effect | Scope |
| --- | --- | --- |
| `card-count-locked` | 2 private cards per player, 5-card board. Locked. | always |
| `ub-mode` | Test first, smallest edit, run the gates, small commits | always |
| `git-closeout` | Commit and push after editing, unless told not to | always |
| `player-controls-frozen` | Confirmed player screens and controls are approved as-is | always |
| `player-layout-surgical` | A layout fix changes only the named defect and keeps every control | always |
| `player-responsive`, `player-display` | Phones, tablets, desktop; start at 320px wide; every action stays usable | always |
| `display-mosaic-frozen`, `display-pairing-frozen`, `display-seating-chart-frozen`, `display-welcome-frozen` | These public screens are frozen unless the user asks | always |
| `display-readonly` | No clicks, keys or form controls on the public display | `apps/display/**` |
| `display-full-viewport` | Public display fills 100% of the viewport | `apps/display/**` |
| `display-debut-freeze`, `debut-pace` | Time-boxed to debut week (small player fixes, display advice). The owner retires them; do not delete them yourself | always |

## Editing rules

Keep each rule short and single-purpose. Say what is forbidden or required, the scope, and what is still allowed.
A frozen-area rule should name the files it protects.
