#!/usr/bin/env bash
# Processa a atribuição de todas as pastas entrada/*/performance/ que tenham txts.
# Os txts podem ser de um mês (entrada/AAAA-MM/performance/) ou de vários meses (ex.: entrada/historico/performance/):
# o motor identifica os meses pelas datas dentro dos arquivos.
# Base (support + hist): entrada/AAAA-MM/laminas/base_laminas_hist.xlsx do mesmo mês; senão, a mais recente.
# Variáveis: REGERAR=true refaz meses já processados; PERMITIR=true grava mesmo com erros. Rodar da raiz do repositório.
shopt -s nullglob
bases=(entrada/*/laminas/base_laminas_hist.xlsx)
[ ${#bases[@]} -gt 0 ] || { echo "nenhuma base_laminas_hist.xlsx encontrada em entrada/*/laminas/"; exit 1; }
mais_recente=$(printf '%s\n' "${bases[@]}" | sort | tail -1)
achou=0
for dir in entrada/*/performance/; do
  txts=("$dir"*.txt); [ ${#txts[@]} -gt 0 ] || continue
  achou=1; m=$(basename "$(dirname "$dir")")
  base="entrada/$m/laminas/base_laminas_hist.xlsx"; [ -f "$base" ] || base="$mais_recente"
  echo "##### $dir (base: $base)"
  args=(--base "$base" --txt-dir "$dir" --saida public/data/performance)
  [ "$PERMITIR" != "true" ] && args+=(--exigir-sem-erros)
  [ "$REGERAR" = "true" ] && args+=(--regerar)
  python scripts/performance/atribuicao.py "${args[@]}" || exit 1
done
[ $achou -eq 1 ] || { echo "nada encontrado (esperado entrada/<pasta>/performance/*.txt)"; exit 1; }
# janelas: recalcula para todos os meses processados (a ligação depende de todo o histórico)
for d in public/data/performance/*/; do
  m=$(basename "$d"); [[ "$m" =~ ^[0-9]{4}-[0-9]{2}$ ]] || continue
  [ -f "$d/atribuicao.json" ] && python scripts/performance/janelas.py --saida public/data/performance --mes "$m"
done
# conferência: retornos mensais (fundo e benchmark) idênticos entre Lâminas e Atribuição
python scripts/performance/conferir_modulos.py
python scripts/performance/indice.py --saida public/data/performance
# fase 2: cascatas das lâminas vêm daqui (config/performance/fundos.json -> cascata_laminas). Só grava se o total fechar com o retorno do fundo.
python scripts/laminas/injetar_cascata.py || { echo "ERRO: cascata das lâminas não fechou (veja as linhas ERRO acima); as demais saídas foram gravadas"; exit 1; }
