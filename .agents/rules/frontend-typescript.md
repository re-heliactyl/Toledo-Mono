# Frontend TypeScript & OpenAPI Client

Standards for incremental TypeScript adoption and end-to-end typed API consumption in `frontend/`.

## When this applies

- Creating, editing, or migrating files under `src/`.
- Consuming backend endpoints in `src/` or updating `../openapi.json`.
- Modifying `tsconfig.json` or OpenAPI client tooling.

## Rules

- **CRITICAL — Zero `any` Policy**: NEVER use `any` in `*.ts` or `*.tsx` files; use explicit interfaces, generated OpenAPI types (`paths`, `components`), or `unknown` with type narrowing.
- **ALWAYS Write New Files in TS/TSX**: Author new hooks, utilities, and components as `.ts` or `.tsx`. Keep `allowJs: true` and `checkJs: false` in `tsconfig.json` during incremental migration.
- **NEVER Hand-Edit `schema.d.ts`**: `src/lib/api/schema.d.ts` is generated from `../openapi.json`. ALWAYS run `pnpm run api:generate` after backend `openapi:generate`.
- **ALWAYS Use `apiClient` + `unwrapApiResponse()` in Queries & Mutations**: For endpoints defined in `../openapi.json`, call `apiClient` (`openapi-fetch`) from `@/lib/api` inside `useQuery` / `useMutation` and pass the result through `unwrapApiResponse()` so failures throw `ApiClientError` with HTTP status, URL, method, and payload metadata for `showApiErrorToast` / `resolveErrorDetails`. Reserve `$api` (`openapi-react-query`) only for calls that do not pass thrown errors to `showApiErrorToast` / `resolveErrorDetails` (it throws the raw parsed JSON body rather than `ApiClientError`). Do not pass `$api` hook results to `unwrapApiResponse()`.
- **ALWAYS Pass `typecheck`**: Run `pnpm run typecheck` (`tsc --noEmit`) and maintain zero errors before finishing changes.
- **Keep `typescript` on `^5.x`**: `openapi-typescript` relies on the TypeScript 5 compiler AST API (`ts.factory`); do not upgrade `typescript` to `7.x` until `openapi-typescript` supports it.
