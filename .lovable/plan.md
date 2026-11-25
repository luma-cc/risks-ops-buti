# Lote 4: 5 fundos exclusivos no modelo novo

Fundos: alpha-8-fia, campeche-fia, mamc-fia, vila-fim-cp e jabuticaba-fim. Depois deste lote, os 15 fundos usam o modelo novo.

## Como a lâmina antiga desenha hoje (para comparar)

O modelo antigo não lê `grafico_performance`. Ele desenha a partir da lista `graficos[]` do Excel, conforme o tipo de cada gráfico:

- **nivel (Alpha 8), cota_ajustada (Campeche, MAMC) e vol_ewma (Vila, Jabuticaba):** nos 5 fundos, o gráfico de performance vem do Excel marcado como "outro" ("RENTABILIDADE HISTÓRICA", "COTA AJUSTADA X PATRIMÔNIO LÍQUIDO", "VOLATILIDADE ANUALIZADA"). Esse tipo não tem desenho, então **hoje nenhum gráfico de performance aparece** nessas 5 lâminas. Não existe tratamento antigo para reproduzir. O desenho será o descrito abaixo.
- **Composição:** usa a cópia do Excel (`graficos[]`), não `d.composicao`.
  - Título: o do Excel, "EXPOSIÇÃO POR SETOR" (Alpha 8) ou "EXPOSIÇÃO POR CLASSE" (Vila, Jabuticaba).
  - Desenho: pizza cheia, sem furo, quando o Excel é uma pizza. A pizza mostra só as fatias positivas.
  - Legenda: lista todos os itens a partir de 0,05% em valor absoluto, inclusive negativos, com bolinha cinza para os que não estão na pizza.
  - `sem_legenda`: **ignorado**, a legenda aparece sempre.
  - Os itens do Excel não batem com `d.composicao`. O Vila tem "CDI +" negativo e "Caixa e provisões", e o Jabuticaba tem "Fundos Multimercados".
- **Risco:** a escala 1–5 sempre aparece. Sem nível, mostra "Nível de risco pendente de preenchimento".
- **Aviso legal:** o modelo antigo mostra `avisos[]` do JSON, que está **vazio** nos 5 fundos. Hoje, essas lâminas não têm aviso legal no rodapé.

## O que será feito

1. Acrescentar os 5 slugs em `FUNDOS_MODELO_MKT`.
2. **Página 1, coluna esquerda:** gráfico de performance no tamanho natural e, abaixo, a composição quando houver. Sem composição, a coluna fica com espaço em branco.
   - **nivel:** linhas Fundo e Ibovespa, eixo Y com 1 casa ("1,0 … 2,5"), eixo X em anos, cores do Top CP. Título "Performance".
   - **cota_ajustada:** linha "Cota ajustada" (R$ com 2 casas) e, logo abaixo, um **gráfico pequeno de Patrimônio com eixo próprio** (R$ em milhões). Escolho este formato porque as escalas são muito diferentes: uma área ao fundo, sem eixo próprio, não daria para ler. Sem benchmark. Título "Cota ajustada".
   - **vol_ewma:** linha "Volatilidade anualizada (EWMA)", eixo Y em % com 1 casa. Título "Volatilidade (EWMA)".
   - **Em todos:** a nota do JSON em itálico cinza embaixo, como no Top CP.
   - **Séries longas:** amostragem semanal só no desenho, sempre mantendo o último ponto, de 30/10/2026.
3. **Composição** a partir de `d.composicao`. Títulos "Exposição por setor" (Alpha 8, Campeche e MAMC quando vier) e "Exposição por classe" (Vila, Jabuticaba), os mesmos do modelo antigo.
   - **Rosca:** pelo menos 150 px de diâmetro e uma cor diferente por fatia, nos azuis da paleta do Fundamental, com cinza fixo para "Outros" e resíduo.
   - **Fatias pequenas:** abaixo de 0,5%, a fatia não tem rótulo na rosca, mas continua na legenda. Itens de 0% (Outros do Alpha 8) também ficam na legenda, com "0,0%".
   - **Legenda:** em grade, com o nome à esquerda e o % à direita, 18 px por linha. Nomes longos quebram em 2 linhas.
   - **`sem_legenda`:** como o modelo antigo ignora o campo, a legenda aparece também no Vila e no Jabuticaba. É a única forma de as fatias minúsculas ficarem visíveis.
4. **Página 1, coluna direita:** perfil e cartão de Patrimônio no tamanho natural, com o mesmo teto de linha dos Excellence. As linhas não esticam e o espaço que sobrar fica em branco.
   - **Topo e rentabilidades:** iguais ao Top CP e ao Debêntures. Nada é reduzido.
5. **Página 2:** seções de texto na ordem do JSON, inclusive IOF. O `destaque` do Vila e do Jabuticaba aparece como faixa azul, como no Plus.
   - **RISCO:** só o texto, sem escala e sem rótulo.
   - **Sem Morningstar e sem prêmios.**
6. **Aviso legal:** uso o texto padrão de textosFixos, com a frase de impostos, porque a lâmina antiga não tem nenhum aviso para copiar. Se preferir a versão sem a frase de impostos, troco em uma linha.
7. **PDFs:** gerar os 5 PDFs e o ZIP "Baixar todas" com os 15.

## Verificação

- **Lâminas aprovadas:** captura das 2 páginas dos 10 fundos antes e depois, com comparação pixel a pixel.
- **Os 5 fundos novos:**
  - (a) 2 páginas A4, sem corte nem sobreposição;
  - (b) fontes a partir de 7,5 pt e tabelas do mesmo tamanho do Top CP;
  - (c) valores dos gráficos conferidos com o JSON, incluindo o último ponto.
- **Testes novos:** escolha do título e do formato por tipo de gráfico, amostragem que mantém o último ponto, e legenda com as fatias abaixo de 0,5%.

## Código que fica sem uso no modelo antigo (não será apagado agora)

- `src/components/lamina/Lamina.tsx`: a lâmina inteira (LaminaView, tabelas, Perfil, EscalaRisco, Folha).
- `src/components/lamina/Graficos.tsx`: GraficoSerie, GraficoComposicao, GraficoEmpilhado, GraficoPorPapel, TITULO_PADRAO e GraficoConcentracao. O RotulosConcentracao continua em uso pelo modelo novo.
- A escolha entre os dois modelos em `LaminaFundo.tsx`, que passa a sempre escolher o modelo novo.
- O caminho do PDF que captura o modelo antigo.

## Detalhes técnicos

- `Performance` em LaminaMarketing.tsx ganha formatos por `tipo`: nivel 1 casa, cota em R$ 2 casas, vol em % 1 casa. O mini-gráfico de PL só aparece quando `pl` existir. Os títulos saem de um mapa puro em `src/lib/mkt.ts`.
- `amostrarSerie(datas, series)` pura: o último ponto de cada semana mais o último ponto da série.
- `corSetor` passa a valer para os fundos novos. O Fundamental continua como está e o PALETA dos aprovados fica igual.
- Classe de página `mkt-natural` para os 5: gráficos sem flex:1, perfil com `mkt-perfil-teto`. Ela não toca nas regras dos 10 aprovados.
- RISCO: a escala só aparece com `nivel_risco_1_a_5` preenchido, o que já é a regra do `blocosMarketing().risco`. Vou confirmar que não sobra rótulo solto.
