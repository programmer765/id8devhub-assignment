import { createApp } from "./app.js";
import { load, type Dataset } from "./data.js";

let dataset: Dataset | null = null;
try {
  dataset = load();
} catch (error) {
  console.error("Failed to load usage data", error);
}
const port = Number(process.env.PORT ?? 5000);
createApp(dataset).listen(port, () =>
  console.log("API listening on port", port),
);
