#!/usr/bin/env bash
# Processa as lâminas de cada mês que tem entrada/AAAA-MM/laminas/base_laminas_hist.xlsx.
# Variáveis: REGERAR ("todos" ou slugs), PERMITIR ("true" grava mesmo com erros).
# Rodar a partir da raiz do repositório.
shopt -s nullglob
meses=()
for d in entrada/*/; do
  m=$(basename "$d")
  [[ "$m" =~ ^[0-9]{4}-[0-9]{2}$ ]] || continue
  [ -f "entrada/$m/laminas/base_laminas_hist.xlsx" ] && meses+=("$m")
done
[ ${#meses[@]} -gt 0 ] || { echo "nada encontrado (esperado entrada/AAAA-MM/laminas/base_laminas_hist.xlsx)"; exit 1; }
mapfile -t meses < <(printf '%s\n' "${meses[@]}" | sort -u)
for mes in "${meses[@]}"; do
  echo "=== $mes"
  base="entrada/$mes/laminas/base_laminas_hist.xlsx"
  excel="entrada/$mes/laminas/$mes.xlsx"   # opcional: só necessário quando entra fundo novo em relação ao mês anterior
  margs=(--hist "$base" --pasta "public/data/laminas/$mes" --csv-dir "entrada/$mes/laminas")
  [ "$PERMITIR" != "true" ] && margs+=(--exigir-sem-erros)
  if [ -f "$excel" ]; then
    args=(--saida public/data/laminas)
    [ "$PERMITIR" != "true" ] && args+=(--exigir-sem-erros)
    if [ -n "$REGERAR" ]; then args+=(--regerar "$REGERAR"); else args+=(--pular-existentes); fi
    python scripts/laminas/extrair_laminas.py "$excel" "${args[@]}" || exit 1
    echo "--- motor ($mes)"
    [ -n "$REGERAR" ] && margs+=(--regerar)
    python scripts/laminas/aplicar_motor.py "${margs[@]}" || exit 1
  elif [ ! -f "public/data/laminas/$mes/index.json" ]; then
    python scripts/laminas/criar_mes_base.py --hist "$base" --mes "$mes" --saida public/data/laminas || exit 1
    python scripts/laminas/aplicar_motor.py "${margs[@]}" || exit 1
  elif [ -n "$REGERAR" ]; then
    echo "--- refazendo $mes (motor sobre o JSON existente)"
    python scripts/laminas/aplicar_motor.py "${margs[@]}" --regerar || exit 1
  else
    echo "$mes já existe (congelado): pulado"
  fi
done
# cascatas das lâminas vêm da atribuição de performance (se o mês ainda não foi gerado lá, o passo avisa e não mexe em nada)
python scripts/laminas/injetar_cascata.py || { echo "ERRO: cascata das lâminas não fechou (veja as linhas ERRO acima)"; exit 1; }
