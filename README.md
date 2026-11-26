# Butiá Ops & Risks — dados e automações

Este repositório alimenta o app (Lovable). O app só **exibe**; todo cálculo é feito aqui, por scripts Python, e gravado em JSON.

## Mapa de pastas

| Pasta | O que tem |
|---|---|
| `entrada/AAAA-MM/<módulo>/` | arquivos que a equipe sobe todo mês (um subdiretório por módulo) |
| `public/data/<módulo>/AAAA-MM/` | JSONs gerados (o app lê daqui). Meses fechados ficam congelados; versões antigas em `_anteriores/` |
| `scripts/<módulo>/` | código de cada módulo |
| `scripts/comum/` | código compartilhado (leitura da base `hist`, de-para da `support`) |
| `config/<módulo>/` | textos e parâmetros fixos editáveis |
| `.github/workflows/` | automações (rodam sozinhas quando os arquivos de entrada são enviados) |
| `docs/` | documentação de cada módulo |
| `src/` | código do app (Lovable) |

## Módulos
- **laminas** — lâminas dos 15 fundos (ver `docs/laminas.md`).
- **performance** — atribuição de performance (em construção).

## Regra de ouro
Nada é calculado no app. Se um número está errado, corrige-se a entrada ou o script e reprocessa-se o mês.
