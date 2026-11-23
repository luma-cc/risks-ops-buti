# Lâmina no padrão do marketing — começando pelo Butiá Top CP

## O que muda para você
- A lâmina do **Butiá Top CP** passa a ficar igual à referência do marketing (pagina_01 / pagina_02): cabeçalho azul-escuro com logo e arcos, títulos espaçados, tabelas, gráficos, cartão de patrimônio, selo ANBIMA, aviso legal e rodapé em degradê com "01"/"02".
- Na tela e no PDF a lâmina fica idêntica (mesmo componente, tamanho fixo A4).
- Os outros 14 fundos continuam com a lâmina atual até você validar o Top CP; depois estendo com os blocos opcionais (cascata, indicadores estruturais, rosca sem legenda etc.).
- Antes de tudo, guardo de fato os arquivos do marketing em `public/assets/` (a pasta ainda não existe — o pedido anterior não chegou a salvar).

## Etapa 0 — arquivos do marketing
Copiar para `public/assets/`: logos (positivo/negativo, símbolo), arcos, cabeçalhos p1/p2, card de prêmio, escala de risco, Morningstar, rodapé degradê, selo ANBIMA. As imagens pagina_01/02 ficam só como referência (`public/assets/referencia/`, não exibidas).

## Etapa 1 — identidade visual da lâmina
- Fontes Titillium Web (títulos/números) e Inter (textos/tabelas) via Google Fonts, só dentro da lâmina; o resto do app mantém o visual atual.
- Cores fixas do kit (#06255A, #004AAD, #4E86CB, #8FB3E0, #C9D9EE, #F1F2F2, #1A1A1A, negativo #B3261E) como tokens próprios da lâmina.
- `src/config/textosFixos.ts`: aviso legal padrão e a versão de `debentures-infra-rf` (sem a frase de impostos); contatos fixos (telefone, site, e-mail, Instagram).

## Etapa 2 — Página 1 (Top CP)
Cabeçalho grande com nome em 2 linhas (leve + negrito) e arcos; linha "RELATÓRIO DE DESEMPENHO | competencia_texto"; RENTABILIDADES (anual com linhas exatamente do JSON; mensal só anos com `exibir_na_lamina`, ANO/ACUM. com fundo claro e negrito, ano grande em azul; nota (i)); PERFORMANCE (Recharts, dados diários completos, sem animação, nota em itálico, Morningstar quando houver); PERFIL RISCO × RETORNO (colunas de `perfil_risco_retorno.colunas`, separadores por grupo, "−" nos negativos, asterisco/nota metodológica); cartão Patrimônio/PL Médio em R$ completo; CONCENTRAÇÃO POR FAIXA DE RISCO (barras + acumulado pontilhado com rótulos); COMPOSIÇÃO (rosca + legenda); notas ¹ ²; selo ANBIMA + aviso legal fixo; rodapé degradê "01".

## Etapa 3 — Página 2 (Top CP)
Cabeçalho compacto (~70 px); duas colunas de `secoes_texto[]` justificadas, valores após ":" em negrito; RISCO com escala de 5 segmentos e nível destacado (oculta se nulo); linha de contato; rodapé "02".
- **I.R.**: no Top CP vem dentro de TAXA DE ADMINISTRAÇÃO, depois de uma linha só com "I.R.". O código separa esse trecho e mostra "I.R." como subtítulo próprio, com as linhas "I-/II-/III-/IV-" em tabela de 2 colunas (texto e % em negrito).
- **Alerta de crédito privado**: no Top CP vem no fim de RESGATES (começa com "O fundo investido poderá adquirir"). O código tira esse trecho de RESGATES e mostra como faixa com barra azul à esquerda.
- Nos outros fundos, `destaque` e `secoes_texto` já virão separados; a separação acima só entra em ação quando o trecho estiver dentro do texto.
- **Prêmios**: ordenados do mais antigo para o mais recente, da esquerda para a direita, convertendo a data "Outubro/2017" (mês em português) para ordenar. Mais de 5: mostra os 5 mais recentes. Menos de 5: cards centralizados. Sem prêmios: bloco oculto.

## Etapa 4 — regras gerais
- `null` sempre "—"; formato brasileiro; campos `_excel`, `graficos`, `validacao` etc. não exibidos.
- Alerta amarelo "Revisar dados antes de distribuir" na tela (fora do PDF) quando `validacao.ok = false` ou houver campos manuais pendentes.
- Página que não couber: reduzir espaçamentos/corpo até 7,5 pt; nunca cortar e nunca passar de 2 páginas.
- Ordem dos fundos pelo campo `ordem` do manifest (agora existe).

## Etapa 5 — PDF
- Agora: só o botão "Baixar PDF" do Top CP, capturando a nova lâmina.
- Depois de validar e estender aos 14 fundos: botão "Baixar todas (ZIP)" com os 15.

## Etapa 6 — conferência
Abrir o Top CP em 2026-10, comparar lado a lado com a referência e com o PDF baixado; ajustar espaçamentos.

## Pontos do prompt que dependem de decisão (fora desta entrega)
- **Login obrigatório**: exige ativar o Lovable Cloud e criar contas da equipe. Proponho fazer numa etapa separada, depois de validar o visual.
- **Navegação**: o prompt descreve lista de cards e rota `/laminas/:competencia/:slug`. Mantenho o menu lateral e a barra de filtros atuais e adiciono essa rota como link direto para a lâmina (com zoom para caber na tela), sem remover nada.

## Detalhes técnicos
- Novo componente `LaminaMarketing` (pasta `src/components/lamina-mkt/`) com subcomponentes por bloco; `LaminaFundo` escolhe esse componente quando slug = `top-cp-cic`, os demais seguem com `LaminaView` (inalterado).
- Páginas renderizadas sempre em caixa fixa 794×1123; na tela, escalonadas por `transform` para caber na largura. O exportador de PDF passa a capturar essa caixa diretamente (sem escala extra), e embute Titillium/Inter.
- Tipos em `src/lib/laminas.ts` ampliados para o novo schema (`competencia_texto`, `rentabilidade_meta`, `validacao`, `premios`, `nota_ref`…), todos opcionais.
- Testes: aviso legal por fundo (debêntures sem frase de impostos), formatação de null como "—", ordem dos prêmios (mais antigo à esquerda, 5 mais recentes quando houver mais), separação do I.R. e do alerta de crédito no texto do Top CP.
