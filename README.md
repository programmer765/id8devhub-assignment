# Pulse · Service usage dashboard

**[Open the live Pulse dashboard](https://pulse-id8devhub-q9sq.onrender.com/)** · [API health](https://pulse-id8devhub-q9sq.onrender.com/health)

The free Render service may take about a minute to wake up after inactivity.

Pulse helps an operations lead decide which of eight services to investigate first. It uses [30 days of supplied data](server/data/service-usage.json) from October 1–30, 2026. The API connection indicator reports server availability. The observations are historical.

## Run locally

With Node.js 24 and pnpm 12.6.0 installed, run this single command from the repository root.

```sh
pnpm start
```

This installs the locked dependencies and starts the React dashboard and Express API together. The first run needs registry access. No database, API key or environment file is required.

Open [Pulse](http://localhost:5173) once both servers are ready. Keep port 5000 free for the [API health check](http://localhost:5000/health). If port 5173 is busy, use the local URL printed by Vite. Press Ctrl+C to stop both processes. On subsequent runs, `pnpm dev` skips installation.

## A quick review

1. **Start with October 24–30.** The dashboard defaults to the latest seven days in the file. Search accounts for 42,156 of 62,655 errors (67.3%) while handling about 15% of requests.
2. **Click Investigate search.** Its error rate rose from 0.84% to 2.70% compared with October 17–23. Median daily P95 rose from 264 ms to 1,102 ms. These figures point to a service worth investigating. They cannot establish the cause.
3. **Return to the overview and select Last 30 days → Apply.** Hover over October 19 to see why traffic is incomplete. Open **View data quality** below the table for the full record of exclusions.

![Pulse overview showing the weekly totals, three Search findings, daily traffic, costs and service breakdown](docs/overview.png)

<details>
<summary>View the Search investigation</summary>

![Search investigation showing the error rate trend and service summary](docs/search.png)

</details>

Service, region and date filters apply across the dashboard and persist in the URL. Table search only narrows the visible rows. Select a row to investigate that service.

## Why these three numbers?

| Metric         | Decision it supports                          | Calculation                                                                                               |
| -------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Total requests | Has demand changed enough to check capacity?  | Sum valid request counts.                                                                                 |
| Error rate     | Are more requests failing as traffic changes? | Divide total errors by total requests using only rows with both counts. A zero denominator gives no rate. |
| Total cost     | Which services deserve a spending review?     | Sum verified amounts in cents and display USD.                                                            |

Comparisons use the preceding window of equal length. Rate changes use percentage points. Other changes use relative percentages. Missing inputs suppress the affected comparison. For example, the missing gateway record blocks the overall weekly comparison while Search still has two complete weeks.

The API evaluates each service separately. For example, a critical error alert requires at least 1,000 requests in each window, a doubling of the rate and a rise of at least one percentage point. The latency rule compares medians of daily P95 values. Daily percentiles cannot establish an overall P95. See the [full alert rules and endpoints](server/README.md).

## How I handled the data

The loader reads the original file once at startup. I assumed one observation per service and region per day, and treated errors as failed requests. The file contains **241 raw rows** for **240 expected service days**. After removing one duplicate and setting aside one conflicting row, **239 service days remain (99.58% coverage)**. Individual fields can still be incomplete.

| Observation                                        | Decision                                                                                                                                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| October 12 · payments-api                          | Count the identical record once.                                                                                                                                                                                                              |
| October 5 · media-resize and October 15 · auth-api | Keep missing latency as a gap and retain the other metrics.                                                                                                                                                                                   |
| October 9 · search                                 | Exclude −$130.28 from spending. It could be a credit, but the file does not confirm that.                                                                                                                                                     |
| October 19 · payments-api                          | Normalizing case revealed two conflicting rows. I retained the consistently named row with 95,398 requests and quarantined the one with 588,035. This is a documented exception for this dataset. Other unresolved conflicts are quarantined. |
| October 19 · web-gateway                           | Leave the service day missing. There is insufficient evidence to relabel the conflicting payments record.                                                                                                                                     |

Partial totals include only available observations. Missing values never become zero. The [data quality endpoint](http://localhost:5000/api/v1/data-quality) reports issues for the whole file regardless of dashboard filters.

## Project structure

- [client](client/src) contains the React and Vite dashboard. TanStack Query fetches reports, Recharts renders trends and TanStack Table handles sorting and search.
- [server](server/src) contains the Express API. [Data preparation](server/src/data.ts) runs in memory before [analytics and alert calculations](server/src/analytics.ts). This keeps the small, static dataset easy to inspect.
- [shared](shared/src/index.ts) contains Zod schemas and TypeScript contracts used across the workspace.

## Verification

After the initial installation, run the following from the repository root. The browser suite needs a one-time Chromium download and a free port 15000. It starts and stops its own server.

```sh
pnpm exec playwright install chromium
pnpm test:all
```

| Command                             | What it checks                                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                         | 20 data, calculation and API tests in [Vitest](server/tests).                                                                                 |
| `pnpm test:frontend`                | Production build and nine [Playwright tests](e2e/dashboard.e2e.ts) covering filters, investigation, missing data, recovery and mobile layout. |
| `pnpm build`                        | Compiles all three workspaces.                                                                                                                |
| `pnpm typecheck`                    | Checks workspace and browser test types.                                                                                                      |
| `pnpm lint` and `pnpm format:check` | Checks ESLint and Prettier rules.                                                                                                             |

I verified startup from a clean project copy and checked the default KPIs and eight service rows in Chrome. The [browser test guide](e2e/README.md) also explains how to use an installed Chrome browser.

## One thing I would change

With more history, I would compare each service against its own weekday baseline. A weekend traffic drop might be routine for one service and unusual for another. Thirty days gives only four or five examples of each weekday, so I chose explicit thresholds that a reviewer can reproduce from the data.
