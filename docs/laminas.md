# Módulo Lâminas

## Rotina mensal
1. Atualizar a planilha `base_laminas_hist.xlsx` (abas cockpit, performance, hist, support, aux, ajustes) e os 2 CSVs de informações relevantes (`informacoes_relevantes_fundamental-cic.csv`, `informacoes_relevantes_long-biased-fia.csv`).
2. Subir os 3 arquivos em `entrada/AAAA-MM/laminas/` (Add file → Upload files).
3. A automação **"Atualizar lâminas"** roda sozinha (aba Actions) e grava os JSONs em `public/data/laminas/AAAA-MM/`.
4. No Lovable: *Update preview* e, quando aprovado, *Publish*.

## Refazer um mês já gerado
Actions → "Atualizar lâminas" → Run workflow → `regerar` = `todos` (ou os slugs separados por vírgula). A versão anterior fica em `_anteriores/`.

## Onde mexer
- Regras de cálculo: `scripts/laminas/aplicar_motor.py` e arquivos vizinhos.
- Textos fixos da página 2: `config/laminas/textos_fixos.json`.
- Fundo novo: ver o documento "Lâminas Butiá: metodologia, regras de preenchimento e rotina mensal" (fundo novo exige também subir `entrada/AAAA-MM/laminas/AAAA-MM.xlsx`).

## Código compartilhado
`scripts/comum/motor_lamina.py` lê a base `hist`; `scripts/comum/depara.py` lê o de-para da `support`. Outros módulos reutilizam os dois.
