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

## Etapa 1 (antes da limpeza): título da composição vem do JSON

Em `tituloComposicao()` (`src/lib/mkt.ts`), a ordem de leitura passa a ser:
1. `composicao.titulo` do JSON ("Exposição por setor" ou "Exposição por classe");
2. se não existir, o `titulo_na_aba` do item "composicao" de `graficos` (como hoje);
3. se não existir, o título padrão atual ("EXPOSIÇÃO POR SETOR").

Mantém a caixa alta e a limpeza de espaços. Acrescenta `titulo?` ao tipo da composição. Nenhuma outra mudança.
O teste de `tituloComposicao` passa a cobrir os 3 casos.
Outubro não tem o campo novo, então segue pelo caminho 2 e fica igual. A comparação de pixels confirma isso.

## Campo `graficos` vazio a partir de novembro

Depois da Etapa 1, o único ponto do modelo novo que lê `graficos` (`tituloComposicao`) fica em segundo lugar na ordem de leitura. Com `graficos: []`, nenhuma lâmina quebra. Vila e Jabuticaba mantêm "EXPOSIÇÃO POR CLASSE" desde que o JSON traga `composicao.titulo`.
