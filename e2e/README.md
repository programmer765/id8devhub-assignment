# Dashboard browser tests

From the workspace root, run `pnpm install` and `pnpm exec playwright install chromium` once.
Run `pnpm test:frontend` to build the application and test it in Chromium.
To use an existing Chrome installation instead, set `PLAYWRIGHT_CHANNEL=chrome`.

Playwright starts the compiled API on port 15000 and the built dashboard on port 14173.
Keep both ports free. The tests use the supplied October dataset. Only the retry test
intercepts a request to simulate a temporary API error.

Run `pnpm test:all` for both the backend and browser suites. Run `pnpm typecheck`,
`pnpm lint` and `pnpm format:check` for static checks. Use `pnpm format` to apply formatting.
