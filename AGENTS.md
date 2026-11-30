<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- public/data/manifest.json is the source of truth for fund list, class, official name, MFO flag, error count, order and months; menu groups and filters derive from it (never hardcode class or fund names).
- Fund sheet data lives in public/data/<AAAA-MM>/<slug>.json, fetched client-side via React Query with import.meta.env.BASE_URL so the app can run under a subpath; never overwrite past months.
- Home and sidebar render the same grouped module lists from src/config/menuOps.ts and menuRisk.ts; adding a module requires only a configuration item, not handwritten cards.
- PDF/ZIP export runs fully in the browser (src/lib/pdf): each marketing page is rendered off-screen in a fixed 794x1123 box, so the visible sheet never changes and nothing is clipped.
- All funds use the marketing sheet model in src/components/lamina-mkt (fixed 794px A4 pages, brand colors scoped under `.mkt` in styles.css); the legacy model was removed and FUNDOS_MODELO_MKT is no longer read by the app — one model to maintain.
- Fixed regulatory/contact copy lives only in src/config/textosFixos.ts; the sheet ignores `avisos[]` from JSON.
- Marketing A4 pages distribute normal-flow blocks in flex columns; shared browser measurement fits font/spacing after assets load and before PDF capture, preventing hidden or overlapping text.
- Marketing block availability comes from the fund JSON and includes headings/grid tracks; profile columns and performance series follow the JSON exactly, so optional content never creates empty sections or invented data.
- Dense marketing profiles select a stacked first page through a pure JSON column/row-count helper; only that variant fits its internal table and graph columns, sharing measurement with PDF capture to preserve other layouts.
- Concentration value labels use a shared pure geometry-based placement through Recharts Customized in both sheet models; empty bars and duplicated values are suppressed and accumulated labels move upward to avoid text collisions.
- Stacked chart sizing shares a measured allocator between screen and PDF; weighted heights yield to drawing-area minima, and methodological notes inherit the approved base style; spare height expands profile rows except on waterfall sheets, whose rows are capped (TETO_LINHA_PERFIL_PX) and leave blank space below — keeps approved layouts stable.

- Ops URL prefix comes only from PREFIXO_OPS in src/config/rotas.ts (links use its helpers); route files sit in src/routes/ops/, rename that folder with the constant — keeps migration to a single change.
- Fund grouping per view comes from public/data/categorias.json (group names/order) + manifest fields (classe, mfo_exclusivo, grupo_anbima) via src/lib/visoes.ts; never hardcode group or fund names.
- Cards, sheet navigation and PDF filenames share the display-name resolver in src/lib/visoes.ts, so manifest names stay consistent across individual and ZIP exports.
- Attribution waterfalls come only from the JSON `cascata` windows (the `graficos` field is ignored); omission of windows with warnings is controlled by one constant in src/config/cascata.ts, and waterfall sheets keep the approved base profile font — keeps data rules auditable and approved visuals stable.
- Waterfall-sheet column proportions are scoped to `.mkt-com-cascata`; category labels use a shared single-line measured ellipsis helper — preserves row heights and leaves non-waterfall sheets untouched in screen and PDF.
- Structural indicators render literal JSON `valor` through one shared stacked column chart; their isolated measured allocation preserves waterfall geometry and capped profile rows — keeps approved layouts unchanged.
- The two equity sheets keep header/returns at the approved reference size and band 1 natural; full-width horizontal 100% indicator bars are the only block that yields height (bounded by layout constants) — keeps approved tables legible without changing other sheets.
- Exclusive-fund sheets (performance tipo nivel/cota_ajustada/vol_ewma, via layoutNatural in src/lib/mkt.ts) use the stacked page with the `mkt-natural` class: charts keep fixed CSS heights and skip the measured allocator, profile rows are capped — keeps the 10 approved layouts untouched.
- Attribution tabs resolve each registry block's JSON independently but share the master's category sequence through the pure row-order helper — preserves feeder comparisons without changing contributions or fixed trailing rows.
- Attribution-page waterfalls use a separate pure presentation aggregator over loaded windows; omitted and alternate feeder fees join the remainder — ensures every contribution is retained and chart sums can be checked independently of tables.
- Attribution waterfall axis and category wrapping use browser-safe presentation helpers; charts measure their container and fit all bars without horizontal overflow — preserves round scales and contribution calculations at every width.
- Attribution Excel builds pure per-fund sheet rows with the screen order resolver and dynamically loads ExcelJS only on export — preserves numeric data and avoids adding workbook code to initial page loading.
- Termos page (/ops/termos) reads only public/data/termos/*.json via src/lib/termos.ts (DATA_TERMOS); dates parsed as strings (no Date) and the short/long colour uses ehCurto(dias, limite_cor_dias) — avoids timezone shifts and keeps the threshold data-driven.
- Termos pages (/ops/termos, /eventos, /entradas) share src/components/termos/PaginaTermos.tsx (loading, header, noindex head); sidebar subitem activity uses the pure subitemAtivo() longest-match in menuOps.ts — keeps the three pages consistent and nested paths unambiguous.
- Allocation reads only alocacao.json through the shared Termos query; pure allocation and workbook-row helpers stay separate from the dynamically imported browser Excel writer — keeps exports testable without server writes or recalculating allocations.
- Cotas module (/ops/cotas) is the only signed-in area: ops/cotas/route.tsx (ssr:false) renders PortaoCotas (sign-in form in place of Outlet); access = active row in public.cotas_usuarios matched by JWT email, checked via cotas_meu_papel/cotas_autorizado/cotas_admin — future Cotas tables must use these in RLS; public sign-up is disabled.
- SharePoint path is tenant root site → library BIBLIOTECA_COTAS (src/lib/cotas.ts) → Reportes/Cotas/AAAA/MM/DD, addressed by drive path (no site search); Diagnóstico reports site/library/folder steps with Microsoft error code — matches the real URL.
- SharePoint reads stay in cotas-sharepoint.server.ts through the connector gateway, behind admin-checked functions accepting validated dates/codes; original bytes go directly to private storage, never to browser responses or logs — confines access to the approved folder.
- Cotas imports share cotas-importacao pure validation and cotas-importacao.server persistence; cotas_registrar serializes fund/date writes with a transaction lock and immutable versions, while browser orchestration uses one request per file/day — preserves history and isolates network failures within Worker limits.
- New Cotas migrations must explicitly revoke default anon/authenticated privileges before granting narrowly, and keep a trigger protecting immutable fund fields — the database provisions broad default table grants independently of explicit grants.
- Cotas cash statements use an in-memory OOXML reader and immutable CNPJ/date file batches; latest-file selection and summaries are pure helpers — preserves source history and runs without filesystem dependencies.
- Cotas business-day helpers receive the protected holiday calendar, and all fund reads exclude empty file codes — prevents holidays from generating missing-file alerts and hides inactive registrations.
- Cotas history preserves the initial load in cotas_hist_excel and uses transactional XML-version triggers to update only position fields; admin-only invoker views expose differences and full-history lag — preserves realized flows and secure comparisons.
- History queries and exports use bounded server batches, while the hist workbook layout is built by a pure helper and ExcelJS loads only on export — supports long series without truncation or server filesystem work.
- Genial return validator (/ops/termos/genial) is admin-only via the Cotas gate; files parse in the browser (SheetJS from cdn.sheetjs.com, loaded on demand), are stored by SHA-256 in private bucket termos-genial and rows in immutable termos_genial_uploads; checks live in pure src/lib/genial.ts and match by date+term+quantity, never ticker — keeps validation auditable and history intact.
- Termos phase 3B (admin CSV snapshots, events by contract, date audit, weekly Genial batch) lives in pure src/lib/termos-adm.ts; tables termos_snapshots/correcoes_data/genial_lotes/envio_exclusoes are insert-only (cotas_admin RLS), corrections are overlays keeping the original, and a trigger blocks re-sending an event in another Normal batch — keeps history auditable without touching public/data JSON. Admin CSV due dates accept only dd/mm/aaaa or ISO; past-due lines import and surface as snapshot suspicions; the Genial send defaults to broker 120 and never includes carrying broker 186; Correção batches must reference the corrected batch (DB check).
