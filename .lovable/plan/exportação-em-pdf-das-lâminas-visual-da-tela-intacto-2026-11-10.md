# Exportação em PDF das lâminas (visual da tela intacto)

## Bibliotecas escolhidas
- **html-to-image** (`toJpeg`, `pixelRatio: 3`, `quality: 0.92`) — captura via SVG/foreignObject usando o próprio motor do navegador, então entende as cores `oklch()` do tema, fontes web e os gráficos SVG do Recharts. (html2canvas foi descartado: não lê `oklch()`, que o projeto usa em todas as cores.)
- **jsPDF** — monta o PDF A4 retrato (210 x 297 mm), uma imagem JPEG por página, sem margens.
- **JSZip** — empacota os PDFs do grupo (compressão STORE, pois PDFs com JPEG já são comprimidos).
- Tudo carregado sob demanda (import dinâmico no clique), sem peso extra ao abrir a página e sem rodar no servidor.

## Como o tamanho fixo de cada página é garantido
1. `LaminaView` recebe uma prop opcional `pagina?: 1 | 2` (padrão: as duas, como hoje). O conteúdo de cada folha não muda; só permite renderizar uma folha isolada. A tela continua idêntica.
2. Na exportação, um componente `PalcoCaptura` é montado via portal em `document.body`, **fora da tela** (`position: fixed; left: -10000px; top: 0`), com `pointer-events: none` e `aria-hidden`. Nada do layout visível é tocado.
3. Dentro dele, cada folha vai num contêiner com **width: 794px; height: 1123px** fixos (A4 a 96 dpi), `overflow: hidden`, com a classe `lamina-captura`, que:
   - força a `.lamina-folha` a ocupar exatamente 794 x 1123 (anula `min-height`, cantos arredondados e sombra só na captura);
   - como o contêiner tem largura fixa de 794px, os gráficos `ResponsiveContainer` medem 794px independentemente da janela. Os breakpoints `md:` dependem da largura da *janela*, não do contêiner; para que o PDF use sempre o layout de duas colunas, o palco fica dentro de um wrapper que aplica as classes de grade via variante de contêiner (`@container`) — ou, mais simples, a captura usa um `<iframe>` oculto de 794px de largura, onde a mídia `md` vale sempre o mesmo. **Escolha: iframe oculto de 794 x 1123**, que copia as folhas de estilo da página; garante layout idêntico em qualquer tamanho de janela (inclusive celular).
4. **Texto regulatório nunca cortado:** antes de capturar, mede-se `scrollHeight` da folha. Se passar de 1123px, aplica-se `transform: scale(1123/altura)` (centralizado horizontalmente) para caber inteira na página A4, em vez de cortar. Avisos e notas ficam sempre visíveis; o caso é registrado no console.

## Garantias de qualidade antes da captura
- `await document.fonts.ready` (no iframe) e `img.decode()` para qualquer imagem.
- Gráficos: os gráficos já têm animação desligada; espera-se 2 quadros (`requestAnimationFrame` x2) e confere-se que cada `.recharts-wrapper` contém `svg` com tamanho > 0, com tempo limite.
- Cores: `backgroundColor` igual ao `--card`; as variáveis CSS do tema são copiadas, então cores e fundos (cabeçalho azul, faixa em gradiente) saem iguais à tela.

## Interface (sem mudar as lâminas)
- Acima de cada lâmina (na página do fundo e na pilha do grupo), uma pequena linha com o botão **"Baixar PDF"** (ícone + texto, estilo discreto do tema), fora da área da folha. Durante a geração: "Gerando…" e botão desativado.
- Na `BarraFiltros`, quando a visão é "Todos os fundos deste grupo": botão **"Baixar todas (ZIP)"**. Ao clicar, mostra barra de progresso "3 de 15" (componente Progress do shadcn). Cada lâmina é buscada (React Query, mesmo cache), renderizada no palco, capturada e liberada **uma de cada vez** para limitar memória. Falha numa lâmina: registra o erro e segue; no fim, aviso "14 de 15 geradas — falhou: Vila Fim CP" e o ZIP inclui só as que deram certo (+ um `erros.txt` listando as falhas).
- Download: gera primeiro, depois dispara o download com um link de blob (no celular, oferece o "Compartilhar/Salvar em Arquivos" quando disponível).

## Nomes de arquivo
- PDF: `Butia_<slug>_<AAAA-MM>.pdf` (ex.: `Butia_top-cp-cic_2026-08.pdf`)
- ZIP: `Butia_laminas_<grupo>_<AAAA-MM>.zip` (ex.: `Butia_laminas_todas_2026-08.zip`, `Butia_laminas_renda-fixa-credito_2026-08.zip`)

## Detalhes técnicos
- Novos: `src/lib/pdf/exportar.ts` (capturarFolha, gerarPdfLamina, gerarZipGrupo, nomes de arquivo), `src/components/laminas/PalcoCaptura.tsx` (iframe oculto + portal), `src/components/laminas/BotaoPdf.tsx`, `src/components/laminas/BotaoZip.tsx`, `src/lib/download.ts`.
- Alterados: `Lamina.tsx` (só a prop opcional `pagina`), `LaminaFundo.tsx` (botão acima da lâmina), `BarraFiltros.tsx` (botão ZIP + progresso), `styles.css` (classe `.lamina-captura`, ativa só no palco).
- Pacotes: `html-to-image`, `jspdf`, `jszip`.
- Testes: nomes de arquivo (PDF e ZIP), e que o ZIP continua quando uma lâmina falha (captura simulada).
- Verificação: baixar um PDF e um ZIP pelo navegador automatizado, converter páginas em imagem e conferir 2 páginas A4 por lâmina, avisos inteiros e cores iguais à tela.
