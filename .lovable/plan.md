# Lote 3 — Fundamental CIC e Long Biased FIA no modelo novo

## O que encontrei nos dados de outubro (diferente do pedido)
1. **Cascata do Long Biased já está corrigida**: a janela mensal chega sem aviso e sem erro, com "Outros" = +0,07 p.p. (não +9,31). Com a regra atual, ela **vai aparecer** embaixo dos indicadores. O caso "só indicadores + aviso Revisar no cockpit" será validado com dados simulados nos testes.
2. **Não há "¹" na tabela de rentabilidade** do Long Biased: os anos 2020–2024 vêm sem marcador. Não vou inventar marca; a nota "¹" aparece no rodapé como vem no JSON. Se quiser o marcador nos anos anteriores à incorporação, isso precisa vir do cockpit.
3. **A lâmina atual (LaminaView) não mostra "notas_evento"** — o campo é ignorado hoje, assim como "ajustes_serie". Proposta: no modelo novo, mostrar o texto de notas_evento como nota adicional logo após notas[], mesma fonte e estilo, texto literal do JSON. ajustes_serie continua ignorado.

## Coluna esquerda da página 1
```text
Fundamental (sem cascata)        Long Biased (com cascata mensal)
+----------------------+         +-----------+-----------+
| Indicadores (título) |         | Concentr. | Governança|
| Concentração         |         +-----------+-----------+
| Governança           |         | Mkt Cap   | Liquidez  |
| Market Cap           |         +-----------+-----------+
| Liquidez             |         | Atribuição — mês      |
| (dividem a altura)   |         | (cascata, mín. 150px) |
+----------------------+         +-----------------------+
```
- Fundamental: 4 cartões empilhados, altura dividida igualmente pelo alocador medido já existente; barras mais espessas e espaçamento maior para preencher a coluna; fonte no máximo +15% da base.
- Long Biased: grade 2×2 compacta em cima (altura natural), cascata ocupa o resto (mínimo 150 px). Se a cascata for omitida por aviso, cai no layout do Fundamental.
- Coluna direita: perfil com o teto de linha do lote 2 (1,25× Top CP) e espaço em branco no fim.

## Bloco "Indicadores estruturais da carteira"
- Cartão por grupo, na ordem do JSON; rótulo em caixa alta espaçada; linhas nome | barra | "37,36%".
- Valores já em percentual: sem ×100, sem normalizar, sem categoria de resto.
- Escala 0–100% comum aos 4 grupos; barras na cor principal, "Caixa" em tom neutro claro; fonte ≥ 7,5 pt.
- Ausente se não houver grupos.

## Verificação e entrega
- Pixels dos 8 aprovados (2 páginas cada) antes/depois: idênticos.
- Testes: valores 37,36% (não 3.736%), soma < 100 sem complemento, bloco ausente sem grupos, omissão simulada da cascata → layout empilhado, slugs.
- Conferir 2 páginas A4 sem corte, fontes ≥ 7,5 pt; gerar 2 PDFs (Lamina_<nome_interno>_2026-10.pdf) e ZIP com os 15.

## Detalhes técnicos
- FUNDOS_MODELO_MKT + fundamental-cic, long-biased-fia.
- mkt.ts: tipo IndicadoresEstruturais, blocosMarketing().indicadoresEstruturais, formatação pct2 sem escala; variantePagina1 continua empilhada.
- Novo componente IndicadoresEstruturais.tsx em lamina-mkt; classes .mkt-indicadores (modo pilha/grade) em styles.css escopadas, sem tocar regras existentes.
- mkt-layout.ts: alocador inclui data-grafico="indicadores" (peso por cartão no modo pilha; altura natural no modo grade).
- notas_evento renderizado após notas[] só no modelo novo.
