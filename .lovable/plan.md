# Limpeza: remover o modelo antigo de lâmina (LaminaView)

Nenhum visual, texto ou valor de lâmina muda. Só sai código que não é mais usado.

## O que a busca no projeto mostrou

- `LaminaView` (de `src/components/lamina/Lamina.tsx`) é importado só em 2 lugares: `LaminaFundo.tsx` e `src/lib/pdf/exportar.tsx`. Os dois são a escolha entre modelos.
- `Graficos.tsx` é importado só por `Lamina.tsx` (o modelo antigo). O modelo novo não importa nada dele.
- `RotulosConcentracao` já fica em arquivo próprio (`src/components/lamina/RotulosConcentracao.tsx`) e o modelo novo importa dali. Não precisa mover nada.
- Nenhum teste importa `LaminaView`, `Graficos` ou `Lamina.tsx`.
- `FUNDOS_MODELO_MKT` é usado só em `LaminaFundo.tsx`, `exportar.tsx` e no teste do modelo novo `mkt-lote.test.ts`.

## Será apagado

- `src/components/lamina/Lamina.tsx` inteiro (LaminaView, tabelas antigas, Perfil, EscalaRisco, Folha).
- `src/components/lamina/Graficos.tsx` inteiro: depois de remover GraficoSerie, GraficoComposicao, GraficoEmpilhado, GraficoPorPapel, TITULO_PADRAO e GraficoConcentracao, não sobra nada que alguém use.
- `LaminaFundo.tsx`: a escolha entre modelos. Fica sempre o modelo novo.
- `exportar.tsx`: o caminho do PDF que renderiza `LaminaView` (e o import). O PDF passa a capturar sempre o modelo novo, do mesmo jeito que já captura hoje.
- `styles.css`: regras `.lamina-folha`, `.lamina-cabecalho`, `.lamina-logo`, `.lamina-rodape`, `.lamina-faixa`, `.lamina-titulo-bloco`, `.lamina-tabela*` e `.lamina-captura*`, se a busca confirmar que só o modelo antigo as usa.
- Tipos ou funções usados só pelo modelo antigo, se a busca confirmar que nenhum outro arquivo os usa.

## Será mantido

- `RotulosConcentracao.tsx`, todo o modelo novo (`lamina-mkt/`), `mkt.ts`, `mkt-layout.ts`, nomes de PDF, ZIP.
- `src/config/textosFixos.ts` sem nenhuma alteração. Por isso `FUNDOS_MODELO_MKT` continua no arquivo, e o teste do modelo novo continua usando a lista. O app deixa de consultar a lista.
- JSONs de `public/data`, scripts do GitHub e todos os testes do modelo novo.

## Verificação

1. Captura das 2 páginas dos 15 fundos antes da mudança.
2. Faço as remoções e depois rodo a busca por imports órfãos e a checagem de tipos.
3. Captura depois e comparação pixel a pixel. Esperado: 30/30 idênticas.
4. Gero o ZIP "Baixar todas" e confirmo que tem 15 PDFs, cada um com 2 páginas A4.
5. Todos os testes passando.

## Confirmação: campo `graficos` vazio a partir de novembro (nada será alterado)

A busca no código mostra **um único ponto** do modelo novo que lê `graficos`: `tituloComposicao()` em `src/lib/mkt.ts`. Ela pega o título da composição ("titulo_na_aba" do item com papel "composicao"), e só nos 5 exclusivos.

- Com `graficos: []`, nenhuma lâmina quebra: a leitura é protegida e cai no título padrão "EXPOSIÇÃO POR SETOR".
- Efeito visível a partir de novembro: Alpha 8 continua "EXPOSIÇÃO POR SETOR". **Vila e Jabuticaba passariam de "EXPOSIÇÃO POR CLASSE" para "EXPOSIÇÃO POR SETOR"**. Campeche e MAMC não têm composição.
- Conforme pedido, não altero isso agora. Se quiser, numa próxima etapa o título pode vir de outro campo do JSON ou de uma lista fixa por fundo.
- O tipo `graficos` de `src/lib/laminas.ts` também é lido pelo modelo antigo. Ele sai junto com o modelo antigo só se nada mais o usar.
