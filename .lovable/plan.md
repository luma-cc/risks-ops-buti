# Ampliar o modelo de lâmina para quatro fundos

## Escopo
- Incluir `plus-cp-rf`, `top-prev-fife`, `top-prev-icatu` e `debentures-infra-rf` no modelo `LaminaMarketing`.
- Preservar o conteúdo e o visual aprovado do Top CP, incluindo títulos, sobrescritos e distribuição das duas páginas.
- Os outros dez fundos continuam no `LaminaView`, sem alterações. Não modificar os JSONs nem os meses anteriores.

## Seleção do modelo
Usar a lista **já existente** `FUNDOS_MODELO_MKT`, em `src/config/textosFixos.ts`, como única configuração. Ela passará a conter os cinco slugs: Top CP e os quatro deste lote. Não escolher o modelo pela presença de campos.

`LaminaFundo` e a captura de PDF consultam essa mesma lista; o ZIP já chama a geração individual de cada fundo. Assim, acrescentar um slug à lista seleciona o novo modelo tanto na tela quanto nas duas modalidades de exportação, sem duplicar componentes.

## Blocos opcionais e dados
| Bloco | Comportamento |
| --- | --- |
| Cabeçalho | Nos fundos novos, usar os dados do JSON para nome, CNPJ e benchmark; omitir informação ausente, sem inventar nomes. Preservar a apresentação atual do Top CP. |
| Rentabilidade anual/mensal | Mostrar somente tabelas com dados; manter o filtro `exibir_na_lamina` da mensal. Sem tabelas, não deixar título ou faixa vazia. |
| Perfil risco × retorno | Mostrar todas as colunas de `colunas`, na ordem do JSON, incluindo as quatro do Debêntures. Manter as linhas, patrimônio e nota metodológica disponíveis. |
| Performance | Mostrar quando houver datas e séries; desenhar uma linha por série, com cor distinta e legenda. Exibir a nota do JSON em itálico abaixo. Sem dados, remover também o título e o espaço reservado. |
| Morningstar | Mostrar somente quando `morningstar_estrelas` não for nulo; manter o marcador `²` e não criar classificação. |
| Concentração/composição | Mostrar somente quando houver faixas/itens. Se apenas um gráfico existir, não reservar uma coluna vazia. Preservar os rótulos de rating, incluindo `BBB` e `<BBB`, com espaço para leitura. |
| Seções de texto | Respeitar conteúdo, ordem e lado do JSON. Seções sem texto não geram títulos vazios; seções repetidas com conteúdo são preservadas. |
| Escala de risco | Mostrar somente com `nivel_risco_1_a_5` não nulo; não substituir por um nível padrão. Se houver texto de risco sem escala, preservar o texto. |
| I.R. e alerta | Respeitar trechos já separados em `secoes_texto` e `destaque`; manter a separação do formato legado do Top CP, sem perder nem duplicar texto. |
| Prêmios | Não mostrar faixa vazia quando não houver prêmios. Quando existirem, centralizar e manter até os cinco mais recentes, do mais antigo ao mais novo. |
| Notas | Mostrar somente as existentes, sem reprocessar os caracteres `¹` e `²` recebidos. |

Valores numéricos nulos continuam como `—`. Um valor nulo não vira zero nem dado de exemplo.

**Conferência dos dados:** o JSON de outubro do Debêntures tem quatro colunas no perfil, mas apenas três séries na performance: Fundo, CDI e IPCA. O gráfico exibirá essas três séries reais; se um JSON futuro trouxer quatro, exibirá as quatro automaticamente. Não criar séries para conciliar a descrição do pedido com os dados atuais.

## Distribuição e preservação visual
- Reaproveitar as duas páginas A4 de 794 × 1123 px, identidade, fontes, notas, contatos e rodapé existentes.
- Redistribuir a altura útil quando blocos estiverem ausentes, sem espaços reservados para conteúdo inexistente.
- Ajustar largura das colunas e leitura dos cabeçalhos do perfil com quatro colunas, sem alterar o perfil de duas colunas do Top CP.
- Usar o ajuste compartilhado após fontes e imagens carregarem, tanto na tela quanto na captura: aumentar espaçamento com pouco conteúdo e reduzir até o mínimo de 7,5 pt quando necessário. Nunca cortar ou sobrepor textos.
- Limitar ajustes específicos de densidade aos casos que necessitarem deles; comparar o Top CP antes/depois para evitar regressão visual.

## Aviso legal e exportação
- Manter os avisos fixos em `textosFixos.ts`, ignorando `avisos[]` do JSON.
- Confirmar por teste que `debentures-infra-rf` usa o aviso sem “A rentabilidade divulgada não é líquida de impostos.”; preservar o aviso dos demais.
- Manter a geração totalmente no navegador com `html-to-image`, `jsPDF` e `jszip`, já presentes no `package.json`.
- “Baixar PDF” e “Baixar todas (ZIP)” usarão o novo modelo para os cinco slugs habilitados e o antigo para os demais, mantendo progresso e erros por fundo.
- Preservar o nome atual `Lamina_<nome exibido>_<AAAA-MM>.pdf`: `nome_interno` do manifest com underscores substituídos por espaços e o fallback existente quando vazio. Exemplo: `Lamina_TOP PREV ICATU_2026-10.pdf`. PDFs dentro do ZIP seguem a mesma regra.

## Verificação e entrega
- Adicionar testes para a lista exata dos cinco fundos, blocos ausentes, valores nulos, todas as colunas/séries reais, exceção legal e nomes de PDF; executar os testes relacionados já existentes.
- Conferir os quatro fundos novos e o Top CP na tela, em computador e celular: duas páginas, gráficos completos, ratings legíveis e nenhum texto cortado ou sobreposto.
- Baixar e conferir PDFs dos quatro fundos; gerar um ZIP de visão com modelos mistos e confirmar nomes e duas páginas A4 em cada PDF.
- Comparar o Top CP com a apresentação anterior e verificar que os dez fundos não habilitados seguem no modelo antigo.

## Detalhes técnicos
- Manter `LaminaMarketing` como componente compartilhado e helpers puros em `src/lib/mkt.ts` para decidir disponibilidade dos blocos e mapear dados, sem cópias por fundo.
- Reutilizar `src/lib/mkt-layout.ts` para medição e ajuste; manter `LaminaView` intacto.
- Atualizar a regra correspondente em `AGENTS.md` somente se a estrutura de seleção ou renderização precisar mudar.

**A implementação começa após a aprovação deste plano.**