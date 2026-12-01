# Histórico e Índices — carga inicial

Sem publicação ou agendamento. CSVs originais preservados fora do conteúdo público do aplicativo.

| Fundo | Linhas novas |
|---|---:|
| PLUS_CP_RF | 1.420 |
| TOP_CP_RF | 2.758 |
| TOP_CP_CIC | 2.758 |
| TOP_PREV_FIFE | 1.809 |
| TOP_PREV_ICATU | 1.809 |
| Debentures_INFRA_RF | 2.770 |
| Excellence_FIM | 2.731 |
| Excellence_CIC | 2.731 |
| Excellence_PREV_FIM | 2.216 |
| Excellence_PREV_CIC | 2.216 |
| Fundamental_FIA | 2.778 |
| Fundamental_CIC | 2.778 |
| Long_Biased_FIA | 1.613 |
| Multicap_FIA | 1.500 |
| Multicap_CIC | 1.500 |
| Alpha_8_FIA | 1.569 |
| Campeche_FIA | 2.243 |
| Jabuticaba_FIM | 2.741 |
| MAMC_FIA | 1.267 |
| Vila_FIM_CP | 3.122 |
| **Total histórico Excel após consolidar FIAx** | **44.329** |
| **Índices** | **3.122** |

Carga realizada em lotes de até 1.000 registros; segunda execução inseriu zero linhas. A consolidação posterior removeu 1.596 duplicidades FIAx da carga Excel e 1.596 do histórico, sempre com a mesma data já presente em FIA.
Após integração das posições XML existentes e consolidação do FIAx, o histórico tem 44.356 chaves únicas. Há 91 comparações Excel × versão XML preservadas, sem divergências nas versões atuais no momento da carga.

Multicap_FIA e Multicap_CIC não constam nos dois cadastros CSV enviados: histórico preservado e CNPJ preenchido pela support. As 1.596 datas FIAx colidiam com FIA e foram consolidadas mantendo FIA; o ex-master não aparece mais no módulo e é recusado com aviso em cargas futuras. Vila_FIM_CP mantém o CNPJ textual de 14 dígitos, incluindo o zero inicial.

## Organização

- `/ops/cotas/historico`: consulta administrativa, filtros, paginação de 100 registros e abas Fundos, Índices e Divergências.
- CSV: todas as linhas do filtro atual, não somente a página visível.
- EXPORTAR HIST: todos os 20 fundos na ordem solicitada, sem o ex-master FIAx, com filtro de período; abas e campos numéricos montados no navegador.
- `cotas_hist_excel`: carga original, idempotente por data/código.
- `cotas_hist`: posição mais recente; XML só substitui cota, quantidade e PL, preservando fluxos.
- `cotas_hist_conferencias`: diferenças por versão XML; quantidade ausente não é inventada nem tratada como zero.
- Δ cota usa a observação anterior do mesmo fundo no histórico completo, independentemente do início do filtro.

## Verificação

Testes transacionais de banco desfazem seus dados ao terminar. Testes de arquivo reabrem o XLSX gerado para verificar números, datas e CNPJ. Acesso não autorizado confirmado pela tela com conta temporária; conferência completa da tela administrativa aguarda sessão corporativa na prévia.