# Use the manifest as the master list of funds

The new manifest file lists every month and every fund, with official name, class, "MFO exclusive" flag, benchmark and error count. The app will read it first and use it to organize the site.

## What changes for you

- **Home page grouped by the manifest's class**: Renda Fixa / Crédito, Previdência, Multimercado, Ações (in that order), replacing the hand-made grouping.
- **Official names**: where the manifest has one (today only TOP CP: "Butiá Top CP FIF CIC Renda Fixa"), it shows on the home card, sheet title and browser tab. Others keep the temporary "Butiá + tab name" until filled in.
- **Benchmark**: taken from the manifest; Campeche (no benchmark) hides the benchmark label instead of showing "-". Empty CNPJs are hidden too.
- **Errors**: funds with errors > 0 (today Excellence PREV CIC) get a red "Conferir dados" badge on the home card and a notice at the top of the sheet.
- **MFO exclusive funds**: get an "Exclusivo MFO" tag on the card and the sheet (none today).
- **Latest month**: decided by `competencia_mais_recente` in the manifest; months listed in the manifest are the only ones offered. A month selector appears on the home page when there is more than one.

## Monthly routine

Each month you drop the new month folder plus the updated manifest; nothing else changes.

## Technical details

- Save manifest at `src/data/laminas/manifest.json`; load via static import in `src/lib/laminas.ts`.
- `listarCompetencias()` / latest month read from the manifest (fallback to folder scan if a month is missing from it).
- `nomeFundo()` prefers `nome_oficial` from the sheet JSON, then the manifest, then the fallback.
- Remove the hard-coded `familias` map; group by `classe`, unknown classes go last.
- Home loader merges `index.json` (CNPJ, pending fields) with manifest entries by slug.
- Update AGENTS.md rule: manifest is the source of truth for fund list, class and latest month.
