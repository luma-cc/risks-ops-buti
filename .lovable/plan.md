# Nova pasta dos dados + cabeçalho "butiá OPS & RISKS"

## Situação encontrada
- Em `public/data/` agora só existem `categorias.json` e a pasta `laminas/` (com `manifest.json`, `2026-08/`, `2026-09/`, `2026-10/`).
- Todas as leituras do app passam por uma única função (`urlDados` em `src/lib/laminas.ts`), que hoje monta `<BASE_URL>data/<caminho>`. Ela atende o manifest, os `index.json`, as lâminas e o `categorias.json`.
- `categorias.json` **continua em `public/data/`** (não foi movido). Por isso ele mantém o caminho atual, numa leitura separada.
- 4 testes leem `public/data/2026-10/<slug>.json` direto do disco. Essa pasta não existe mais, então eles quebrariam.

## 1. Caminho dos dados
- Criar `src/config/dados.ts` com `export const DATA_LAMINAS = "/data/laminas";` (mais `DATA_RAIZ = "/data"` para o `categorias.json`).
- `urlDados` passa a montar `BASE_URL` + `DATA_LAMINAS` (sem barra duplicada, para continuar funcionando em subpasta).
- `visoes.ts`: o `categorias.json` passa a usar uma função própria com `DATA_RAIZ`.
- Testes: trocar `public/data/2026-10/` por `public/data/laminas/2026-10/`.
- Por fim, uma busca para garantir que nenhum caminho antigo sobrou. Depois, uma tabela com os arquivos alterados.

## 2. Cabeçalho
- `AppSidebar.tsx`: o texto "Ops" vira "Ops & Risks", com o mesmo estilo. Com o menu recolhido, continua aparecendo só o "butiá".

## 3. Conferência (só na prévia)
- Abrir a visão Butiá e a visão ANBIMA em 2026-09 e 2026-10 e ver que nenhuma lâmina dá "não encontrado".
- Rodar os testes. Layout, textos, cálculos e JSONs ficam como estão.

## Pergunta em aberto
Se o `categorias.json` também for para `laminas/`, basta apontar ele para `DATA_LAMINAS`.
