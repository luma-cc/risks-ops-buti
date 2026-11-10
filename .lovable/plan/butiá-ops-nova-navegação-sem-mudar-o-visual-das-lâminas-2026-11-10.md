# Butiá Ops — nova navegação (sem mudar o visual das lâminas)

## Observações sobre o manifest enviado
- O manifest-2.json é idêntico ao atual (só 2026-08, 15 fundos) e **não tem o campo "ordem"**. Ordenação: usa `ordem` se existir; senão, a ordem em que os fundos aparecem no manifest.
- Classes e fundos nunca escritos no código: tudo derivado de `classe` / `mfo_exclusivo`.

## Estrutura de rotas
```text
/                          Boas-vindas "Butiá Ops" — um cartão por módulo (hoje: Lâminas -> /laminas/todas)
/laminas/$grupo            grupo = "todas" | slug da classe | "mfo-exclusivos"
   ?fundo=<slug>&mes=AAAA-MM   (ambos opcionais; mes padrão = competencia_mais_recente)
/fundo/$slug/$competencia  redireciona para /laminas/todas?fundo=..&mes=.. (mantém links antigos)
/fundo/$slug               idem, mês mais recente
```
Slug da classe gerado do nome (ex.: "Renda Fixa / Crédito" -> `renda-fixa-credito`). Grupo inexistente -> mensagem discreta "Grupo não encontrado".

## Layout e menu
- `__root` passa a envolver tudo num layout com menu lateral (shadcn Sidebar, `collapsible="icon"`; no celular vira gaveta aberta pelo botão do topo).
- Topo do menu: logo "butiá" + "Ops".
- `src/config/modulos.ts`: lista única de módulos `{ id, titulo, icone, rota, subitens?: () => Subitem[] }`. Adicionar módulo = acrescentar um item. "Lâminas" usa uma função que monta os subitens a partir do manifest:
  - Todas
  - uma entrada por classe (na ordem de primeira aparição), escondida se não tiver fundos
  - MFO / Exclusivos (escondido se nenhum fundo tiver `mfo_exclusivo: true` — hoje fica oculto)
- Item ativo destacado; grupo "Lâminas" aberto quando a rota começa com /laminas. Mesmas cores/fontes atuais (tokens de sidebar no styles.css ajustados à paleta navy).
- Subitens são calculados com base no manifest da competência selecionada (ou a mais recente).

## Página /laminas/$grupo
- `BarraFiltros` (topo do conteúdo):
  - Fundo: "Todos os fundos deste grupo" + fundos do grupo; em "Todas", com `<optgroup>`/SelectGroup por classe.
  - Competência: meses do manifest, mais recente primeiro, rotulados "agosto de 2026".
  - Tudo via search params (`navigate({ search: prev => ... })`): links compartilháveis, botão voltar funciona. Trocar mês preserva fundo e grupo.
- Fundo selecionado -> `LaminaView` daquele fundo (2 páginas). Se não existir no mês: "Sem lâmina deste fundo em agosto de 2026".
- "Todos os fundos deste grupo" -> as lâminas do grupo empilhadas, uma após a outra, no mesmo `LaminaView` atual, na ordem do manifest, sem índice de âncoras. Cada lâmina só busca seu JSON quando se aproxima da tela (IntersectionObserver), com espaço reservado discreto enquanto carrega.
- Estados de carregamento/erro discretos (texto pequeno em cinza / caixa de aviso).

## Dados
- Mover `src/data/laminas/manifest.json` -> `public/data/manifest.json` e `src/data/laminas/2026-08/*.json` -> `public/data/2026-08/`. O `index.json` vai junto (não é mais necessário para a navegação).
- `src/lib/laminas.ts`: troca `import.meta.glob` por `fetch(\`${import.meta.env.BASE_URL}data/...\`)` com React Query (cache). Tipos e formatadores ficam iguais.
- Como os dados agora são arquivos públicos buscados pelo navegador, as páginas carregam os dados no cliente (o servidor entrega só a casca + estado de carregando).
- Atualização mensal passa a ser: soltar a pasta do mês e o manifest novo em `public/data/`.

## Base URL
- `createRouter({ basepath: import.meta.env.BASE_URL })` e todos os fetch com `BASE_URL`. Hoje BASE_URL = "/"; para rodar em /ops basta configurar `base: "/ops/"` no Vite depois.

## Reutilizado sem alteração
- `src/components/lamina/Lamina.tsx` (`LaminaView`) e `src/components/lamina/Graficos.tsx` (`GraficoPorPapel`) — visual das lâminas intacto.
- Classes CSS `lamina-*` e paleta/tipografia (Sora + IBM Plex Sans).
- Tipos e formatadores pt-BR de `src/lib/laminas.ts`.
- O grid de cartões da home atual é extraído para `ListaFundos` (sem redesenho) e fica disponível; a home deixa de usá-lo.

## Novos arquivos
- `src/config/modulos.ts`, `src/components/layout/AppSidebar.tsx`, `src/components/laminas/BarraFiltros.tsx`, `src/components/laminas/LaminaLazy.tsx`, `src/lib/grupos.ts` (slug de classe, filtro por grupo, ordenação), `src/routes/laminas.$grupo.tsx`.
- Testes: grupos derivados do manifest (classes vazias ocultas, MFO oculto sem fundos, ordenação por `ordem`/manifest) e a mensagem de fundo ausente no mês.

## Também atualizado
- Título do app "Butiá Ops", head() de cada página, AGENTS.md e as notas do projeto (dados agora em public/data via fetch).
