# Navegação Ops/Risk e Lâminas por Visão (Butiá / ANBIMA)

Substitui o menu atual por "classe". O visual de cada lâmina não muda.

## Observação importante
Este app não tem hoje os itens de Risk (Portfólio, Performance, Controles, Operações), nem o bloco "Contexto de análise" ou área de sessão. Eles pertencem ao app da Butiá onde este será migrado. Aqui o plano cria a área RISK vazia e configurável (src/config/menuRisk.ts), para receber esses itens na migração sem mexer no componente. Nada de Contexto/sessão será criado.

## 1. Painel lateral
```text
OPS
  Lâminas  (expansível, aberto quando ativo)
    Visão Butiá
    Visão ANBIMA
──────────── (linha fina)
RISK
  (itens vindos de menuRisk.ts; vazio por ora)
```
- Rótulos "OPS"/"RISK" pequenos, caixa alta, no estilo dos rótulos atuais.
- Itens de Ops em `src/config/menuOps.ts` (próximo: "Termos"). Substitui `src/config/modulos.ts`; a página inicial passa a ler os cartões de menuOps.
- Item ativo destacado.

## 2. Rotas
- `/ops/laminas/butia?mes=AAAA-MM` e `/ops/laminas/anbima?mes=AAAA-MM` → arquivo `ops.laminas.$visao.index.tsx`
- `/ops/laminas/$visao/$slug?mes=AAAA-MM` → `ops.laminas.$visao.$slug.tsx`
- `/ops/laminas` redireciona para `/ops/laminas/butia`.
- Rotas antigas (`/laminas/$grupo`, `/laminas/$competencia/$slug`, `/fundo/...`) redirecionam para as novas.
- `mes` validado na URL (padrão = competencia_mais_recente). BASE_URL mantido como basepath e em todo fetch.

## 3. Página de uma visão
- Barra: título da visão, seletor de competência (mais recente primeiro), "Baixar todas (ZIP)" à direita.
- Por grupo: título + linha azul fina + grade de cartões (3/2/1 colunas).
- Cartão: nome curto (nome_curto do JSON, senão derivado do nome_oficial removendo "FUNDO DE INVESTIMENTO..."), benchmark, "Retorno 12 m" fundo vs benchmark (JSON carregado só quando o cartão se aproxima da tela), etiqueta "Exclusivo" se mfo_exclusivo, subtítulo classificacao_anbima só na Visão ANBIMA.
- Sem lâmina na competência: cartão esmaecido "Sem lâmina em out/2026".
- Clique abre a lâmina do fundo.

## 4. Página da lâmina
- "← Voltar" (mantém o mês), nome do fundo, seletor de competência, "Baixar PDF", setas anterior/próximo no mesmo grupo.
- Lâmina exibida exatamente como hoje.

## 5. Baixar todas (ZIP)
- Um PDF por fundo da visão (todos os grupos, mês escolhido), gerado um por vez com o mecanismo atual.
- Nomes: `Lamina_<slug>_<AAAA-MM>.pdf` e `Laminas_<visao>_<AAAA-MM>.zip` (também o "Baixar PDF" individual passa a usar `Lamina_<slug>_<AAAA-MM>.pdf`).
- Progresso "Gerando 7 de 15...", botão Cancelar, fundos pulados/com erro listados ao final.

## 6. Dados (sem nomes de fundos/grupos no código)
- `categorias.json`: nome e ordem dos grupos por visão.
- `manifest.json` por competência decide o grupo:
  - Butiá: mfo_exclusivo=true → grupo com `mfo_exclusivo: true` (vence); senão grupo com `classe` igual.
  - ANBIMA: grupo com `grupo_anbima` igual.
  - Ordem interna pelo campo `ordem`.
- Sem correspondência → grupo final "Sem categoria". Grupos vazios escondidos.
- categorias.json ausente → mensagem discreta de erro de configuração.
- Fundos listados = união dos fundos do manifest; o que não está no mês escolhido aparece esmaecido.

## Reutilizados sem alteração
- `LaminaMarketing` (top-cp-cic) e `LaminaView` (demais), via `LaminaFundo`.
- Mecanismo de PDF em `src/lib/pdf` (captura A4, ajuste de página) — só os nomes de arquivo e o cancelamento do lote mudam.
- Formatadores, `textosFixos.ts`, `mkt.ts`, `mkt-layout.ts`, estilos da lâmina.

## Técnico
- Novos: `src/config/menuOps.ts`, `src/config/menuRisk.ts`, `src/lib/visoes.ts` (função pura `agruparPorVisao(categorias, manifest, visao, mes)`), `src/components/laminas/CartaoFundo.tsx`, `GradeVisao.tsx`, `BarraVisao.tsx`, `BarraLamina.tsx`.
- Alterados: `AppSidebar.tsx`, `index.tsx` (cartões), `BotoesPdf.tsx` (nomes, cancelar), redirecionamentos nas rotas antigas.
- Removidos depois dos redirecionamentos: `BarraFiltros.tsx`, `lib/grupos.ts`, `config/modulos.ts`.
- Dados via React Query; cartão usa IntersectionObserver. Sem auth nova, sem localStorage.
- Testes: agrupamento Butiá (MFO vence classe), ANBIMA por grupo_anbima, "Sem categoria", ordem, nome curto derivado, nomes de arquivo.

## Ajustes pedidos
1. **Prefixo "/ops" numa constante**: `src/config/rotas.ts` exporta `PREFIXO_OPS = "/ops"` e helpers (`rotaVisao`, `rotaLamina`); todo link, navegação, redirecionamento e item de menu usa só esses helpers. Limite técnico: o roteador define a URL pelo nome dos arquivos, então os arquivos de rota ficam numa pasta `src/routes/ops/`. Trocar ou remover o prefixo na migração = mudar a constante + renomear essa única pasta (nenhum outro arquivo muda). Um teste confere que constante e pasta batem.
2. **jszip**: já está instalado; confirmo que consta em `dependencies` do package.json e uso para o ZIP.
3. **Fundo sem benchmark** (ex.: campeche-fia): o cartão mostra só "Retorno 12 m" do fundo, sem linha de benchmark, sem "—" e sem erro. Coberto por teste.
