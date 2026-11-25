# Etapa 1: título da composição vem do JSON

Nada mais é apagado ou alterado nesta rodada. Lamina.tsx, Graficos.tsx, LaminaFundo.tsx, exportar.tsx e o CSS ficam exatamente como estão.

## Mudança

Em `tituloComposicao()` (`src/lib/mkt.ts`), a ordem de leitura passa a ser:
1. `composicao.titulo` do JSON ("Exposição por setor" ou "Exposição por classe");
2. se não existir, o `titulo_na_aba` do item "composicao" de `graficos` (como é hoje);
3. se não existir, o título padrão atual ("EXPOSIÇÃO POR SETOR").

Mantém a caixa alta e a limpeza de espaços. Acrescenta o campo opcional `titulo` ao tipo da composição.

## Teste

Atualizar o teste de `tituloComposicao` para cobrir os 3 casos (campo novo, reserva em `graficos`, padrão).

## Verificação

- Capturar as 2 páginas dos 15 fundos antes e depois e comparar pixel a pixel. Esperado: 30/30 idênticas, porque outubro ainda não tem o campo novo e segue pelo caminho 2.
- Rodar todos os testes.
