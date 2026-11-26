# Módulo Atribuição de performance

Substitui as abas `performance` e `hist_perf` do cotas_mensal e a agregação do cockpit que alimenta as cascatas.

## Rotina mensal
1. No fechamento, gerar no Lote45 os txts `*_HistoricalBookperformance.txt` (um por fundo).
2. Subir em `entrada/AAAA-MM/performance/` (Add file → Upload files).
3. A automação **"Atualizar atribuição de performance"** roda sozinha e grava em `public/data/performance/AAAA-MM/` (`atribuicao.json` e `janelas.json`) e atualiza `public/data/performance/manifest.json`.
4. A base (`support` e `hist`) vem de `entrada/AAAA-MM/laminas/base_laminas_hist.xlsx` do mesmo mês (se não houver, usa a mais recente).
5. Ler os avisos no log da automação (aba Actions). Erros impedem a gravação.

## Regras
- **Fundo do txt → tag:** support, coluna H (nome do arquivo do Lote45) → coluna P (cod carteira).
- **Book → categoria:** support, H51:I170. Exceções: Debêntures INFRA (setor pelo ticker, L:M), Vila ("Sem Rating" = Crédito), Excellence FIM e Excellence Prev FIM (tabela H172:I185).
- **Book sem categoria:** com PnL zero é só aviso; com PnL diferente de zero é **erro** (completar o de-para na support).
- **PnL diário** = PnL da posição + PnL dos trades, dividido pelo PL do dia anterior (hist). Carrego de caixa/CDI/IMA-B 5 descontado conforme a planilha (exceto Plus, Top CP, Top Prev FIFE e Debêntures); em Vila volta para Bolsa tático, e em Excellence FIM, Excellence Prev FIM e Jabuticaba volta para Caixa.
- **Despesas ADM.** é exatamente o que vem do Lote45.
- **Taxas e provisões (fora do Lote45):** diferença entre a cota e o que o Lote45 explica. Nunca é escondida em outra categoria; aviso quando passa de 0,05% no mês.
- **Feeders (CIC):** mesma atribuição do master (config `feeders` em `config/performance/fundos.json`), com retorno e benchmark do próprio CIC; a diferença de retorno master → CIC aparece na linha **"Diferença master → CIC (taxas do CIC)"**, e a soma das categorias fecha com a cota do CIC.
- **Conferência entre módulos:** `conferir_modulos.py` compara o retorno mensal do fundo e do benchmark com a lâmina (tolerância 1e-9) e grava `conferencia.json`; divergência aparece no log como DIVERGÊNCIA.
- **Benchmark:** o primeiro da coluna Benchmark da support (por exemplo CDI, IMA-B 5, Ibovespa).
- **Janelas** (Mês, Ano, 12m, 24m, Desde o início): ligação de Carino entre os meses; a soma das categorias é igual ao retorno acumulado da janela. Janela sem histórico completo aparece como incompleta.
- **Fundos pendentes:** `config/performance/fundos.json`.

## Reprocessar
Actions → "Atualizar atribuição de performance" → Run workflow → `regerar` = true.
