# apps/player/src/hooks

React hooks that adapt server state for components.

| Hook | Purpose |
| --- | --- |
| `useAnswerCountdown` | Countdown to the answer deadline, from the server clock |
| `useHandSummary` | The end-of-hand summary shown to the player |
| `useTableResults` | Table results for the reveal screen |

Keep hooks thin: compute with a function from [../playerModel](../playerModel/AGENTS.md) and only add React state or
effects here.
