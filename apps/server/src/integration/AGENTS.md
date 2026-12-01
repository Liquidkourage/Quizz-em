# apps/server/src/integration

Integration tests that run a real server instance with real Socket.IO clients and a deterministic random seed. They
cover whole flows (join, deal, bet, reveal, payout, late entry) rather than single functions.

- `full-hand.integration.test.ts`: a complete hand through the socket protocol.
- `server-basics.integration.test.ts`: boot, health, hello, reconnect, basic actions.

Rules: use the helpers in [../test-utils](../test-utils/AGENTS.md). Persistence is an in-memory stand-in, never a
real database. Pin anything random (bot ids, shuffles) so a run is repeatable. Run: `npx vitest run --project server` from the root.
