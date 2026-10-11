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

- src/data/laminas/manifest.json is the source of truth for fund list, class, official name, MFO flag, error count and latest month; per-fund JSON supplies the sheet content.
- Fund sheet data lives as static JSON in src/data/laminas/<AAAA-MM>/ (loaded via import.meta.glob) — works in SSR and client without a backend; never overwrite past months.
- Charts render by `papel` via GraficoPorPapel — one generic component set serves all 15 funds.
