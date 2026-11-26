# Nova página: Atribuição de performance

## O que você vai ver
- Novo item "Atribuição de performance" (ícone de barras) no grupo OPS, acima de "Lâminas".
- Página única com título, filtros **Mês** (padrão: último do manifest) e **Classe** (RF, Ações, MM, MFO; padrão RF), botão **Exportar Excel** à direita e ícone de alerta discreto ao lado do mês quando houver avisos/erros (lista no hover/clique).
- Abas dos fundos da classe, na ordem do cadastro, no estilo da home das lâminas. O fundo escolhido mostra:
  1. Três cascatas lado a lado (Mês, No ano, 12 meses), com "CDI x,xx%" ao lado do título; empilham em tela estreita. Janela incompleta: "Histórico insuficiente (X de Y meses)".
  2. Tabela completa: categorias × Mês | Ano | 12m | 24m | Desde o início ("desde AAAA-MM" em letra pequena). Ordem: alfabética, Despesas ADM., Taxas e provisões, **Total**, *CDI*. Colunas incompletas em cinza claro com dica "Histórico incompleto (X de Y meses)". Aviso vermelho pequeno se a soma das categorias diferir do Total em mais de 0,005 p.p.
- Fundo do cadastro sem dados no mês (hoje: Long Biased, pendente no processamento): aba aparece com "Em atualização: dados deste mês ainda não disponíveis".

## Regras da cascata
- Até 7 maiores categorias em valor absoluto (sem Despesas ADM. e Taxas), decrescente se o total da janela for positivo, crescente se negativo; depois "Demais categorias" (soma das restantes, nunca "Outros"); depois Despesas ADM.; depois Taxas e provisões só se |valor| ≥ 0,01 p.p.; por fim Total = `retorno`.
- Valores em % com 2 casas e vírgula; "p.p." só no eixo.

## Excel
- `Atribuicao_<Classe>_<AAAA-MM>.xlsx`, uma aba por fundo (nome de exibição), mesma tabela, valores numéricos com formato %.

## Observações sobre o pedido
- **Endereço:** o projeto põe todas as páginas OPS sob o prefixo único `/ops`. A página ficará em `/ops/atribuicao-performance` (mesma regra das lâminas). Se precisar ser exatamente `/atribuicao-performance`, me diga.
- **Cores:** as cascatas das lâminas usam azul (positivo azul principal, negativo azul médio), não verde/vermelho. Vou usar essas mesmas cores das lâminas; troco para verde/vermelho se preferir.
- **Histórico:** já existem 10 meses (2026-01 a 2026-10) na pasta, então "No ano" pode vir completo; as colunas em cinza seguirão o campo `completa` do JSON, não um valor fixo.
- **Privacidade:** os arquivos em `public/data/performance` são servidos para qualquer pessoa que souber o endereço, mesmo sem link no menu, assim que o app for publicado. Não vou publicar; antes de publicar, é preciso acesso restrito (login) e mover esses dados para fora da pasta pública.

## Detalhes técnicos
- `src/config/dados.ts`: `DATA_PERFORMANCE = "/data/performance"` (com `BASE_URL`, como as lâminas).
- `src/config/performanceFundos.ts`: cadastro tag → nome, classe, na ordem pedida.
- `src/config/rotas.ts`: `ROTA_ATRIBUICAO`; item novo em `menuOps.ts` (ícone `BarChart3`).
- `src/routes/ops/atribuicao-performance.tsx` com `validateSearch` opcional (`mes`, `classe`, `fundo`) e `head()` próprio com `noindex`.
- `src/lib/atribuicao.ts` (puro): `barrasCascata(janela)`, `linhasTabela(janelas)`, `confereSoma(coluna)`, formatadores. Queries React Query para manifest/janelas/atribuicao.
- Componentes em `src/components/atribuicao/`: `CascataAtribuicao` (Recharts, mesma lógica de barra flutuante de `serieCascata`), `TabelaAtribuicao`, `AbasFundos`, `AvisosProcessamento`.
- Exportação: `exceljs` carregado sob demanda no clique.
- Testes (`src/test/atribuicao.test.ts`): top 7 + Demais fecha com o Total; ordem crescente para total negativo; Taxas < 0,01 p.p. omitida; ordem das linhas da tabela; aviso de soma; janela incompleta.
- Lâminas e cabeçalho intocados; conferência na prévia das 4 classes em 2026-10. Sem publicar.
