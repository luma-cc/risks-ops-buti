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
- Modules are declared only in src/config/modulos.ts; the sidebar and home cards render from it.
- Charts render by `papel` via GraficoPorPapel — one generic component set serves all funds; LaminaView visuals must not change for navigation work.
- PDF/ZIP export runs fully in the browser (src/lib/pdf): each sheet page is rendered off-screen at the on-screen 900px layout and scaled into a fixed 794x1123 box, so the visible LaminaView never changes and nothing is clipped.
- Marketing sheet model lives in src/components/lamina-mkt (fixed 794px A4 pages, brand colors scoped under `.mkt` in styles.css); funds opt in via FUNDOS_MODELO_MKT in src/config/textosFixos.ts, others keep LaminaView — lets each fund migrate after validation.
- Fixed regulatory/contact copy lives only in src/config/textosFixos.ts; the sheet ignores `avisos[]` from JSON.
- Marketing A4 pages distribute normal-flow blocks in flex columns; shared browser measurement fits font/spacing after assets load and before PDF capture, preventing hidden or overlapping text.
