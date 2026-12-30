import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler, type Response } from "express";
import { filters, type ApiError } from "@id8devhub/shared";
import { analyze } from "./analytics.js";
import type { Dataset } from "./data.js";

function fail(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } } satisfies ApiError);
}

export function createApp(dataset: Dataset | null): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    if (!dataset)
      return fail(res, 503, "DATA_UNAVAILABLE", "Usage data unavailable.");
    next();
  });
  if (dataset) {
    const { metadata, quality } = dataset;
    app.get("/health", (_req, res) => {
      res.json({
        status: "ok",
        dataLoaded: true,
        records: quality.summary.acceptedRecords,
      });
    });
    const api = express.Router();
    api.get("/metadata", (_req, res) => res.json({ data: metadata }));
    api.get("/data-quality", (_req, res) => res.json({ data: quality }));
    for (const route of [
      "overview",
      "trends",
      "services",
      "insights",
    ] as const) {
      api.get("/" + route, (req, res) => {
        const result = filters.safeParse(req.query);
        if (!result.success)
          return fail(
            res,
            400,
            "INVALID_FILTER",
            result.error.issues[0].message,
          );
        const { min, max } = metadata.dateRange;
        const { service, region, startDate = min, endDate = max } = result.data;
        if (startDate > endDate || startDate < min || endDate > max)
          return fail(
            res,
            400,
            "INVALID_DATE_RANGE",
            "Dates must be ordered and within " + min + " to " + max + ".",
          );
        if (service && !metadata.services.includes(service))
          return fail(res, 400, "UNKNOWN_SERVICE", "Unknown service.");
        if (region && !metadata.regions.includes(region))
          return fail(res, 400, "UNKNOWN_REGION", "Unknown region.");
        const report = analyze(dataset, result.data);
        const data =
          route === "overview"
            ? report.overview()
            : route === "trends"
              ? report.trends()
              : report.breakdown()[route];
        res.json({ data, meta: report.meta });
      });
    }
    app.use("/api/v1", api);
  }
  app.use(
    express.static(
      fileURLToPath(new URL("../../client/dist/", import.meta.url)),
    ),
  );
  app.use((_req, res) => fail(res, 404, "NOT_FOUND", "Route not found."));
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    fail(res, 500, "INTERNAL_ERROR", "Unable to process request.");
  };
  app.use(handleError);
  return app;
}
