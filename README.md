# virtue-frontend

Virtue's applications for the browser, built from the same code:

- **The gyms' client** (`src/`, `pnpm build` into `dist/`): what the staff of a gym use every day, the
  clients' area under `/mi`, and Virtue's public site with the sign-up of a gym (015).
- **The public page of a gym** (`gym.html`, `src/gym/`): `/gimnasio/{code}` with its plans, branches and week, and
  `/gimnasio/{code}/registro`, where someone registers as a client (017). A third entry of the same build, so a
  visitor downloads neither the staff's screens nor the site.
- **Virtue's console** (`console/`, `pnpm build:console` into `dist-console/`): where Virtue's operators look
  after plans, gyms, sign-ups and each other (015).

They own no business data and decide no business rule; they show what the session may do and say plainly what
the services refused. Specifications: Virtue SaaS `specs/012-staff-web-client/`, `013`, `014`, `015-virtue-platform/`
and `017-client-registration/`.

React 19, React Router (data mode), Vite, Tailwind CSS 4, shadcn/ui components copied into
`src/components/ui/`, Phosphor icons. Design rules: [DESIGN.md](DESIGN.md).

## Run it

Node 24 and pnpm. Start the platform first (Virtue SaaS `platform/README.md`), then:

```bash
pnpm install
pnpm dev          # http://localhost:5173 — fixed: Notification's emails link here
pnpm dev:console  # http://localhost:5174 — fixed: the operators' emails link here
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
in production must do the same rewrite, forward the visitor's address, and send
`Content-Security-Policy: frame-ancestors 'none'` as a header (a `<meta>` policy cannot forbid framing).

`/`, `/registro`, `/terminos` and `/datos-personales` are HTML files of their own, for search engines; every
other address answers `app.html`. Set `VITE_SITE_ORIGIN` when building to publish: the pages' tags, `robots.txt`
and `sitemap.xml` carry it. The contact address is in `src/site/contact.ts` and the texts in `src/site/`: they
are drafts, and say so, until the owner approves them.

**The page of a gym has its title and tags written by the edge**, because search engines and previews read them
without running anything. `gym.html` holds an SSI directive and nginx fills it from Organization's
`/public/v1/gyms/{code}/page/head`, waiting one second at most; without an answer the page is served with
Virtue's own title. In production another edge must do the same, and answer `/gimnasio/` with `gym.html`. Only
`/api/` and `/public/` of each service are forwarded: `/internal/` never is.

**The console needs an origin of its own** (`pnpm preview:console`, 4174). It forwards three prefixes, only under
`/operator/v1/`, and must remove `X-Operator-Credential` from what a browser sends:

| Prefix | Service | Port |
|---|---|---|
| `/auth/operator/v1/` | Auth | 9083 |
| `/organization/operator/v1/` | Organization | 9081 |
| `/subscription/operator/v1/` | Platform Subscription | 9089 |

It also sends `X-Robots-Tag: noindex`. The gyms' origin must never forward to those ports. `pnpm build` fails
if anything of the console reaches the gyms' build. Where each is published is open decision 12.

## Reasons the code does not show

The code carries no comments (constitution, Principle X). What a change here could break without noticing:

- **Links in emails point to fixed addresses:** `/g/:slug/set-password`, `/g/:slug/confirm-email`,
  `/g/:slug/confirm-registration` and `/signup/confirm`. They must not move.
- **The token in those links leaves the address at once** with a replace and lives only in memory, so neither the history nor a `Referer` keeps it. Opening `/signup/confirm` creates nothing, because mail scanners open links: the button does.
- **The browser never says that a payment was approved.** The order's screen asks Billing every few seconds; what the
  payment part shows on its way back is worth nothing here.
- **One session renewal runs at a time** and concurrent callers share it. A missing answer from Auth is an error, not a sign-out.
- **A sale whose answer is lost is sent again with the same key** before the person is asked.
- **Editing screens send the version they read.** A newer one is shown beside what was written, never overwritten.
- **The console's entrance never says which of email, password or code was wrong.**
- **`public/entrada.js` runs before the page** so that whoever has a session goes to their own area without seeing the site first; its storage keys are those of `src/session/session.ts`.
- **Known limits:** pickers load the first 200 employees and up to 1000 roles; the clients list makes one extra read per client on the page; a series' repeat rule changes only through the API.

## Checks

```bash
pnpm lint       # oxlint
pnpm test       # Vitest: logic only
pnpm build      # type-check and bundle
pnpm e2e        # Playwright + axe against the running platform
```

The walks of the console make their operators with Auth's command, so they need its repository beside this one.
The tests of paying online use the launcher's simulated payments (`E2E_PAYMENTS_URL`, `http://localhost:5175` by default).
The site, the console and the way to create an operator can be elsewhere: `E2E_CLIENT_URL`, `E2E_SITE_URL`, `E2E_CONSOLE_URL`,
`E2E_CONSOLE_BUILT_URL` and `E2E_CREATE_OPERATOR`.
`pnpm e2e` needs the platform running and, once, `pnpm exec playwright install chromium webkit`.

The Content Security Policy is written into the built `index.html` only — the dev server's inline
React Refresh preamble would break under it — so check it against `pnpm build && pnpm preview`.
