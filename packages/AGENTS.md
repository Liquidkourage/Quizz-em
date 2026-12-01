# packages: shared libraries

| Package | Name | Contains | Depends on |
| --- | --- | --- | --- |
| [core](core/AGENTS.md) | `@qhe/core` | Pure game rules and the shared state types | nothing |
| [net](net/AGENTS.md) | `@qhe/net` | Wire contract (event, action, payload types) and browser Socket.IO helpers | core |
| [ui](ui/AGENTS.md) | `@qhe/ui` | Shared React visuals: cards, chips, table seats | react, framer-motion |

Each is built with `tsup` into `dist/`. Run `npm run build:packages` after changing one. Apps and the server resolve
the packages through `tsconfig.base.json` path aliases and workspace links, and consume the package entry only (no
`@qhe/x/src/...` imports). Direction of dependencies is one-way: `core` <- `net`; `ui` stands alone.
