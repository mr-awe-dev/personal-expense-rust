# Coding Conventions — personal-expense

Observed from source. Comments/Javadoc in the API are written in Indonesian; UI strings and docs are
Indonesian. Code identifiers are English.

## Java (`api/`)

- 4-space indent, 120-col soft limit (`.editorconfig`), LF endings.
- Dependency injection via Lombok **`@RequiredArgsConstructor`** on the bean class with
  `private final` fields — no explicit constructors, no field `@Autowired` (since 2026-10-26;
  applies to every `@RestController`/`@Service`/`@Component`, e.g. `AuthController`, `UserService`,
  `TransactionService`, `CliCommandRunner`). Lombok is `optional` + wired through
  `maven-compiler-plugin` `annotationProcessorPaths`.
- Records for DTOs: `LoginRequest`, `LoginResponse`, `MeResponse`, `UpdateMeRequest`,
  `ChangePasswordRequest`, `ApiError`. Entities are classes with getters/setters.
- Package-by-feature (`auth`, `user`, ...), not layer-by-layer.
- Domain errors go through `ApiException` factory methods (`notFound`, `conflict`, `unauthorized`,
  `badRequest`, `unprocessable`) — never raw `ResponseStatusException` for business cases.
  Validation guards use plain `if (x == null) throw ...`, NOT a ternary calling an always-throw
  helper — JaCoCo can never record the throw arm of `cond ? alwaysThrows() : value` (probe sits
  after the static invoke), which would break the coverage gate in `api/pom.xml`.
- Validation: Jakarta annotations on the request record; service-level invariants use explicit
  `throw ApiException...` (e.g. `UserService.validatePassword`, `validateTimezone`).
- `SecurityContextHolder` is only touched through `CurrentUserService.principal()`.
- Formatting is enforced by Spotless (google-java-format AOSP). Run `mvn spotless:apply` before
  committing Java changes.

## TypeScript / React (`web/`)

- 2-space indent, no semicolons, single quotes, trailing commas, print width 100
  (`web/.prettierrc.json`).
- `import type` for type-only imports (`@typescript-eslint/consistent-type-imports` = error).
- No floating promises (`@typescript-eslint/no-floating-promises` = error); use `void fn()` when the
  result is intentionally ignored.
- Path alias `~/` → `web/src/`; always import from `~/...`, never long relative paths.
- Server state via TanStack Query only; no manual `useEffect` fetching.
- Auth actions go through `useAuth()` (`login`, `logout`, `refresh`) from
  `web/src/features/auth/auth-provider.tsx`. Pages must not call the generated `login`/`logout`
  mutations directly — doing so duplicated the logout request (fixed 2026-10-23).
- Forms: `react-hook-form` + `zodResolver` (login page). Validation messages are Indonesian.
- Accessible markup is mandatory: `aria-label` on icon-only buttons, `aria-live` regions for
  errors/toasts, `role="alert"` for error text, visible focus via `:focus-visible` (global style in
  `web/src/styles/index.css`).
- Touch targets ≥ 44 px via the `tap-target` Tailwind utility (2.75 rem).
- Design tokens only — no literal hex in components; colors live in `web/src/styles/index.css`.
  Since 2026-10-24 the normative visual source is `docs/ui-ux-finance-mobile-first.md` (D32):
  §3 raw tokens + §3.4 shadcn mapping, 14 typography tokens in `@theme` (`text-display` …
  `text-caption`), radius `--r-xl/lg/md`, `hero-gradient`/`sky-gradient` utilities. Components
  use `text-text-strong`/`text-text-muted`/`bg-bg-surface`/`bg-bg-muted`/`primary-500` and the
  kategori palette — never teal, never ad-hoc sizes (§3.2 dimensions, ±4px tolerance).
- Motion system (animation-smooth.md, 2026-10-26): durations/easings are centralized tokens in
  `web/src/styles/index.css` `:root` (`--motion-duration-instant/fast/standard/enter/emphasis`,
  `--motion-ease-standard/enter/exit/emphasized`; mirrored as Tailwind `ease-*` via `@theme`).
  Reusable entrance classes: `.overlay-enter` + `.panel-enter` (all 9 dialog/sheet overlays —
  mount-time only, no exit animation), `.toast-enter`, `.page-fade` (route content fade),
  `.bead-swap`. Animation properties: transform/opacity only for entrances; NEVER
  `animation-fill-mode: both/forwards` on in-page wrappers (permanent stacking context demotes
  inline dialogs below the fixed nav — fixed once in `liquid-nav`/settings). New motion goes
  through these tokens/classes, not ad-hoc durations.
- UI primitives live in `web/src/components/ui/` (`button` pill variants inline/full,
  `icon-button` 50×50 tone onHero/default, `card` radius/tone/shadow, `pill`/`pill-button` h30
  with 44px ::after tap expansion, `badge`, `icon-circle` (ikon = 50% diameter), `tick-progress`
  (§9.2 clip-path, vars `--c`/`--p`), `list-row`, `skeleton`, `hexagon-icon` custom SVG §8).
  Charts in `web/src/components/charts/` (`spending-area-chart` §9.1).
- Visual QA hooks: measurable elements carry `data-qa="…"` attributes consumed by
  `web/tests/visual/qa.spec.ts` (`getBoundingClientRect` vs §3.2). Screenshots go to
  `web/tests/visual/out/` (gitignored).
- Money figures use `tabular-nums`; compact display via `formatRupiahCompact`; signed percents via
  `formatSignedPercent` (`lib/format.ts`).
- All user-facing copy lives in `web/src/lib/strings.ts`; add new strings there, not inline.
- Route pages are `export default` and loaded through `web/src/app/lazy-pages.ts` with `React.lazy`.
- ESLint ignores `dist`, `dev-dist`, `coverage`, `src/api/generated`.

## Database / SQL

- Migrations are plain SQL in `api/src/main/resources/db/migration/`, versioned `V{n}__name.sql`.
- Comments in migrations are Indonesian; the schema mirrors spec §6.
- Money is `bigint` rupiah; no floats anywhere.

## OpenAPI / generated code

- `web/src/api/generated/**` is machine-generated — never edit by hand; run
  `pnpm --filter @pet/web api:generate` and commit the result.
- `docs/openapi.json` is generated by the API test `OpenApiExportTest` — run `mvn verify` inside
  `api/` to refresh it. There is **no** aggregator `pom.xml` at the repository root, so
  `mvn -pl api verify` is not valid; CI uses `cd api && mvn -B -ntp verify`.

## Git

- Branch: `main`, pushed to `origin` = `https://github.com/mr-awe-dev/personal-expense.git`
  (push verified 2026-10-24). The initial commit is `e824a18 chore: initial commit (M0 auth, PWA
  shell, CI, infra)` (153 files).
- Established commit style: Conventional Commits with a scope — `feat(mX): …`, `feat(web|ops|ui): …`,
  `docs(agent): …` — one feature commit plus one `docs(agent)` memory commit per task.
