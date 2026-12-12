# GESTÃO OPERACIONAL — Tutoriais

Revisado em 12/12/2026.

Central de treinamento do módulo (botão **Tutorial** no cabeçalho), no mesmo modelo do módulo Comercial.

- Catálogo (fonte de verdade): `script/tutoriais.js`. Motor do passo a passo e modo simulação: `script/tutorial.js`. Estilo: `css/tutorial.css`.
- **Permissões:** cada tutorial lista as abas que exige (`abas`) e, quando ensina a criar ou editar, uma regra extra (`permitido`). O painel só mostra os tutoriais que o usuário pode fazer, pela mesma regra do menu lateral (`userAllowedTabs`) e pelas permissões do cadastro ou grupo. Configurações aparece só para administrador. No tour pelas abas, as abas sem acesso são puladas.
- **Modo simulação:** gravações no Firebase (`set`, `update`, `runTransaction`), uploads e envios (`fetch` que não é leitura) são ignorados; o localStorage volta ao estado anterior e a página recarrega ao encerrar.
- **Manutenção:** depois de alterar uma tela ou fluxo coberto por um tutorial, pergunte antes de atualizar o tutorial. Ao atualizar, edite `script/tutoriais.js`, rode `node ferramentas/gerar-tutorial-md.js` e troque a data de revisão acima.

## Índice

| # | id | Grupo | Tutorial | Permissão | Passos |
|---|---|---|---|---|---|
| 1 | `geral-primeiros-passos` | Primeiros passos | Conhecendo o sistema | todos | 11 |
| 2 | `geral-telas` | Primeiros passos | Tour pelas abas | todos | 18 |
| 3 | `dashboard-indicadores` | Dashboard | Lendo o Dashboard | aba dashboard | 8 |
| 4 | `atividades-navegar` | Atividades | Navegando nas Atividades | aba atividades | 11 |
| 5 | `atividades-criar` | Atividades | Criar uma atividade | aba atividades + editar cards | 12 |
| 6 | `rotinas-navegar` | Rotinas | Navegando nas Rotinas | aba auditoria | 11 |
| 7 | `rotinas-criar` | Rotinas | Criar uma rotina | aba auditoria + editar cards | 13 |
| 8 | `documentos-navegar` | Documentos | Navegando nos Documentos | aba documentos | 11 |
| 9 | `documentos-criar` | Documentos | Cadastrar um documento | aba documentos + editar cards | 12 |
| 10 | `reunioes-agenda` | Reuniões | Agenda de reuniões | aba reunioes | 6 |
| 11 | `reunioes-criar` | Reuniões | Agendar uma reunião | aba reunioes + criar/editar reuniões | 8 |
| 12 | `ocorrencias-consultar` | Ocorrências | Consultar ocorrências | aba ocorrencias | 8 |
| 13 | `ocorrencias-registrar` | Ocorrências | Registrar uma ocorrência | aba ocorrencias + registrar ocorrências | 11 |
| 14 | `rnc-consultar` | RNC | Acompanhar as RNC | aba rnc | 7 |
| 15 | `rnc-abrir` | RNC | Abrir uma RNC | aba rnc + criar/editar RNC | 11 |
| 16 | `backup-central` | Backup | Central de backup | aba backup | 5 |
| 17 | `config-usuarios` | Configurações | Usuários e permissões | aba configuracoes | 5 |

## Primeiros passos

### Conhecendo o sistema

- **id:** `geral-primeiros-passos` · **ícone:** `fa-compass` · **permissão:** todos
- **Objetivo:** Menu, cabeçalho, notificações, mensagens, treinamento e modos de tela.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | — (cartão central) | ver | **Bem-vindo à Gestão Operacional** — Aqui ficam as atividades, rotinas, documentos, reuniões e a gestão de não conformidades do LAMIC. Vamos conhecer a tela em poucos passos. |
| 2 | `.sidebar nav` | ver | **Menu lateral** — Aqui ficam as abas do sistema. Você só consegue abrir as abas que o seu cadastro tem permissão. |
| 3 | `#btnPerfMode` | ver | **Modo leve** — Desliga animações e efeitos para o sistema ficar mais rápido em computadores mais simples. |
| 4 | `#btnDarkMode` | ver | **Modo noturno** — Liga o tema escuro. A escolha fica salva neste navegador. |
| 5 | `#currentuserBox` | ver | **Seu usuário** — Seu nome e o botão para sair. |
| 6 | `.header .title-area` | ver · condicional | **Onde você está** — O título e o subtítulo mostram a aba aberta no momento. |
| 7 | `[data-tut="tb-tutorial"]` | ver | **Central de treinamento** — Aqui ficam os tutoriais disponíveis para o seu acesso. Os concluídos ganham um selo verde. |
| 8 | `#notificationContainer` | ver · condicional | **Notificações** — O sino avisa registros vencidos ou perto do prazo nas abas que você acessa. |
| 9 | `#newCardsContainer` | ver · condicional | **Novos cards** — Cards em que você foi colocado como responsável e ainda não abriu. |
| 10 | `#messagesContainer` | ver · condicional | **Mensagens** — Conversas com a equipe, dentro do sistema. |
| 11 | — (cartão central) | ver | **Pronto!** — Agora você conhece a estrutura da tela. Explore os outros tutoriais da Central de treinamento. |

### Tour pelas abas

- **id:** `geral-telas` · **ícone:** `fa-map` · **permissão:** todos
- **Objetivo:** Apresentação de cada aba do menu que o seu acesso permite abrir.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | — (cartão central) | ver | **Tour pelas abas** — Vamos passar por cada aba do menu e ver para que ela serve. Só aparecem as abas que o seu acesso permite. |
| 2 | `#tabDashboard` | clique · condicional · avança se deu certo | **Dashboard** — Clique em Dashboard no menu lateral. |
| 3 | `#dashboardContent` | ver · condicional | **Dashboard** — Indicadores de tarefas e ocorrências: atrasos, conclusões por setor e publicações recentes. |
| 4 | `#tabAtividades` | clique · condicional · avança se deu certo | **Atividades** — Clique em Atividades no menu lateral. |
| 5 | `#viewToggleModuleBar` | ver · condicional | **Atividades** — Tarefas e projetos pontuais, com responsável, prazo e checklist. |
| 6 | `#tabAuditoria` | clique · condicional · avança se deu certo | **Rotinas** — Clique em Rotinas no menu lateral. |
| 7 | `#viewToggleModuleBar` | ver · condicional | **Rotinas** — Rotinas que se repetem (diárias, semanais, mensais…) com agenda automática. |
| 8 | `#tabDocumentos` | clique · condicional · avança se deu certo | **Documentos** — Clique em Documentos no menu lateral. |
| 9 | `#viewToggleModuleBar` | ver · condicional | **Documentos** — Controle de documentos e das próximas revisões. |
| 10 | `#tabReunioes` | clique · condicional · avança se deu certo | **Reuniões** — Clique em Reuniões no menu lateral. |
| 11 | `#reunioesContent` | ver · condicional | **Reuniões** — Agenda de reuniões, pauta, participantes e atas. |
| 12 | `#tabOcorrencias` | clique · condicional · avança se deu certo | **Ocorrências** — Clique em Ocorrências no menu lateral. |
| 13 | `#ocorrenciasContent` | ver · condicional | **Ocorrências** — Registro de ocorrências por área, colaborador, categoria e motivo. |
| 14 | `#tabRnc` | clique · condicional · avança se deu certo | **RNC** — Clique em RNC no menu lateral. |
| 15 | `#rncContent` | ver · condicional | **RNC** — Relatórios de não conformidade: classificação, plano de ação e acompanhamento. |
| 16 | `#tabBackup` | clique · condicional · avança se deu certo | **Backup** — Clique em Backup no menu lateral. |
| 17 | `#backupContent` | ver · condicional | **Backup** — Baixar e restaurar os dados do sistema. |
| 18 | — (cartão central) | ver | **Pronto!** — Você conheceu as abas do seu acesso. Cada uma tem tutoriais próprios na Central de treinamento. |

## Dashboard

### Lendo o Dashboard

- **id:** `dashboard-indicadores` · **ícone:** `fa-chart-pie` · **permissão:** aba dashboard
- **Objetivo:** Abas de tarefas e ocorrências, filtros e indicadores.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabDashboard` | clique · avança se deu certo | **Abrir o Dashboard** — Clique em Dashboard no menu lateral. |
| 2 | `#dashSubtabsBar` | ver | **Tarefas e Ocorrências** — O painel tem duas visões: Tarefas (atividades, rotinas e documentos) e Ocorrências. |
| 3 | `#filtersBarDashboard` | ver · condicional | **Filtros do painel** — Filtre os indicadores por área, responsável e revisor. O período fica no botão de Data do cabeçalho. |
| 4 | `#fbarMyTasksDash` | ver · condicional | **Minhas tarefas** — Mostra só o que está com você, como responsável ou revisor. |
| 5 | `#dashboardContent` | ver | **Indicadores** — Totais, atrasados, concluídos e gráficos por setor. Clique em um indicador (fora do treinamento) para ver a lista correspondente. |
| 6 | `#dashSubtabOcorrencias` | clique · condicional · avança se deu certo | **Ocorrências** — Clique em Ocorrências para ver os indicadores de ocorrências. |
| 7 | `#dashboardOcContent` | ver · condicional | **Painel de ocorrências** — Ocorrências por tipo, categoria, motivo e colaborador, com os filtros próprios logo acima. |
| 8 | — (cartão central) | ver | **Pronto!** — Você sabe ler o Dashboard. Use os filtros para focar no seu setor. |

## Atividades

### Navegando nas Atividades

- **id:** `atividades-navegar` · **ícone:** `fa-compass` · **permissão:** aba atividades
- **Objetivo:** Kanban, lista, calendário, filtros e busca.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabAtividades` | clique · avança se deu certo | **Abrir Atividades** — Clique em Atividades no menu lateral. |
| 2 | `#viewToggleModuleBar` | ver | **Modos de visualização** — Os mesmos registros podem ser vistos em Kanban (colunas por status), Lista (agrupada por pastas) ou Calendário (por data). |
| 3 | `#btnViewKanban` | clique · avança se deu certo | **Kanban** — Clique em Kanban. Cada coluna é um status; arraste o card de uma coluna para outra para mudar o status. |
| 4 | `#kanbanBoard` | ver | **Quadro** — Clique em um card (fora do treinamento) para abrir os detalhes, checklist, anexos e histórico. |
| 5 | `#btnViewCalendar` | clique · avança se deu certo | **Calendário** — Clique em Calendário para ver os registros distribuídos pelas datas de previsão. |
| 6 | `#calendarBoard` | ver | **Agenda do mês** — Os registros aparecem no dia em que vencem. Vencidos ficam destacados. |
| 7 | `#btnViewList` | clique | **Lista** — Clique em Lista para voltar à visão em lista. |
| 8 | `#filtersBarWrap` | ver · condicional | **Filtros** — Filtre por área, responsável, revisor, status e mais. Minhas tarefas mostra só o que está com você. |
| 9 | `#fbarSearchWrap` | ver · condicional | **Busca** — Procura pelo título do registro. |
| 10 | `#btnSetorFilter` | ver · condicional | **Setores** — Escolhe quais setores aparecem. Você só vê os setores liberados para o seu cadastro. |
| 11 | — (cartão central) | ver | **Pronto!** — Você sabe encontrar suas atividades. |

### Criar uma atividade

- **id:** `atividades-criar` · **ícone:** `fa-plus` · **permissão:** aba atividades + editar cards
- **Objetivo:** Título, setor, status, prazo, responsáveis e checklist.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabAtividades` | clique · avança se deu certo | **Abrir Atividades** — Clique em Atividades no menu lateral. |
| 2 | `#addBtn` | clique · avança se deu certo | **Novo registro** — O botão + no canto da tela abre a gaveta de uma nova atividade. |
| 3 | `#ativTitulo` | digitar (sugestão: "Treinamento — organizar arquivo") · espera `#modalAtividades.open` | **Título** — Dê um nome curto e claro: é o que aparece no card e nas notificações. |
| 4 | `#ativDescricao` | digitar (sugestão: "Registro criado no treinamento.") · espera `#modalAtividades.open` | **Descrição** — Detalhe o que precisa ser feito. É opcional. |
| 5 | `#sms-${pre}` | ver · espera `#modalAtividades.open` | **Setor** — Obrigatório. Escolha um ou mais setores; só aparecem os setores liberados para você. |
| 6 | `grupo do campo` | ver · espera `#modalAtividades.open` | **Status** — Define a coluna do Kanban em que o registro entra. |
| 7 | `grupo do campo` | ver · espera `#modalAtividades.open` | **Prazo** — A data usada no calendário e nos alertas de atraso. Alerta (dias antes) avisa com antecedência. |
| 8 | `grupo do campo` | ver · espera `#modalAtividades.open` | **Responsáveis** — Obrigatório. Quem executa. Os responsáveis recebem o card em Novos cards (envelope do topo). |
| 9 | `#modalAtividades .drawer-tabs` | ver · espera `#modalAtividades.open` · condicional | **Checklist e anexos** — Nas outras abas da gaveta você monta o checklist de execução e anexa arquivos. |
| 10 | `#modalAtividades .form-drawer-footer` | ver · espera `#modalAtividades.open` | **Salvar** — Salvar Registro grava o card. Fora do treinamento, setor e responsável precisam estar preenchidos. |
| 11 | `#modalAtividades .btn-cancel` | clique · espera `#modalAtividades.open` · avança se deu certo | **Fechar** — Clique em Cancelar para fechar a gaveta. Como há dados digitados, o sistema pede confirmação para descartar. |
| 12 | — (cartão central) | ver | **Pronto!** — Agora você sabe criar uma nova atividade. Para editar, clique no card e use o lápis. |

## Rotinas

### Navegando nas Rotinas

- **id:** `rotinas-navegar` · **ícone:** `fa-compass` · **permissão:** aba auditoria
- **Objetivo:** Kanban, lista, calendário, filtros e busca.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabAuditoria` | clique · avança se deu certo | **Abrir Rotinas** — Clique em Rotinas no menu lateral. |
| 2 | `#viewToggleModuleBar` | ver | **Modos de visualização** — Os mesmos registros podem ser vistos em Kanban (colunas por status), Lista (agrupada por pastas) ou Calendário (por data). |
| 3 | `#btnViewKanban` | clique · avança se deu certo | **Kanban** — Clique em Kanban. Cada coluna é um status; arraste o card de uma coluna para outra para mudar o status. |
| 4 | `#kanbanBoard` | ver | **Quadro** — Clique em um card (fora do treinamento) para abrir os detalhes, checklist, anexos e histórico. |
| 5 | `#btnViewCalendar` | clique · avança se deu certo | **Calendário** — Clique em Calendário para ver os registros distribuídos pelas datas de previsão. |
| 6 | `#calendarBoard` | ver | **Agenda do mês** — Os registros aparecem no dia em que vencem. Vencidos ficam destacados. |
| 7 | `#btnViewList` | clique | **Lista** — Clique em Lista para voltar à visão em lista. |
| 8 | `#filtersBarWrap` | ver · condicional | **Filtros** — Filtre por área, responsável, revisor, status e mais. Minhas tarefas mostra só o que está com você. |
| 9 | `#fbarSearchWrap` | ver · condicional | **Busca** — Procura pelo título do registro. |
| 10 | `#btnSetorFilter` | ver · condicional | **Setores** — Escolhe quais setores aparecem. Você só vê os setores liberados para o seu cadastro. |
| 11 | — (cartão central) | ver | **Pronto!** — Você sabe acompanhar as rotinas. |

### Criar uma rotina

- **id:** `rotinas-criar` · **ícone:** `fa-plus` · **permissão:** aba auditoria + editar cards
- **Objetivo:** Dados da rotina, frequência e agenda automática.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabAuditoria` | clique · avança se deu certo | **Abrir Rotinas** — Clique em Rotinas no menu lateral. |
| 2 | `#addBtn` | clique · avança se deu certo | **Novo registro** — O botão + no canto da tela abre a gaveta de uma nova rotina. |
| 3 | `#auditTitulo` | digitar (sugestão: "Treinamento — conferência semanal") · espera `#modalAuditoria.open` | **Título** — Dê um nome curto e claro: é o que aparece no card e nas notificações. |
| 4 | `#auditDescricao` | digitar (sugestão: "Registro criado no treinamento.") · espera `#modalAuditoria.open` | **Descrição** — Detalhe o que precisa ser feito. É opcional. |
| 5 | `#sms-${pre}` | ver · espera `#modalAuditoria.open` | **Setor** — Obrigatório. Escolha um ou mais setores; só aparecem os setores liberados para você. |
| 6 | `grupo do campo` | ver · espera `#modalAuditoria.open` | **Status** — Define a coluna do Kanban em que o registro entra. |
| 7 | `grupo do campo` | ver · espera `#modalAuditoria.open` | **Prazo** — A data usada no calendário e nos alertas de atraso. Alerta (dias antes) avisa com antecedência. |
| 8 | `grupo do campo` | ver · espera `#modalAuditoria.open` | **Repetição** — Em Rotina e Frequência você define se o registro se repete (diário, semanal, mensal…). O sistema gera as próximas datas sozinho. |
| 9 | `grupo do campo` | ver · espera `#modalAuditoria.open` | **Responsáveis** — Obrigatório. Quem executa. Os responsáveis recebem o card em Novos cards (envelope do topo). |
| 10 | `#modalAuditoria .drawer-tabs` | ver · espera `#modalAuditoria.open` · condicional | **Checklist e anexos** — Nas outras abas da gaveta você monta o checklist de execução e anexa arquivos. |
| 11 | `#modalAuditoria .form-drawer-footer` | ver · espera `#modalAuditoria.open` | **Salvar** — Salvar Registro grava o card. Fora do treinamento, setor e responsável precisam estar preenchidos. |
| 12 | `#modalAuditoria .btn-cancel` | clique · espera `#modalAuditoria.open` · avança se deu certo | **Fechar** — Clique em Cancelar para fechar a gaveta. Como há dados digitados, o sistema pede confirmação para descartar. |
| 13 | — (cartão central) | ver | **Pronto!** — Agora você sabe criar uma nova rotina. Para editar, clique no card e use o lápis. |

## Documentos

### Navegando nos Documentos

- **id:** `documentos-navegar` · **ícone:** `fa-compass` · **permissão:** aba documentos
- **Objetivo:** Kanban, lista, calendário de revisões, filtros e busca.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabDocumentos` | clique · avança se deu certo | **Abrir Documentos** — Clique em Documentos no menu lateral. |
| 2 | `#viewToggleModuleBar` | ver | **Modos de visualização** — Os mesmos registros podem ser vistos em Kanban (colunas por status), Lista (agrupada por pastas) ou Calendário (por data). |
| 3 | `#btnViewKanban` | clique · avança se deu certo | **Kanban** — Clique em Kanban. Cada coluna é um status; arraste o card de uma coluna para outra para mudar o status. |
| 4 | `#kanbanBoard` | ver | **Quadro** — Clique em um card (fora do treinamento) para abrir os detalhes, checklist, anexos e histórico. |
| 5 | `#btnViewCalendar` | clique · avança se deu certo | **Calendário** — Clique em Calendário para ver os registros distribuídos pelas datas de previsão. |
| 6 | `#calendarBoard` | ver | **Agenda do mês** — Os registros aparecem no dia em que vencem. Vencidos ficam destacados. |
| 7 | `#btnViewList` | clique | **Lista** — Clique em Lista para voltar à visão em lista. |
| 8 | `#filtersBarWrap` | ver · condicional | **Filtros** — Filtre por área, responsável, revisor, status e mais. Minhas tarefas mostra só o que está com você. |
| 9 | `#fbarSearchWrap` | ver · condicional | **Busca** — Procura pelo título do registro. |
| 10 | `#btnSetorFilter` | ver · condicional | **Setores** — Escolhe quais setores aparecem. Você só vê os setores liberados para o seu cadastro. |
| 11 | — (cartão central) | ver | **Pronto!** — Você sabe acompanhar os documentos e suas revisões. |

### Cadastrar um documento

- **id:** `documentos-criar` · **ícone:** `fa-plus` · **permissão:** aba documentos + editar cards
- **Objetivo:** Dados do documento, próxima revisão e responsáveis.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabDocumentos` | clique · avança se deu certo | **Abrir Documentos** — Clique em Documentos no menu lateral. |
| 2 | `#addBtn` | clique · avança se deu certo | **Novo registro** — O botão + no canto da tela abre a gaveta de um novo documento. |
| 3 | `#docTitulo` | digitar (sugestão: "Treinamento — POP de recepção") · espera `#modalDocumentos.open` | **Título** — Dê um nome curto e claro: é o que aparece no card e nas notificações. |
| 4 | `#docDescricao` | digitar (sugestão: "Registro criado no treinamento.") · espera `#modalDocumentos.open` | **Descrição** — Detalhe o que precisa ser feito. É opcional. |
| 5 | `#sms-${pre}` | ver · espera `#modalDocumentos.open` | **Setor** — Obrigatório. Escolha um ou mais setores; só aparecem os setores liberados para você. |
| 6 | `grupo do campo` | ver · espera `#modalDocumentos.open` | **Status** — Define a coluna do Kanban em que o registro entra. |
| 7 | `grupo do campo` | ver · espera `#modalDocumentos.open` | **Prazo** — A data usada no calendário e nos alertas de atraso. Alerta (dias antes) avisa com antecedência. |
| 8 | `grupo do campo` | ver · espera `#modalDocumentos.open` | **Responsáveis** — Obrigatório. Quem executa. Os responsáveis recebem o card em Novos cards (envelope do topo). |
| 9 | `#modalDocumentos .drawer-tabs` | ver · espera `#modalDocumentos.open` · condicional | **Checklist e anexos** — Nas outras abas da gaveta você monta o checklist de execução e anexa arquivos. |
| 10 | `#modalDocumentos .form-drawer-footer` | ver · espera `#modalDocumentos.open` | **Salvar** — Salvar Registro grava o card. Fora do treinamento, setor e responsável precisam estar preenchidos. |
| 11 | `#modalDocumentos .btn-cancel` | clique · espera `#modalDocumentos.open` · avança se deu certo | **Fechar** — Clique em Cancelar para fechar a gaveta. Como há dados digitados, o sistema pede confirmação para descartar. |
| 12 | — (cartão central) | ver | **Pronto!** — Agora você sabe criar um novo documento. Para editar, clique no card e use o lápis. |

## Reuniões

### Agenda de reuniões

- **id:** `reunioes-agenda` · **ícone:** `fa-calendar-days` · **permissão:** aba reunioes
- **Objetivo:** Visões da agenda, próximas reuniões e calendário.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabReunioes` | clique · avança se deu certo | **Abrir Reuniões** — Clique em Reuniões no menu lateral. |
| 2 | `#reuViews` | ver | **Visões** — Veja a agenda por dia, semana, mês ou em lista. |
| 3 | `#reuMini` | ver · condicional | **Calendário** — Clique em um dia para ir direto até ele. |
| 4 | `#reuUpcoming` | ver · condicional | **Próximas reuniões** — As próximas reuniões em que você participa. |
| 5 | `#reuMain` | ver | **Agenda** — Clique em uma reunião (fora do treinamento) para ver pauta, participantes, link e ata. |
| 6 | — (cartão central) | ver | **Pronto!** — Você sabe consultar a agenda de reuniões. |

### Agendar uma reunião

- **id:** `reunioes-criar` · **ícone:** `fa-plus` · **permissão:** aba reunioes + criar/editar reuniões
- **Objetivo:** Título, data, participantes e link da reunião.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabReunioes` | clique · avança se deu certo | **Abrir Reuniões** — Clique em Reuniões no menu lateral. |
| 2 | `#reuNewBtn` | clique · avança se deu certo | **Nova reunião** — Clique em Nova reunião. |
| 3 | `#reuFTitulo` | digitar (sugestão: "Treinamento — alinhamento da equipe") | **Título** — O assunto da reunião. |
| 4 | `#reuFPart` | ver · condicional | **Participantes** — Quem participa. Eles veem a reunião na agenda e recebem o aviso. |
| 5 | `#reuFMeet` | ver · condicional | **Link** — Link da chamada de vídeo, se for on-line. |
| 6 | `#reuFSave` | ver | **Salvar** — Grava a reunião. Fora do treinamento, data e horário precisam estar preenchidos. |
| 7 | `#reuFormModal .reu-modal-foot .reu-btn:not(.reu-btn--pri):not(.reu-btn--danger)` | clique · avança se deu certo | **Fechar** — Clique em Cancelar. Como há dados digitados, o sistema pede confirmação para fechar sem salvar. |
| 8 | — (cartão central) | ver | **Pronto!** — Você sabe agendar uma reunião. |

## Ocorrências

### Consultar ocorrências

- **id:** `ocorrencias-consultar` · **ícone:** `fa-magnifying-glass` · **permissão:** aba ocorrencias
- **Objetivo:** Tipos, filtros de data e setor, busca e tabela.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabOcorrencias` | clique · avança se deu certo | **Abrir Ocorrências** — Clique em Ocorrências no menu lateral. |
| 2 | `#ocTypeBtn` | ver | **Área** — Escolha a área (tipo) de ocorrência que quer ver. |
| 3 | `#ocHeadDateWrap` | ver · condicional | **Período** — Filtra as ocorrências pela data. |
| 4 | `#ocHeadSetorWrap` | ver · condicional | **Setores** — Filtra pelos setores do seu acesso. |
| 5 | `#ocSearchToggleBtn` | ver · condicional | **Busca** — Procura por colaborador, motivo ou comentário. |
| 6 | `#ocXlsxBtn` | ver · condicional | **Exportar** — Baixa a lista filtrada em planilha Excel. |
| 7 | `#ocorrenciasContent` | ver | **Lista** — Clique em uma ocorrência (fora do treinamento) para ver os detalhes. |
| 8 | — (cartão central) | ver | **Pronto!** — Você sabe consultar as ocorrências. |

### Registrar uma ocorrência

- **id:** `ocorrencias-registrar` · **ícone:** `fa-plus` · **permissão:** aba ocorrencias + registrar ocorrências
- **Objetivo:** Área, data, colaborador, setor, categoria, motivo e comentário.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabOcorrencias` | clique · avança se deu certo | **Abrir Ocorrências** — Clique em Ocorrências no menu lateral. |
| 2 | `#addBtn` | clique · avança se deu certo | **Nova ocorrência** — O botão + abre a gaveta de registro. |
| 3 | `grupo do campo` | ver · espera `#modalOcorrencia.open` | **Área** — A área da ocorrência. Define as categorias e motivos disponíveis. |
| 4 | `grupo do campo` | ver · espera `#modalOcorrencia.open` | **Data** — Quando aconteceu. Já vem com a data de hoje. |
| 5 | `grupo do campo` | ver · espera `#modalOcorrencia.open` | **Colaborador** — Quem está envolvido. Digite para buscar. |
| 6 | `grupo do campo` | ver · espera `#modalOcorrencia.open` | **Setor** — O setor onde aconteceu. |
| 7 | `grupo do campo` | ver · espera `#modalOcorrencia.open` | **Categoria e motivo** — Classifique a ocorrência. O motivo aparece conforme a categoria escolhida. |
| 8 | `#ocFComentario` | digitar (sugestão: "Ocorrência registrada no treinamento.") · espera `#modalOcorrencia.open` | **Comentário** — Descreva o que aconteceu. |
| 9 | `#modalOcorrencia [onclick="ocSaveForm()"]` | ver · espera `#modalOcorrencia.open` | **Salvar** — Grava a ocorrência. Os campos com * são obrigatórios. |
| 10 | `#modalOcorrencia .form-drawer-header [onclick="ocCloseDrawer()"]` ou `#modalOcorrencia .form-drawer-footer [onclick="ocCloseDrawer()"]` | clique · espera `#modalOcorrencia.open` · avança se deu certo | **Fechar** — Clique em Cancelar para fechar sem salvar. Como há dados digitados, o sistema pede confirmação para descartar. |
| 11 | — (cartão central) | ver | **Pronto!** — Você sabe registrar uma ocorrência. |

## RNC

### Acompanhar as RNC

- **id:** `rnc-consultar` · **ícone:** `fa-magnifying-glass` · **permissão:** aba rnc
- **Objetivo:** Visões, filtros, busca e avisos da RNC.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabRnc` | clique · avança se deu certo | **Abrir RNC** — Clique em RNC no menu lateral. |
| 2 | `#rncContent` | ver | **Relatórios de não conformidade** — Cada RNC tem classificação (crítica, maior, menor), origem, plano de ação e status. |
| 3 | `#rncHeadDateWrap` | ver · condicional | **Período** — Filtra as RNC pela data. |
| 4 | `#rncHeadSetorWrap` | ver · condicional | **Setores** — Filtra pelos setores do seu acesso. |
| 5 | `#rncSearchWrap` | ver · condicional | **Busca** — Procura pelo título ou descrição. |
| 6 | `#rncNotificationContainer` | ver · condicional | **Avisos da RNC** — O sino desta aba avisa RNC vencidas ou perto do prazo. |
| 7 | — (cartão central) | ver | **Pronto!** — Você sabe acompanhar as RNC. |

### Abrir uma RNC

- **id:** `rnc-abrir` · **ícone:** `fa-plus` · **permissão:** aba rnc + criar/editar RNC
- **Objetivo:** Título, setor, classificação, origem, descrição e plano de ação.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabRnc` | clique · avança se deu certo | **Abrir RNC** — Clique em RNC no menu lateral. |
| 2 | `#addBtn` | clique · avança se deu certo | **Nova RNC** — O botão + abre a gaveta da RNC. |
| 3 | `#rncFTitulo` | digitar (sugestão: "Treinamento — amostra sem identificação") · espera `#modalRnc.open` | **Título** — Resumo da não conformidade. |
| 4 | `#rncFSetor` | ver · espera `#modalRnc.open` | **Setor** — O setor onde a não conformidade aconteceu. |
| 5 | `#modalRnc [onclick="rncSelectClass('maior')"]` | clique · espera `#modalRnc.open` | **Classificação** — Clique em Maior. A classificação (crítica, maior ou menor) define a gravidade e os prazos. |
| 6 | `#rncFOrigem` | ver · espera `#modalRnc.open` | **Origem e detalhamento** — De onde veio a não conformidade (auditoria, reclamação, ocorrência…) e o detalhe. |
| 7 | `#rncFDescricao` | digitar (sugestão: "Descrição feita no treinamento.") · espera `#modalRnc.open` | **Descrição do ocorrido** — Conte o que aconteceu, com o máximo de detalhes. |
| 8 | `#rncFPlanoAcao` | ver · espera `#modalRnc.open` | **Plano de ação** — O que será feito para corrigir e evitar que se repita, com datas de início e conclusão. |
| 9 | `#modalRnc [onclick="rncSaveForm()"]` | ver · espera `#modalRnc.open` | **Salvar** — Grava a RNC. Os campos com * são obrigatórios. |
| 10 | `#modalRnc .form-drawer-header [onclick="rncCloseDrawerGuarded()"]` ou `#modalRnc .form-drawer-footer .btn-cancel` | clique · espera `#modalRnc.open` · avança se deu certo | **Fechar** — Clique em Cancelar para fechar. Como há dados digitados, o sistema pede confirmação para descartar. |
| 11 | — (cartão central) | ver | **Pronto!** — Você sabe abrir uma RNC. |

## Backup

### Central de backup

- **id:** `backup-central` · **ícone:** `fa-cloud-arrow-down` · **permissão:** aba backup
- **Objetivo:** Baixar os dados e restaurar a partir de um arquivo.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabBackup` | clique · avança se deu certo | **Abrir Backup** — Clique em Backup no menu lateral. |
| 2 | `#backupContent .backup-card-hero` | ver | **Central de Backup** — Guarde uma cópia dos dados ou restaure uma cópia anterior. |
| 3 | `#backupContent .btn-export` | ver | **Baixar dados** — Baixa um arquivo com todos os registros. Guarde em local seguro. |
| 4 | `#backupContent .btn-import` | ver | **Restaurar** — Envia um arquivo de backup e substitui os dados atuais. Use com cuidado. No treinamento, nada é gravado. |
| 5 | — (cartão central) | ver | **Pronto!** — Você conhece a Central de Backup. |

## Configurações

### Usuários e permissões

- **id:** `config-usuarios` · **ícone:** `fa-users-gear` · **permissão:** aba configuracoes
- **Objetivo:** Cadastro de usuários, grupos e o que cada um pode fazer.

| # | Alvo | Ação | Legenda |
|---|---|---|---|
| 1 | `#tabConfiguracoes` | clique · avança se deu certo | **Abrir Configurações** — Clique em Configurações no menu lateral. |
| 2 | `#configContent .usr-page-header` | ver | **Usuários** — Lista de quem acessa a Gestão Operacional. |
| 3 | `#configContent .cfg-section-tabs` | ver · condicional | **Usuários e grupos** — Em Grupos você define permissões uma vez e aplica a vários usuários. |
| 4 | `#cfgNewBtn` | ver · condicional | **Novo usuário** — Cadastra um usuário. No cadastro você escolhe as abas permitidas, os setores e as permissões (editar cards, RNC, reuniões, ocorrências). Os tutoriais de cada pessoa seguem essas permissões. |
| 5 | — (cartão central) | ver | **Pronto!** — Você conhece a área de usuários e permissões. |
