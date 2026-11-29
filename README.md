# Folio

A personal investing workspace for understanding prices, organizing research, and giving your money a plan.

Folio brings a market dashboard, investment notebook, price alerts, and an allocation planner into one place. It follows twenty stocks and funds and turns a budget, risk preference, and investment timeline into an explainable mix of global stocks, short-term bonds, and savings.

The current version runs locally as a single-user application.

## Why this project exists

Finding an investment idea is easy. Understanding how it fits your goals takes more work. A price chart does not explain whether you can afford a loss, and a stock trading below its historical high is not automatically a good investment.

Folio connects those pieces. The dashboard puts prices in historical context, the notebook gives you somewhere to record your reasoning, and the planner makes the tradeoff between risk and time visible in actual dollars.

The goal is to make investment research easier to follow and decisions easier to explain. Folio does not predict which stock will rise next or place trades.

## What it does

- **Market overview:** Follow twenty stocks and funds with colour-coded historical ranges, daily price changes, and one-, three-, and five-year views.
- **Comparisons:** Compare up to four assets from a shared starting date.
- **Research notebook:** Save investment notes, keep unsaved drafts on your device, and export your workspace.
- **Price alerts:** Set, pause, and delete targets that are checked when market data loads or refreshes.
- **Allocation planner:** Enter a budget in CAD or USD, choose your comfort with risk and timeline, and see percentages, dollar amounts, explanations, and fund examples to research.
- **Saved plans:** Name and revisit up to twenty plans, including their inputs, calculated results, and model version.
- **Mobile and offline support:** Use a responsive interface with light and dark themes. Production builds include an installable app shell; calculations and previously cached market views remain available offline.

The starting collection contains twenty assets:

| Category | Assets |
| --- | --- |
| US-listed companies | Tesla (TSLA), Apple (AAPL), Microsoft (MSFT), NVIDIA (NVDA), Amazon (AMZN), Alphabet Class A (GOOGL), Meta Platforms (META), Costco (COST), Berkshire Hathaway Class B (BRK-B), Visa (V) |
| Canadian-listed companies | Aritzia (ATZ.TO), Shopify (SHOP.TO), Royal Bank of Canada (RY.TO) |
| Stock funds | Vanguard S&P 500 (VFV.TO), Vanguard All-Equity (VEQT.TO), Invesco Nasdaq-100 (QQQ), Vanguard Canada All Cap (VCN.TO), Vanguard US Total Market (VTI) |
| Bonds and gold | Vanguard Canadian Short-Term Bonds (VSB.TO), SPDR Gold Shares (GLD) |

This is a research collection, not a recommended portfolio. Funds can overlap with one another and with the individual stocks. Bond funds can lose value, and GLD is a gold fund share rather than an ounce of gold.

## System design

Folio keeps the interface, API routes, and calculation code in one repository. The browser handles interactions and calculations. A Cloudflare Worker runtime handles market requests and persistence, using D1's local SQLite storage during development.

```mermaid
flowchart TD
    subgraph Browser
        UI["React interface"]
        Local["Browser storage: drafts and cached snapshots"]
        SW["Service worker: offline app shell"]
        UI <--> Local
        SW --> UI
    end

    Logic["Shared TypeScript calculation modules"]

    subgraph Backend["Cloudflare Worker runtime"]
        API["API routes: market, workspace, plans"]
        Adapter["Market data adapter"]
        API --> Adapter
    end

    UI -->|"HTTP requests"| API
    UI -->|"Calculate locally"| Logic
    API -->|"Clean data and recompute saved plans"| Logic
    API <--> DB[("D1 / SQLite")]
    Adapter <--> DB
    Adapter -->|"Fetch daily history when needed"| Provider["Yahoo Finance chart endpoint"]
```

The shared calculation modules are ordinary TypeScript functions. They run in the browser or server process that imports them; they are not a separate service.

### How the components work together

**Loading the dashboard.** `components/folio.tsx` uses `useMarket()` to request `GET /api/market`. The route calls `lib/market.ts`, which checks the database cache before fetching external data. Returned histories go through `lib/analytics.ts` to calculate ranges, daily changes, and comparison series. `components/price-chart.tsx` renders the charts.

**Saving workspace changes.** `useWorkspace()` loads notes, watchlist choices, and alerts through `GET /api/workspace`. Changes are queued and sent through `PUT /api/workspace`. The server validates the payload and updates the stored document only if its revision matches. A conflicting edit from another tab receives HTTP 409 instead of silently overwriting newer work.

**Building and saving a plan.** `components/allocation-planner.tsx` passes the form inputs to `lib/allocation.ts`. Results appear without a network request. When the user saves, `POST /api/plans` validates the inputs and runs the same calculation again on the server. The server stores its own result rather than trusting allocation amounts supplied by the browser. Saved plans are listed with `GET /api/plans` and removed with `DELETE /api/plans?id=...`.

**Working offline.** The service worker caches the production app shell and static assets. Browser storage holds market and workspace snapshots, note drafts, and preferences. Cached prices are labelled as cached. The planner can calculate offline, but saving changes and fetching saved plans require access to the backend. There is no background synchronization queue.

### Data model

Tables are initialized on the first database request.

| Table | Contents | Purpose |
| --- | --- | --- |
| `market_cache` | Symbol, history payload, fetch timestamp | Reuse market histories and retain a fallback when the provider fails. |
| `workspace` | Workspace ID, JSON payload, revision | Store the personal watchlist, notes, alerts, and workspace name together. |
| `allocation_plans` | Plan ID, JSON payload, creation timestamp | Store named plan inputs, result snapshots, and model versions. |

JSON payloads keep the schema small and match the documents the interface uses. The tradeoff is less convenient SQL querying across individual notes, alerts, or allocations. A larger application with reporting across users would benefit from more normalized tables.

Local database files live under `.wrangler/` and are excluded from Git.

## Technology choices

| Choice | Why it fits this project | Tradeoff or alternative |
| --- | --- | --- |
| **TypeScript** | The interface and server share data types and calculation functions. This helps catch mismatched currencies, missing fields, and invalid state shapes during development. | Plain JavaScript would require fewer type declarations. TypeScript still needs runtime validation for incoming requests. A separate Python backend would add a second language and API boundary without helping the current rules-based calculations. |
| **React** | Reusable components and state make the dashboard, filters, forms, and saved-plan views easier to keep consistent. | Plain HTML and JavaScript would suit a smaller, mostly static page. React adds framework and bundle complexity. |
| **Vinext and Vite** | The project starter provided App Router-style pages and API routes with a Worker build target. Keeping that foundation lets the UI and backend live together. | The pinned Vinext version is a beta. A conventional Next.js setup would be a more established option; framework compatibility remains a tradeoff here. |
| **Cloudflare Workers and D1** | The same Worker environment can run the API routes and access SQL storage. Local SQLite persistence avoids setting up a separate database server. | A Node/Express server with PostgreSQL would offer a different deployment model and room for more complex database needs, but add setup for this single-user version. |
| **Recharts** | The app needs standard line and area charts that respond to React state. | D3 would give more control over custom visualizations, with more rendering and interaction code to maintain. |
| **Custom CSS and design tokens** | Shared colours, spacing, and theme variables give the dashboard and planner a consistent appearance across screen sizes. | A component framework could speed up standard layouts, but matching this interface would still require customization. |
| **Progressive web app** | One web interface can support desktop, mobile layouts, installation, and an offline shell. | Native iOS and Android apps would offer deeper platform integration but introduce separate development and release work. |

Node.js 24 is used for development tools, builds, and tests. Application API routes execute in the Worker runtime.

## Design decisions

### Historical position is context, not a buy signal

The dashboard measures the latest completed close against the lowest and highest closes in the selected window:

```text
range position = (latest close - lowest close) / (highest close - lowest close) × 100
```

The bottom 20% is labelled “near low,” the top 20% “near high,” and the rest “in the middle.” A flat series has no meaningful range position.

Using completed daily closes keeps comparisons consistent with the stored history. The current trading session's incomplete bar is excluded. Comparisons use shared trading dates, and CAD and USD remain separate rather than implying an exchange-rate conversion.

These are split-adjusted price histories, not total returns with reinvested distributions.

### The planner uses visible rules

The allocation model uses authored percentages for cautious, balanced, and growth-focused profiles, adjusted by the investment timeline. Its rules and weights are visible in the interface.

Three conditions override the selected risk profile to a savings-only illustration: a timeline under three years, a need to protect the original amount, or an unchecked emergency-savings and debt-preparation check.

This makes the result reproducible and testable. The model is not an AI stock picker, an optimized portfolio, or a complete assessment of someone's finances. Its hypothetical loss example illustrates a scenario, not a forecast or maximum possible loss.

### Every cent is accounted for

Budgets are validated to two decimal places and converted to integer cents. The allocation function divides those cents across the buckets, then distributes rounding leftovers using the largest fractional remainders.

This ensures the displayed amounts add up to the entered budget, including very small amounts.

### Market failures stay visible

Market histories are cached for thirty minutes. Manual refresh has a one-minute cooldown per asset, and each market request fetches at most three symbols concurrently.

If the provider fails, available saved history is returned with a stale label. Missing data remains unavailable; the application does not substitute invented prices.

### Persistence has explicit boundaries

Workspace revisions protect against conflicting edits. Plans use separate records so adding or deleting a plan does not replace the workspace document. The twenty-plan limit is enforced in the same SQL statement as insertion.

A versioned catalog update adds the ten new assets to existing workspaces once. It preserves notes, alerts, ordering, and previously hidden original assets. Assets removed after the update stay removed on later visits.

Saved plans retain their result and model version. Reopening a plan recalculates its inputs using the current model and tells the user if the version has changed.

Write endpoints validate inputs and reject foreign origins. These checks do not replace authentication: this version has one personal workspace and no per-user access controls.

## Running locally

Use Node.js 24, as specified in `.nvmrc`.

```sh
git clone https://github.com/mahijoshii/folio.git
cd folio
npm ci --include=optional
npm run dev -- --host 127.0.0.1
```

Open the URL printed by the server, normally `http://127.0.0.1:5173`. The current local market adapter does not require an API key.

To preview the production build and offline app shell:

```sh
npm run build
npm start -- --port 5174
```

Stop an existing production preview before rebuilding, particularly on Windows where it can hold build files open. On Windows, also confirm that both `node` and `npm` use Node 24.

## Testing

```sh
npm run typecheck
npm test
npm run build
```

The tests use Node's built-in test runner. They cover historical range boundaries, shared-date comparisons, invalid and missing prices, alert thresholds, allocation overrides, timeline boundaries, input validation, and exact budget totals.

GitHub Actions runs type checking, unit tests, and the production build on pushes and pull requests.

Browser flows have also been checked locally with Playwright, including persistence, conflicting edits, rejected requests, responsive layouts, dark mode, and offline behavior. Those browser checks are not currently part of the repository's CI workflow.

## Current limits and next steps

The market adapter uses an undocumented Yahoo Finance endpoint and can break if the provider changes it. A public release needs a supported market-data integration with appropriate display rights.

Phone layouts and installation support are implemented, but cross-device access needs an HTTPS deployment, authentication, and user-specific storage. A computer's localhost address cannot be opened directly from a separate phone.

Price alerts are evaluated when data loads or refreshes. There are no background notifications, brokerage connections, trade execution, or automatic rebalancing.

The next priorities are authenticated accounts, a supported data provider, and a hosted backend that lets the same workspace be used across devices. The allocation model would also need broader suitability inputs and review before being used for personalized financial advice.
