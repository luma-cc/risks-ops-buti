# Módulo Atribuição de performance

Substitui as abas `performance` e `hist_perf` do cotas_mensal e a agregação do cockpit que alimenta as cascatas (páginas de atribuição e lâminas) e a aba performance que alimentava a exposição por classe.

## Rotina mensal
1. No fechamento, gerar no Lote45 os txts `*_HistoricalBookperformance.txt` (um por fundo).
2. Subir em `entrada/AAAA-MM/performance/` (Add file → Upload files). Histórico de vários meses vai em `entrada/historico-AAAA/performance/`, com os meses inteiros dentro de cada arquivo.
3. A automação **"Atualizar atribuição de performance"** roda sozinha e grava em `public/data/performance/AAAA-MM/` (`atribuicao.json`, `janelas.json`, `conferencia.json`), atualiza `public/data/performance/manifest.json` e **grava a cascata nas lâminas** (ver abaixo).
4. A base (`support` e `hist`) vem de `entrada/AAAA-MM/laminas/base_laminas_hist.xlsx` do mesmo mês (se não houver, usa a mais recente).
5. Ler os avisos no log da automação (aba Actions). Erros impedem a gravação.

## A aba support (como o motor a lê)
- **Cadastro dos fundos:** por **cabeçalho da linha 2**: `cod performance Lote45`, `cod carteira`, `Benchmark`, `feeder`, `excl.`, `single` (opcional: `master`). Se algum sumir ou mudar de nome, o motor para com erro dizendo qual.
- **De-paras:** por marcador `[DEPARA] NOME` em uma célula (o mesmo padrão das lâminas): cabeçalho na linha de baixo, dados abaixo, até a primeira linha vazia ou o próximo marcador. Pode inserir linhas e mover as tabelas sem quebrar nada.
  - `[DEPARA] BOOK_CATEGORIA` — book do Lote45 → categoria (primeira ocorrência vale).
  - `[DEPARA] BOOK_EXCELLENCE` — books do Excellence FIM e Excellence Prev FIM → categoria.
  - `[DEPARA] SETOR_TICKER` — ticker → setor (Debêntures INFRA).
  - Enquanto o marcador não existir, o motor usa a posição antiga (H51:I170, H172:I185, L51:M400) **só se os títulos antigos ainda estiverem no lugar**, e avisa no log. Se não achar nem o marcador nem os títulos, para com erro.

## Regras
- **Fundo do txt → tag:** `cod performance Lote45` → `cod carteira`.
- **Book sem categoria:** com PnL desprezível (< R$ 1,00) é só aviso; acima disso é **erro** (completar o de-para na support).
- **Exceções de categoria:** Debêntures INFRA (setor pelo ticker), Vila ("Sem Rating" = Crédito), Excellence FIM e Excellence Prev FIM (tabela própria).
- **PnL diário** = PnL da posição + PnL dos trades − carrego, dividido pelo PL do dia anterior (hist). Carrego de caixa/CDI/IMA-B 5 descontado conforme a planilha (exceto Plus, Top CP, Top Prev FIFE e Debêntures); em Vila volta para Bolsa tático, e em Excellence FIM, Excellence Prev FIM e Jabuticaba volta para Caixa.
- **Despesas ADM.** é exatamente o que vem do Lote45; a categoria dos books "Custos e provisões"/"Default" é a que a support definir.
- **Taxas e provisões (fora do Lote45):** diferença entre a cota e o que o Lote45 explica. Nunca é escondida em outra categoria; aviso quando passa de 0,05% no mês.
- **Master-feeder (CIC):** sai da support: `single` = Não e `excl.` = Não definem a estrutura; `feeder` = Sim é o CIC; o master é o outro fundo com o mesmo prefixo de `cod carteira` (até o último `_`). O CIC repete a atribuição do master, com retorno e benchmark próprios; a diferença aparece na linha **"Diferença master → CIC (taxas do CIC)"** e a soma fecha com a cota do CIC.
- **Benchmark:** o primeiro da coluna `Benchmark` da support (CDI, IMA-B 5, Ibovespa...).
- **Janelas** (Mês, Ano, 6m, 12m, 24m): ligação de Carino entre os meses; a soma das categorias é igual ao retorno acumulado da janela. Janela sem histórico completo aparece como incompleta.
- **Conferência entre módulos:** `conferir_modulos.py` compara o retorno mensal do fundo e do benchmark com a lâmina (tolerância 1e-9) e grava `conferencia.json`.
- **Fundos pendentes:** `config/performance/fundos.json` → `pendentes`.

## Cascata das lâminas (fase 2)
- Os fundos que mostram cascata na lâmina estão em `config/performance/fundos.json` → `cascata_laminas`. A aba `cockpit` **não é mais usada** para isso.
- `scripts/laminas/injetar_cascata.py` grava `cascata` (janelas `mensal` e `12m`) no JSON da lâmina a partir do `janelas.json`: categorias da maior para a menor, depois "Taxas e provisões (fora do Lote45)" (ou "Diferença master → CIC") e "Despesas ADM." por último. Não existe "Outros".
- O passo roda no fim dos dois workflows e pode rodar várias vezes, em qualquer ordem. Se a atribuição do mês ainda não existe, avisa e não mexe em nada.
- Conferência: o total da cascata tem que ser igual ao retorno do fundo na lâmina, e a soma das categorias igual ao total. Se não for, **não grava** e o workflow fica vermelho (linhas `ERRO` no log). O benchmark é sempre o da própria lâmina.
- Janela incompleta (12m sem 12 meses): não grava e avisa; a lâmina mantém o que já tinha.

## Exposição por classe das lâminas (Vila e Jabuticaba)
- A rosca vem dos txts, não mais da aba `performance` da base: a atribuição guarda, por fundo, a posição por categoria no último dia do mês (`exposicao_final` no `atribuicao.json`) e o PL da hist na mesma data.
- `injetar_cascata.py` divide posição por PL, agrupa pelo de-para `[DEPARA] EXPOSICAO_CLASSE` da support (os fundos que mostram a rosca são os que aparecem nesse de-para) e grava `composicao` na lâmina. Posições negativas ficam fora da rosca e o resto é reescalado a 100%, como antes.
- Se a data da posição nos txts não for a competência da lâmina, não grava e avisa. Se a rosca mudar mais de 0,01 p.p. em relação à anterior, avisa.
- As abas `cockpit`, `performance` e `hist_perf` não são mais lidas por nenhum passo do pipeline e podem sair da base.

## Reprocessar
Actions → "Atualizar atribuição de performance" → Run workflow → `regerar` = true.
