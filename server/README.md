# Service usage API

From the workspace root, run `pnpm install`, then `pnpm dev:server`. The API defaults to http://localhost:5000 and accepts a PORT environment variable. Nodemon restarts the API on backend or shared TypeScript and data file changes. The tsx runner loads source files directly without a build. Run `pnpm test` for unit and localhost HTTP tests. Run `pnpm --filter server... build` and `node server/dist/index.js` for the compiled API.

## GET routes

| Path                 | Result                                                                            |
| -------------------- | --------------------------------------------------------------------------------- |
| /health              | Load status and accepted record count                                             |
| /api/v1/metadata     | Available service names, regions and date bounds                                  |
| /api/v1/data-quality | Whole-file counts, issues and actions with one-based row numbers where applicable |
| /api/v1/overview     | Totals and changes from the preceding equal-length period                         |
| /api/v1/trends       | Daily values including gaps and per-service P95                                   |
| /api/v1/services     | Per-service totals, highest daily P95, error share and status                     |
| /api/v1/insights     | Findings sorted by severity                                                       |

The last four routes accept optional service, region, startDate and endDate. Dates are inclusive YYYY-MM-DD within the observed range. Defaults cover the full file. Example request

```sh
curl 'http://localhost:5000/api/v1/overview?service=search&startDate=2026-10-24&endDate=2026-10-30'
```

Analytics responses contain data and meta. Check meta.missing for incomplete metrics. Totals include valid observations only. Null means unavailable. Percentages use a 0–100 scale. Error rates divide summed errors by summed requests across paired observations. Rate changes use percentage points. Other changes are relative percentages. Comparison reasons explain unavailable periods, incomplete metrics and zero baselines.

Invalid filters return 400. Valid filters with no matching pair return empty lists or null totals. Unknown routes return 404, unexpected failures 500 and unavailable data 503. Errors contain error.code and error.message.

## Data decisions

- Read the original file once into memory. Normalize names and regions by trimming and lowercasing. Expect one row per observed service-region pair per calendar day between the first and last dates. This file has one region per service.
- Drop exact duplicates. Quarantine invalid identities and ambiguous collisions. On October 19 retain the usual payments-api row with 95,398 requests and quarantine Payments-API with 588,035. Its identity is uncertain. Leave web-gateway missing.
- Exclude invalid metrics individually. Counts must be nonnegative integers. Assume errors are failed requests. Missing latency stays null. The negative October 9 amount could be a credit, so omit it from spending pending confirmation. Sum costs in cents.
- The supplied 241 rows yield 239 accepted records across 240 expected slots. One duplicate and one conflict are excluded. Two latency values and one cost are unavailable.
- Return per-service daily P95 values. A combined percentile cannot be recovered from these summaries.

## Alert assumptions

Rules are heuristics, not contractual service objectives. Compare complete metrics over equal windows. Require at least 1,000 requests per window for rate alerts. A rise of 0.5 percentage points triggers a warning, upgraded to critical at a rise of at least one point and at least double the prior rate. A decrease of 0.5 points signals improvement.

Warn on traffic drops over 30%, spending increases over 25%, or increases over 50% in median daily P95. A service contributing over half of all errors triggers a warning only across multiple services with complete error counts. Normal means no rule triggered. Missing observations can prevent comparisons.
