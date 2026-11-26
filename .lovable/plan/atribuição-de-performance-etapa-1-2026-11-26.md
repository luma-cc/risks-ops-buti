# Atribuição de performance — Etapa 1

## O que você vai ver
- Novo item "Atribuição de performance" (ícone de barras) no grupo OPS, acima de "Lâminas", abrindo `/ops/atribuicao-performance`.
- Título, filtros **Mês** (padrão: último do manifest) e **Classe** (RF, Ações, MM, MFO; padrão RF), e ícone de alerta discreto ao lado do mês quando o processamento tiver avisos/erros (lista ao passar o mouse ou clicar).
- Abas dos fundos da classe, na ordem do cadastro, no estilo da home das lâminas (azuis).
- Tabela completa do fundo escolhido: categorias × Mês | Ano | 12m | 24m | Desde o início ("desde AAAA-MM" em letra pequena). Ordem: alfabética, Despesas ADM., Taxas e provisões, **Total**, *CDI*. "—" sem valor. Colunas incompletas (exceto Desde o início) em cinza claro com dica "Histórico incompleto (X de Y meses)". Aviso vermelho pequeno se a soma das categorias diferir do Total em mais de 0,005 p.p.
- Fundo sem dados no mês (hoje Long Biased): "Em atualização: dados deste mês ainda não disponíveis".
- Sem cascatas e sem Excel nesta etapa. Lâminas e cabeçalho intocados. Não publicar.

## Guardado para a Etapa 2
- Cascatas (top 7, "Demais categorias", Despesas ADM., Taxas ≥ 0,01 p.p., Total), cores azuis das lâminas.
- Quando Taxas e provisões for omitida por ser < 0,01 p.p., somar o valor a "Demais categorias" para fechar com o Total.
- Exportar Excel.

## Observação
- Os arquivos em `public/data/performance` ficam acessíveis a quem souber o endereço quando o app for publicado; antes de publicar, será preciso login e tirar esses dados da pasta pública.

## Detalhes técnicos
- `src/config/dados.ts`: `DATA_PERFORMANCE`; `src/config/performanceFundos.ts`: cadastro tag → nome, classe.
- `src/config/rotas.ts`: `ROTA_ATRIBUICAO`; item em `menuOps.ts` (`BarChart3`).
- `src/routes/ops/atribuicao-performance.tsx`: search opcional `mes`, `classe`, `fundo`; `head()` com noindex.
- `src/lib/atribuicao.ts` (puro): `linhasTabela`, `confereSoma`, formatadores; React Query para manifest/janelas/atribuicao.
- Componentes em `src/components/atribuicao/`: AbasFundos, TabelaAtribuicao, AvisosProcessamento.
- Testes: ordem das linhas, aviso de soma, coluna incompleta, fundo ausente.
- roadmap.md com a Etapa 2 registrada.
