# Data from `linkedin-agent-skill`

These files are copied **unmodified** from
[github.com/Jakeschincariol/linkedin-agent-skill](https://github.com/Jakeschincariol/linkedin-agent-skill)
at commit `add2c23882fe79180737d242ff80a5da205eda6a`, under the MIT License (see `LICENSE` in this folder).
Original author: Jake Schincariol ([opusjake.ai](https://opusjake.ai)).

| File | Original path | Used by |
| --- | --- | --- |
| `hooks.json` | `skills/li-post/hooks.json` | Post Writer (21 hook formulas), Planner, Repurposer, Audit |
| `rubric.json` | `skills/li-profile/rubric.json` | Profile Optimizer (12-part, 100-point rubric) |
| `slop.json` | `skills/li-human/slop.json` | Humanizer TypeScript port (`src/lib/humanizer`) |
| `voice-template.md` | `templates/voice.md` | Voice Profile editor (voice.md-compatible template) |

Do not edit these files in place. To customise the lexicon, add overrides in application code
so upstream updates can be re-synced (`npm run skills:verify` reports drift).
