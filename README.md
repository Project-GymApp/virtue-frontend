# virtue-frontend

The web client gym staff use every day: owners, managers and the front desk of one gym. It owns no
business data and decides no business rule; it shows what the session may do and says plainly what
the services refused. Specification: Virtue SaaS `specs/012-staff-web-client/`.

React 19, React Router (data mode), Vite, Tailwind CSS 4, shadcn/ui components copied into
`src/components/ui/`, Phosphor icons. Design rules: [DESIGN.md](DESIGN.md).

## Run it

Node 24 and pnpm. Start the platform first (Virtue SaaS `platform/README.md`), then:

```bash
pnpm install
pnpm dev        # http://localhost:5173 — fixed: Notification's emails link here
```

The browser only ever calls this origin. The dev server forwards each prefix to its service and
strips the prefix (research R-801):

| Prefix | Service | Port |
|---|---|---|
| `/organization` | Organization (002) | 8081 |
| `/people` | People (003) | 8082 |
| `/auth` | Auth (004) | 8083 |
| `/catalog` | Catalog (007) | 8086 |
| `/billing` | Membership & Billing (008) | 8087 |
| `/reporting` | Reporting (009) | 8088 |
| `/subscription` | Platform Subscription (010) | 8089 |
| `/scheduling` | Scheduling (014) | 8090 |

`pnpm preview` serves the built client on 4173 with the same forwarding. Whatever serves the client
in production must do the same rewrite and send `Content-Security-Policy: frame-ancestors 'none'` as a
header (a `<meta>` policy cannot forbid framing); nothing else (open decision 12).

## Checks

```bash
pnpm lint       # oxlint
pnpm test       # Vitest: logic only
pnpm build      # type-check and bundle
pnpm e2e        # Playwright + axe against the running platform
```

`pnpm e2e` needs the platform running and, once, `pnpm exec playwright install chromium webkit`.

The Content Security Policy is written into the built `index.html` only — the dev server's inline
React Refresh preamble would break under it — so check it against `pnpm build && pnpm preview`.
