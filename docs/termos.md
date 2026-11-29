# Termos (fase 1: base, em aberto e eventos)

Substitui, no `cotas.xlsm`, o bloco `termos!M:X` (entradas) + `A1:J66`/`A97:J` (vencimentos e antecipações) por uma base única, com status por contrato.

## Rotina diária
1. Baixar `Contratos a Termo.csv` do ADM e salvar como `entrada/termos/adm/AAAA-MM-DD.csv` (a data é a de referência do ADM, a "cob"). Um arquivo por dia útil.
2. (Opcional, enriquece as entradas novas) salvar o `Alocacao.csv` do pregão em `entrada/termos/alocacao/AAAA-MM-DD.csv`.
3. O workflow **Atualizar termos** roda sozinho no envio e grava `public/data/termos/`.

## Regras
- **Contrato = número do ADM.** Contrato que some do snapshot: *Vencimento* se o vencimento <= data do snapshot, senão *Antecipação total*. Quantidade menor: *Antecipação parcial* (o contrato mantém o número; conferido em 11 parciais do histórico). Quantidade maior = erro.
- **Dia útil sem arquivo** (aviso): os eventos saem datados do arquivo seguinte e marcados como data aproximada.
- **Ligação contrato -> entrada:** conta + ativo + vencimento + quantidade (1 para 1; corretora e preço só desempatam). O código de corretora do ADM **não** é o da entrada: a corretora 120 aparece no ADM como 120, 186 ou 1026 (conferido em 162 contratos). Entradas novas do `Alocacao.csv` ligam por ativo + vencimento + preço, e o fundo vem da conta do contrato (não precisa da planilha de rateio).
- **Status das entradas:** `Aberto`, `Aberto (antecipação parcial)`, `Vencido`, `Antecipado`, `Novo` (operação recente, ainda não apareceu no ADM D-1). Origem do status (`status_fonte`): `contrato` (snapshots do ADM, confiável), `evento_legado` (planilhas antigas), `historico` (coluna Antecipou) ou `inferido` (vencimento <= último snapshot = Vencido; senão Antecipado, data n/d). Os snapshots do ADM só existem a partir de 25/11/2026: de 14/11 a 25/11 não há registro de eventos e o status é inferido.
- **Contratos sem entrada na base** (`origem = anterior_a_base`): entradas que o histórico não tem (pregões de 19 a 25/11, ainda fora da cópia do `cotas.xlsm` usada na carga). Ficam visíveis, sem enriquecimento.
- **B_Eq** (preço à vista médio) = média ponderada das compras à vista do mesmo ativo-base **e da mesma corretora** das pernas TER (a query antiga agrupava só por ativo-base).

## Faixas de prazo (dias corridos até o vencimento, a partir da data do snapshot)
até 30 | 31 a 60 | 61 a 90 | 91 a 180 | acima de 180. Cor da tabela: até 60 dias (`curto`) e acima de 60 (`longo`).

## Arquivos
- `scripts/termos/semente.py`: carga histórica, **uso único** (Historico de termos do termos.xlsm + `termos!M:X` do cotas.xlsm + eventos). Já foi rodada; os CSVs em `entrada/termos/base/` não devem ser apagados.
- `scripts/termos/motor.py`: motor diário. `scripts/termos/testar.py`: testes (rodam antes do motor no workflow).
- Saídas: `em_aberto.json` (contratos, totais por faixa e fundo, por vencimento, a liquidar), `eventos.json` (consolidado e por contrato, com o histórico), `entradas.json` (base com status), `manifest.json`.

## Acesso
`public/data/termos/` traz posição por fundo e corretora. Como a Atribuição, não publicar a página no link compartilhado antes do acesso restrito.

## De-para de corretoras
Lido da aba `support` da `base_laminas_hist.xlsx` pelo marcador `[DEPARA] CORRETORAS` (colunas por posição a partir do marcador: Corretora | cadastro | cod Prime | nome oficial). Aceita linhas em branco entre o marcador e o cabeçalho; os dados vão até a primeira célula vazia da coluna "Corretora". A coluna "cadastro" (e-mails/sites) não é lida nem publicada. Nos JSONs aparecem `corretora` (código) e `corretora_nome`; código sem de-para aparece só como número e gera aviso no log e no `manifest.json`.

## Fase 2 — Alocação dos termos (substitui `termo_click` + aba `ordens`)
- **Entradas:** `entrada/termos/alocacao/AAAA-MM-DD.csv` (Alocacao.csv do Prime, D0) e `entrada/termos/pl/AAAA-MM-DD.csv` (colunas `fundo,pl`; usa o mais recente até a data da alocação). Sem PL, as linhas são geradas mas a alocação não é calculada.
- **Saída:** `public/data/termos/alocacao.json` — linhas da boleta, colunas de fundos da boleta (`config/termos/boleta_fundos.json`) e a alocação já calculada para as 31 combinações dos 5 fundos de termo, com os 3 checks.
- **Linhas:** operações cuja (ativo-base de 5 letras, corretora) tem perna TER no dia; ordem corretora → ativo → lado (C antes de V).
- **Rateio:** peso = PL ÷ soma dos PLs marcados; o fundo de maior peso recebe o resto; os demais `INT(qtd × peso)`.
- **Checks:** (1) quantidades inteiras; (2) soma dos fundos = total da linha; (3) compra = venda por ativo-base e fundo (à vista + fracionário = termo). Se o 3 falha, a diferença é somada à linha de compra do ativo puro de maior quantidade no fundo (uma passada, como a macro) e o check é refeito.
- **Repasse especial:** `100 − ((1 − r)/1,1)`, `r` = % digitado ÷ 100 (de −100 a 100), calculado na tela.
- **Limitação conhecida:** a query original (e este motor) trazem todas as operações à vista do mesmo ativo-base e corretora que tiveram perna de termo no dia, mesmo as que não são do termo.
