#!/usr/bin/env bash
# Processa os snapshots do ADM (entrada/termos/adm/AAAA-MM-DD.csv) e, se houver, os Alocacao.csv (entrada/termos/alocacao/AAAA-MM-DD.csv).
# Base com o cadastro (support): a base_laminas_hist.xlsx mais recente. Variável: PERMITIR=true grava mesmo com erros. Rodar da raiz do repositório.
set -e
[ -f entrada/termos/base/entradas.csv ] || { echo "ERRO: falta entrada/termos/base/entradas.csv (carga histórica)"; exit 1; }
ls entrada/termos/adm/*.csv >/dev/null 2>&1 || { echo "ERRO: nenhum arquivo em entrada/termos/adm/ (nome: AAAA-MM-DD.csv, a data é a de referência do ADM)"; exit 1; }
python scripts/termos/testar.py
args=(--raiz entrada/termos --saida public/data/termos)
[ "$PERMITIR" = "true" ] && args+=(--permitir-erros)
python scripts/termos/motor.py "${args[@]}"
python scripts/termos/alocacao.py --raiz entrada/termos --saida public/data/termos
