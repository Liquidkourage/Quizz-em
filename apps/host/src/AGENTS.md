# apps/host/src

`main.tsx` boots `App.tsx`, which connects to the server and switches between host modes. Layout is built by
`hostDeskLayout.tsx` (3,612 lines, **large; read only the part you need**).

## Panels and controls (`Host*.tsx`)

| Area | Components |
| --- | --- |
| Shell and navigation | `HostDeskShell`, `HostModeNav`, `HostMoreMenu`, `HostModal`, `HostRoomCodeControl`, `HostRoomControls` |
| Show phases | `HostPreShowPanel`, `HostLivePanel`, `HostQuestionsPanel`, `HostPlayersPanel` |
| Pacing and rules display | `HostBlindCall`, `HostBlindPaceNotice`, `HostPaceMode`, `HostStreetPlan`, `HostHoleDeal`, `HostShowClocks` |
| Awareness | `HostConnectedDisplays`, `HostStillGuessingNotice`, `HostVenueAutoAlertBanner`, `HostMosaicPreviewPanel`, `HostPlayerPhasePreviewPanel` |

## Pure helpers (no React; unit tested)

`hostContestStatus`, `hostDeskScale`, `hostEndgame`, `hostMode`, `hostPacingCopilot`, `hostPlayerCard`,
`hostStillGuessing`, `hostVenueActionGates`, `hostVenueAutoAlerts`, `hostVenueCode`, `hostLiveGuesses`,
`questionImport` (parses the question CSV from [data/question-packs](../../../data/question-packs/AGENTS.md)),
`serverClock` (copy of the one in player and display), `useHostVenueAutoAlerts` (hook).

## Rules

- No rules decisions here. Whether a host button is enabled comes from `hostVenueActionGates`, mirroring what the
  server will accept; the server remains the authority.
- Put new logic in a pure helper with a test, and keep components thin.
- Tests are colocated `*.test.ts(x)`.
