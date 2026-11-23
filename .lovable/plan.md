# Perfil numérico e página 1 empilhada

## Escopo e preservação
- Corrigir o formato das linhas de extras conforme o campo `formato`, sem modificar nenhum JSON nem os meses anteriores.
- Criar uma variante automática somente para a página 1 do modelo marketing. Preservar página 2, cabeçalho, rentabilidades, rodapé, identidade, nomes e exportação existentes.
- Top CP e Plus continuam no layout atual, com as mesmas medidas e o mesmo ajuste de altura. Nenhuma regra visual nova será aplicada a essa variante.

## 1. Escolha automática, por função pura
Adicionar `variantePagina1(lamina)` em `src/lib/mkt.ts`, sem acesso ao navegador e sem lista de fundos:

```text
colunas = quantidade de elementos em perfil.colunas
linhas = quantidade em perfil.linhas + quantidade em perfil.extras

colunas > 2 OU linhas >= 14 → "empilhada"
caso contrário            → "atual"
```

- Contar as colunas de dados exatamente como declaradas no JSON, incluindo Fundo, sem contar a coluna dos rótulos.
- Contar todas as linhas para a decisão, inclusive patrimônio; na apresentação, patrimônio continua em seu bloco próprio, sem duplicação.
- Perfil ausente ou vazio mantém a variante atual.
- Conferir os JSONs reais: Debêntures deve selecionar empilhada; Top CP e Plus devem selecionar atual. A mesma função será usada na tela e na captura do PDF.

## 2. Formatação dos valores
- Acrescentar `formato` ao tipo de linha de perfil e centralizar a formatação em um helper puro em `src/lib/mkt.ts`.
- `formato: "numero"`: decimal pt-BR com duas casas, sem multiplicação por 100 e sem `%`, para Fundo e todas as colunas de benchmark. A Duration do Debêntures será **4,68**, com os benchmarks **2,22**, **5,22** e **—**.
- Sem `formato`, preservar a apresentação atual: contagens de meses inteiras, patrimônio em reais e demais valores percentuais. Não deduzir a formatação da Duration por seu nome ou identificador.
- Nulos continuam como `—`; valores negativos mantêm o sinal existente.

## 3. Organização da variante empilhada
Após as rentabilidades, uma grade ocupa toda a altura restante até as notas gerais/rodapé:

```text
┌─────────────────────┬───────────────────────────┐
│ PERFORMANCE         │ PERFIL RISCO × RETORNO    │
│ gráfico de linhas   │ cabeçalhos                │
├─────────────────────┤ meses                     │
│ CONCENTRAÇÃO        │ retornos                  │
│ gráfico por risco   │ risco                     │
├─────────────────────┤ extras                    │
│ COMPOSIÇÃO          │                           │
│ gráfico e legenda   │ patrimônio                │
│                     │ nota metodológica         │
└─────────────────────┴───────────────────────────┘
```

- Dar mais largura à direita, inicialmente aproximadamente 42%/58% da área, com separação compacta. Validar a largura com os quatro cabeçalhos e valores reais do Debêntures.
- Esquerda: somente os gráficos disponíveis, na ordem Performance → Concentração → Composição; cada um mantém título e linha azul. Gráficos ausentes não deixam título nem espaço vazio.
- Os gráficos presentes dividem a altura útil da esquerda; títulos, legendas e notas ficam no fluxo normal e a área de desenho recebe o restante de cada bloco.
- Direita: título, perfil, patrimônio e nota metodológica formam uma coluna contínua até a mesma base dos gráficos.
- Cabeçalhos completos, sem abreviações inventadas: permitir somente quebras entre palavras, quando necessárias, nunca quebra no meio de um nome. Reservar largura para os rótulos e para as quatro colunas numéricas.

## 4. Ajuste de altura sem cortes
- Manter as páginas fixas em **794 × 1123 px**. Cabeçalho, rentabilidades, notas gerais e rodapé conservam suas alturas naturais; a grade empilhada recebe a altura restante por flex/grid, sem posicionamento sobreposto nem conteúdo oculto.
- Na variante empilhada, o ajuste compartilhado de `src/lib/mkt-layout.ts` medirá também as duas colunas internas, não apenas a altura total da página.
- Medir depois de fontes e imagens carregarem e antes da captura do PDF, usando o mesmo procedimento nas duas situações.
- Tabela: reservar as alturas reais do título, cabeçalho, patrimônio e nota; atribuir todo o saldo às linhas. Distribuir o espaço adicional no espaçamento vertical das células, com um intervalo maior nas transições entre meses, retornos, risco e extras.
- Distinguir os extras como grupo, mesmo quando vierem logo após uma linha de risco; preservar a ordem do JSON.
- Começar com fonte legível acima do mínimo e espaçamento confortável. Se houver excesso, reduzir primeiro espaçamentos e depois a fonte do perfil, **nunca abaixo de 7,5 pt (10 px)**. O texto da nota metodológica e do patrimônio dessa coluna também respeitará esse mínimo.
- Recalcular o espaço restante após o ajuste para que a tabela, o patrimônio e a nota terminem na base útil, sem faixa vazia abaixo. Os gráficos também usarão integralmente suas faixas, sem as alturas fixas do layout antigo.
- Não usar `overflow: hidden`, truncamento ou escala do texto para mascarar excesso. Verificar limites internos, células, notas e legendas; se necessário, redistribuir a largura entre as colunas dentro da variante.
- Toda a lógica específica fica restrita à variante empilhada; o procedimento existente da variante atual permanece inalterado.

## 5. Testes e conferência
- Antes dos ajustes visuais, capturar as duas páginas de Top CP e Plus e baixar seus PDFs atuais como referência da versão aprovada disponível no projeto.
- Testes puros: 2 versus 3 colunas; 13 versus 14 linhas; extras incluídos na contagem; perfil ausente; seleção dos três fundos reais.
- Testes de valores: Duration **4,68**; decimal negativo; nulo; percentual sem `formato` continua multiplicado por 100 e com `%`; meses continuam inteiros.
- Debêntures: conferir as duas páginas na tela e o PDF de duas páginas A4, Duration e benchmarks corretos, três séries reais na Performance, três gráficos empilhados, quatro cabeçalhos legíveis e nenhum corte ou sobreposição.
- Exercitar ausência de um ou dois gráficos para confirmar que os restantes usam a altura liberada.
- Conferir em computador e celular, preservando a largura A4 interna e o comportamento atual de exibição no celular.
- Comparar imagens das duas páginas de Top CP e Plus antes/depois, inclusive páginas rasterizadas dos PDFs. Confirmar identidade visual, em vez de comparar os bytes dos PDFs, que podem variar por metadados.
- Executar os testes relacionados e registrar em `AGENTS.md` a escolha estrutural compartilhada entre tela e PDF.

## Complemento aprovado: rótulos de concentração em todos os fundos
- Valor de barra zero ou nulo não gera rótulo; manter o nome da faixa.
- Barra positiva cuja altura não comporte o texto recebe o rótulo acima, em azul-marinho; barras altas mantêm branco por dentro, com o mesmo tamanho.
- Quando participação e acumulada coincidirem, exibir somente o rótulo do acumulado.
- Resolver colisões entre os rótulos deslocando o acumulado para cima, com espaço reservado dentro da área do gráfico.
- Compartilhar regras puras e posicionamento entre os modelos marketing e original, preservando as demais medidas e estilos.
- Testar as sete faixas e os valores reais fornecidos do Debêntures, além de conferir todos os fundos disponíveis.
- Na comparação visual do Top CP e Plus, aceitar somente diferenças nos rótulos de concentração; o restante das duas páginas e PDFs deve permanecer idêntico.

**Plano e complemento aprovados; implementar ambos.**
