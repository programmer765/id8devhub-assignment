import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Activity, Moon, Sun } from "lucide-react";
import { useState } from "react";
import type { Metadata } from "@id8devhub/shared";
import Dashboard from "./Dashboard";
import "@fontsource-variable/geist";
import "./index.css";
import "./details.css";

const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 60000 } },
});
function App() {
  const [dark, setDark] = useState(localStorage.theme === "dark");
  const metadata = useQuery({
    queryKey: ["metadata"],
    queryFn: async () => {
      const response = await fetch("/api/v1/metadata");
      if (!response.ok) throw Error("Unable to load services");
      return (await response.json()).data as Metadata;
    },
  });
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => (await fetch("/health")).ok,
    refetchInterval: 30000,
  });
  return (
    <div className={dark ? "app dark" : "app"}>
      <header>
        <nav>
          <Activity color="var(--blue)" size={34} />
          <strong>Pulse</strong>
          <span>/</span>Overview
          <small className="ml-auto">
            <i className={health.data ? "online" : ""} />
            {health.data
              ? "API connected"
              : health.isPending
                ? "Connecting"
                : "API offline"}
          </small>
          <button
            className="theme-toggle"
            aria-label="Toggle theme"
            aria-pressed={dark}
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              setDark(!dark);
            }}
          >
            <Moon />
            <Sun />
          </button>
        </nav>
      </header>
      <main>
        {metadata.data ? (
          <Dashboard metadata={metadata.data} />
        ) : metadata.isError ? (
          <button onClick={() => metadata.refetch()}>
            Unable to load services. Retry
          </button>
        ) : (
          "Loading services…"
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
