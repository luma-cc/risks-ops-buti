# Cotas — Histórico e Índices
- [x] Criar histórico, carga original, índices e alimentação XML com acesso administrativo.
- [x] Importar CSVs em lotes e conferir contagens por fundo.
- [x] Tela Histórico/Índices, divergências, paginação, CSV e XLSX hist.
- [x] Agrupar arquivos administrativos na sincronização.
- [x] Testar regras, arquivo XLSX e acesso negado; conferir créditos; sem publicar.
- [ ] Conferir filtros, paginação e downloads pela tela administrativa — aguarda sessão corporativa na prévia.

# Termos — eventos, histórico e corretagem
- [x] Parear renumerações, preservar cadeia de contratos e reprocessar snapshots sem apagar originais.
- [x] Corrigir datas/quantidades de eventos e conferir histórico com estados Substituído.
- [x] Tela de conferência filtrável e CSV; ajustes de Eventos e lotes de Correção Genial.
- [x] Parâmetros administrativos e controle de corretagem por corretora, contrato e mês; resultado 100% = valor crédito − IDA × taxa carrego (IDA da planilha ou estimado com custo B3).
- [x] Testar regras e proteção das telas; informar contagens e créditos, sem publicar.
- [ ] Validar telas e gravações com sessão administrativa — sem sessão autorizada disponível nesta prévia.
- [ ] Divisão, vale para vencimento e rebate: guardados vazios; uso futuro na conferência da reversão Genial.

## Termos — limpeza do legado (01/12/2026)
- [x] Data de corte, marcas pre-app / validado pelo adm, Aceito (legado), Estoque x Entradas, destaque em Posição em aberto
- [ ] Conferir as telas com a conta de administrador (não verificadas aqui)

## Cotas — mrd.xlsx (01/12/2026)
- [x] Leitura na sincronização, abas indices/selic, apelidos, revisões, cotas de referência, alertas, painel em Histórico > Índices
- [x] Pasta 30/11 carregada (27/11 não tem mrd.xlsx)
- [ ] Admin confirmar os 15 apelidos de fundos sugeridos (cotas de referência só gravam depois) e conferir o painel com login de administrador

## Cotas — cadastro único e Extrato D-1 (01/12/2026)
- [x] Inspecionar tabelas, leituras e regras atuais; resumir o estado antes das alterações
- [x] Corrigir Long_Biased_FIAx para Long_Biased_FIA no histórico e bloquear cargas futuras com aviso
- [x] Criar cadastro único de fundos a partir da support, carga inicial e tela Fundos somente leitura
- [x] Manter taxa adm separada; ler administrador/CNPJ administrador só pelos cabeçalhos exatos futuros e mostrar filtro apenas com valores
- [x] Extrato: separar exportação de competência, guardar D0/D-1/D-2, seletor com D-1 e correção retroativa sem duplicar
- [x] Testar regras, rodar segurança nas tabelas novas/alteradas e informar contagens; sem publicar
- [ ] Conferir Fundos e Extrato com sessão administrativa — conta da usuária ainda sem usuário no app; teste temporário não passa no domínio corporativo

## Cotas — Movimentações (24/12/2026)
- [x] Tabelas, consultas agregadas, importação em lotes com substituição só após carga completa
- [x] Tela: filtros, cards, gráficos (fluxo, AuM, por distribuidor/fundo), tabela, Programadas, Premissas
- [x] Carga do movimentos_diario_final.csv (120.758 linhas) e conferência dos critérios de aceite no banco
- [ ] Conferir a tela e o botão de importar com sessão de administrador — sem sessão corporativa na prévia
- [x] Recarregar os 24 fundos pela support nova; Multicap FIA master fora do AuM, CIC feeder até 02/03/2026; 6 encerrados e 18 ativos; conferir cadastro e AuM com sessão autorizada

## Cadastro — primeiro item OPS
- [ ] Mover a tela e preservar o acesso restrito; tabela, contadores, filtros e validação informativa.
- [ ] Preparar leitura da support atual e diff sem apagar encerrados.
- [ ] Ajustar apenas opções dos filtros de Cotas, Histórico e Movimentações; preservar totais históricos.
- [ ] Conferir testes e telas; divergência 6 x 9 encerrados e gravação da recarga aguardam resposta.
- [ ] Conferir arquivo/commit e linha excluída; corrigir leitor e recarregar as 25 linhas (7 encerrados), mantendo FIAx fora da atribuição e importações XML.
- [ ] Habilitar confirmação da recarga no cadastro atual, com proteção contra comparação desatualizada e sem excluir fundos.
