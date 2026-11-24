# Lâmina marketing para os 3 fundos Excellence (cascata de atribuição)

## Como funciona hoje
- A coluna esquerda da página 1 decide o que desenhar com `blocosMarketing()` (src/lib/mkt.ts): cada gráfico (Performance, Concentração, Composição) só aparece se o JSON tiver dados. Bloco ausente some e os restantes dividem a altura.
- `variantePagina1()` escolhe "atual" ou "empilhada" (mais de 2 colunas ou 14+ linhas). Os Excellence têm perfil de 2 colunas (Fundo, CDI), então ficam na variante "atual".
- Biblioteca de gráficos: **Recharts** (a mesma de todos os outros). A cascata será feita com ela: `BarChart layout="vertical"` com barras empilhadas (parte invisível = acumulado anterior + parte visível = valor) e `ReferenceLine` vertical tracejada para o CDI.

## Dados de outubro conferidos
- excellence-cic: mensal OK (11 itens), 12m com aviso → só mensal.
- excellence-prev-fim: mensal OK (10 itens), 12m com aviso → só mensal.
- excellence-prev-cic: as duas com aviso → nenhuma cascata; tabela de perfil ocupa o espaço.

## O que muda
1. `FUNDOS_MODELO_MKT` ganha excellence-cic, excellence-prev-fim, excellence-prev-cic.
2. Nova constante `CASCATA_OMITIR_SE_AVISO = true` em src/config.
3. `blocosMarketing()` ganha `cascataMensal` / `cascata12m`: presentes se houver itens e (constante false ou sem erro/aviso). Campo `graficos` do JSON ignorado.
4. Função pura `serieCascata(janela)`: monta início/fim de cada barra na ordem do JSON + linha "Total"; marca positivo, negativo e ajuste.
5. Componente `GraficoCascata` (Recharts horizontal): positivas na cor primária, negativas no azul secundário já usado, "Outros" (ajuste) em tom claro listrado, Total em azul escuro; valores "1,16%" ao lado da barra; rótulos de categoria ≥ 7,5 pt sem rotação; linha tracejada "CDI 1,07%".
6. Títulos "Atribuição de performance — mês" / "— 12 meses" no estilo dos demais, subtítulo cinza (mês de competência / "últimos 12 meses").
7. Altura: as cascatas dividem a coluna proporcionalmente ao número de itens, mínimo 150 px de área de desenho cada, reaproveitando o alocador medido já existente (mesmo na tela e no PDF). Sem cascatas: comportamento de bloco ausente.
8. Aviso só na tela, acima da lâmina: "Atribuição <mensal/12 meses> não fecha com o total — bloco omitido no PDF. Revisar no cockpit." (não entra na captura do PDF).
9. Página 2, escala de risco, Morningstar, prêmios, aviso legal completo: já seguem o JSON e textosFixos — apenas conferir.

## Verificação
- Testes: lista exata de slugs; omissão esperada por fundo com a constante true; com false desenha "Outros"; série da cascata (acumulados e total); formato "-0,37%"; janela vazia sem aviso.
- Playwright + PDFs dos 3 fundos e ZIP com 15: (a) 2 páginas A4 sem corte/sobreposição, (b) fonte mínima ≥ 7,5 pt, (c) fonte da tabela de perfil ≤ +15% da variante atual do Top CP, (d) comparação pixel a pixel dos 5 fundos aprovados antes/depois.
- Nomes: Lamina_<nome_interno>_<AAAA-MM>.pdf.
