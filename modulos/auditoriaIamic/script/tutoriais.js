// ═══════════════════════════════════════════════════════════════
// tutoriais.js — Catálogo de tutoriais da Central de treinamento
// GESTÃO OPERACIONAL
// ═══════════════════════════════════════════════════════════════
//
// Fonte de verdade dos tutoriais; Tutorial.md descreve cada um
// (refazer com: node ferramentas/gerar-tutorial-md.js).
// Ao mudar uma tela ou fluxo coberto aqui, pergunte antes de atualizar
// este arquivo e o Tutorial.md (o processo pode estar em desenvolvimento).
//
// Tutorial: { id, modulo (chave de TUT_MODULOS), titulo, desc, icone, abas: [abas exigidas], permitido?: () => bool, passos }
//   abas       todas precisam estar liberadas para o usuário (mesma regra do menu lateral)
//   permitido  regra extra (ex.: poder editar cards); sem ela, basta ver as abas
// Formato do passo: veja o cabeçalho de tutorial.js.

// ── Ajudas ────────────────────────────────────────────────────
const fimTut = (texto, icone = 'fa-flag-checkered') => ({ titulo: 'Pronto!', icone, texto, acao: 'ver' });
const grupoTut = id => () => qsTut('#' + id)?.closest('.field-group') || qsTut('#' + id);
const gavetaTut = id => () => !!qsTut(`#${id}.open`);
const gavetaFechadaTut = () => !qsTut('.form-drawer.open');
const ocultoTut = sel => () => { const e = qsTut(sel); return !e || !visivelTut(e); };
const permEditarCardsTut = () => typeof userCanEditCards === 'function' && userCanEditCards();
// Mesmas funções que o módulo usa para liberar o "criar" (sem item = registro novo)
const permFnTut = (fn, campo, padrao, bloqueados = ['nao']) => () => {
  if (adminTut()) return true;
  if (typeof window[fn] === 'function') { const r = window[fn](null); return r === true || r === 'total' || r === 'parcial'; }
  const u = usuarioTut();
  return !!u && !bloqueados.includes(String(u[campo] ?? padrao));
};
const permReuTut = permFnTut('userCanManageReu', 'canManageReu', 'parcial');
const permOcTut = permFnTut('userCanEditOc', 'canManageOc', 'total', ['nao', 'visualizar']);
const permRncTut = permFnTut('userCanEditRnc', 'rncCanEdit', 'total');

// Passos de navegação nas abas com Kanban, Lista e Calendário
const passosVisaoTut = (aba, nome) => [
  passoMenuTut(aba, `Abrir ${nome}`, `Clique em <b>${nome}</b> no menu lateral.`),
  { alvo: '#viewToggleModuleBar', titulo: 'Modos de visualização', icone: 'fa-eye', acao: 'ver', antes: irAbaTut(aba),
    texto: 'Os mesmos registros podem ser vistos em <b>Kanban</b> (colunas por status), <b>Lista</b> (agrupada por pastas) ou <b>Calendário</b> (por data).' },
  { alvo: '#btnViewKanban', titulo: 'Kanban', icone: 'fa-columns', acao: 'clique', avancaSe: () => visivelTut(qsTut('#kanbanBoard')),
    texto: 'Clique em <b>Kanban</b>. Cada coluna é um status; arraste o card de uma coluna para outra para mudar o status.' },
  { alvo: '#kanbanBoard', titulo: 'Quadro', icone: 'fa-table-columns', acao: 'ver',
    texto: 'Clique em um card (fora do treinamento) para abrir os detalhes, checklist, anexos e histórico.',
    dica: 'Quem tem permissão de listas pode criar e renomear colunas pelo botão <b>Adicionar coluna</b>.' },
  { alvo: '#btnViewCalendar', titulo: 'Calendário', icone: 'fa-calendar-days', acao: 'clique', avancaSe: () => visivelTut(qsTut('#calendarBoard')),
    texto: 'Clique em <b>Calendário</b> para ver os registros distribuídos pelas datas de previsão.' },
  { alvo: '#calendarBoard', titulo: 'Agenda do mês', icone: 'fa-calendar', acao: 'ver',
    texto: 'Os registros aparecem no dia em que vencem. Vencidos ficam destacados.' },
  { alvo: '#btnViewList', titulo: 'Lista', icone: 'fa-list', acao: 'clique',
    texto: 'Clique em <b>Lista</b> para voltar à visão em lista.' },
  { alvo: '#filtersBarWrap', titulo: 'Filtros', icone: 'fa-filter', acao: 'ver', pular: ocultoTut('#filtersBarWrap'),
    texto: 'Filtre por área, responsável, revisor, status e mais. <b>Minhas tarefas</b> mostra só o que está com você.' },
  { alvo: '#fbarSearchWrap', titulo: 'Busca', icone: 'fa-magnifying-glass', acao: 'ver', pular: ocultoTut('#fbarSearchWrap'),
    texto: 'Procura pelo título do registro.' },
  { alvo: '#btnSetorFilter', titulo: 'Setores', icone: 'fa-building', acao: 'ver', pular: ocultoTut('#btnSetorFilter'),
    texto: 'Escolhe quais setores aparecem. Você só vê os setores liberados para o seu cadastro.' }
];

// Passos para criar um registro (Atividade, Rotina ou Documento) pela gaveta
const passosCriarTut = ({ aba, nome, gaveta, pre, exTitulo, datas }) => [
  passoMenuTut(aba, `Abrir ${nome.plural}`, `Clique em <b>${nome.plural}</b> no menu lateral.`),
  { alvo: '#addBtn', titulo: 'Novo registro', icone: 'fa-plus', acao: 'clique', antes: irAbaTut(aba), avancaSe: gavetaTut(gaveta),
    texto: `O botão <b>+</b> no canto da tela abre a gaveta de ${nome.novo}.` },
  { alvo: `#${pre}Titulo`, esperar: `#${gaveta}.open`, titulo: 'Título', icone: 'fa-heading', acao: 'digitar', valor: exTitulo,
    texto: 'Dê um nome curto e claro: é o que aparece no card e nas notificações.' },
  { alvo: `#${pre}Descricao`, esperar: `#${gaveta}.open`, titulo: 'Descrição', icone: 'fa-align-left', acao: 'digitar', valor: 'Registro criado no treinamento.',
    texto: 'Detalhe o que precisa ser feito. É opcional.' },
  { alvo: () => qsTut(`#sms-${pre}`)?.closest('.field-group'), esperar: `#${gaveta}.open`,
    titulo: 'Setor', icone: 'fa-building', acao: 'ver',
    texto: 'Obrigatório. Escolha um ou mais setores; só aparecem os setores liberados para você.' },
  { alvo: grupoTut(`${pre}Status`), esperar: `#${gaveta}.open`, titulo: 'Status', icone: 'fa-signal', acao: 'ver',
    texto: 'Define a coluna do Kanban em que o registro entra.' },
  { alvo: grupoTut(datas), esperar: `#${gaveta}.open`, titulo: 'Prazo', icone: 'fa-calendar-check', acao: 'ver',
    texto: 'A data usada no calendário e nos alertas de atraso. <b>Alerta (dias antes)</b> avisa com antecedência.' },
  { alvo: grupoTut(`${pre}Responsavel`), esperar: `#${gaveta}.open`, titulo: 'Responsáveis', icone: 'fa-user-check', acao: 'ver',
    texto: 'Obrigatório. Quem executa. Os responsáveis recebem o card em <b>Novos cards</b> (envelope do topo).' },
  { alvo: `#${gaveta} .drawer-tabs`, esperar: `#${gaveta}.open`, titulo: 'Checklist e anexos', icone: 'fa-check-square', acao: 'ver', pular: ocultoTut(`#${gaveta} .drawer-tabs`),
    texto: 'Nas outras abas da gaveta você monta o <b>checklist</b> de execução e anexa arquivos.' },
  { alvo: `#${gaveta} .form-drawer-footer`, esperar: `#${gaveta}.open`, titulo: 'Salvar', icone: 'fa-floppy-disk', acao: 'ver',
    texto: '<b>Salvar Registro</b> grava o card. Fora do treinamento, setor e responsável precisam estar preenchidos.' },
  { alvo: `#${gaveta} .btn-cancel`, esperar: `#${gaveta}.open`, titulo: 'Fechar', icone: 'fa-xmark', acao: 'clique', avancaSe: gavetaFechadaTut,
    texto: 'Clique em <b>Cancelar</b> para fechar a gaveta. Como há dados digitados, o sistema pede confirmação para descartar.' },
  fimTut(`Agora você sabe criar ${nome.novo}. Para editar, clique no card e use o lápis.`)
];

const TUTORIAIS = [
  // ── Primeiros passos ────────────────────────────────────────
  {
    id: 'geral-primeiros-passos', modulo: 'geral', icone: 'fa-compass', abas: [],
    titulo: 'Conhecendo o sistema', desc: 'Menu, cabeçalho, notificações, mensagens, treinamento e modos de tela.',
    passos: [
      { titulo: 'Bem-vindo à Gestão Operacional', icone: 'fa-hand-sparkles', antes: () => { fecharMenuTut(); fecharPopsTut(); },
        texto: 'Aqui ficam as atividades, rotinas, documentos, reuniões e a gestão de não conformidades do LAMIC. Vamos conhecer a tela em poucos passos.' },
      { alvo: '.sidebar nav', titulo: 'Menu lateral', icone: 'fa-bars', acao: 'ver', antes: abrirMenuTut,
        texto: 'Aqui ficam as abas do sistema. Você só consegue abrir as abas que o <b>seu cadastro</b> tem permissão.' },
      { alvo: () => qsTut('#btnPerfMode')?.closest('.sidebar-darkmode-row'), titulo: 'Modo leve', icone: 'fa-bolt', acao: 'ver', antes: abrirMenuTut,
        texto: 'Desliga animações e efeitos para o sistema ficar mais rápido em computadores mais simples.' },
      { alvo: () => qsTut('#btnDarkMode')?.closest('.sidebar-darkmode-row'), titulo: 'Modo noturno', icone: 'fa-moon', acao: 'ver', antes: abrirMenuTut,
        texto: 'Liga o tema escuro. A escolha fica salva neste navegador.' },
      { alvo: '#currentuserBox', titulo: 'Seu usuário', icone: 'fa-user', acao: 'ver', antes: abrirMenuTut,
        texto: 'Seu nome e o botão para sair.' },
      { alvo: '.header .title-area', titulo: 'Onde você está', icone: 'fa-location-dot', acao: 'ver', antes: () => { fecharMenuTut(); }, pular: ocultoTut('.header .title-area'),
        texto: 'O título e o subtítulo mostram a aba aberta no momento.' },
      { alvo: '[data-tut="tb-tutorial"]', titulo: 'Central de treinamento', icone: 'fa-graduation-cap', acao: 'ver',
        texto: 'Aqui ficam os tutoriais disponíveis para o seu acesso. Os concluídos ganham um selo verde.' },
      { alvo: '#notificationContainer', titulo: 'Notificações', icone: 'fa-bell', acao: 'ver', pular: ocultoTut('#notificationContainer'),
        texto: 'O sino avisa registros vencidos ou perto do prazo nas abas que você acessa.' },
      { alvo: '#newCardsContainer', titulo: 'Novos cards', icone: 'fa-envelope', acao: 'ver', pular: ocultoTut('#newCardsContainer'),
        texto: 'Cards em que você foi colocado como responsável e ainda não abriu.' },
      { alvo: '#messagesContainer', titulo: 'Mensagens', icone: 'fa-comments', acao: 'ver', pular: ocultoTut('#messagesContainer'),
        texto: 'Conversas com a equipe, dentro do sistema.' },
      fimTut('Agora você conhece a estrutura da tela. Explore os outros tutoriais da Central de treinamento.')
    ]
  },
  {
    // Uma parada por aba; abas sem permissão são puladas
    id: 'geral-telas', modulo: 'geral', icone: 'fa-map', abas: [],
    titulo: 'Tour pelas abas', desc: 'Apresentação de cada aba do menu que o seu acesso permite abrir.',
    passos: [
      { titulo: 'Tour pelas abas', icone: 'fa-map', antes: () => { fecharMenuTut(); fecharPopsTut(); },
        texto: 'Vamos passar por cada aba do menu e ver para que ela serve. Só aparecem as abas que o <b>seu acesso</b> permite.' },
      ...[
        ['dashboard', 'Dashboard', 'fa-chart-line', 'Indicadores de tarefas e ocorrências: atrasos, conclusões por setor e publicações recentes.', '#dashboardContent'],
        ['atividades', 'Atividades', 'fa-list-check', 'Tarefas e projetos pontuais, com responsável, prazo e checklist.', '#viewToggleModuleBar'],
        ['auditoria', 'Rotinas', 'fa-clipboard-check', 'Rotinas que se repetem (diárias, semanais, mensais…) com agenda automática.', '#viewToggleModuleBar'],
        ['documentos', 'Documentos', 'fa-file-alt', 'Controle de documentos e das próximas revisões.', '#viewToggleModuleBar'],
        ['reunioes', 'Reuniões', 'fa-people-group', 'Agenda de reuniões, pauta, participantes e atas.', '#reunioesContent'],
        ['ocorrencias', 'Ocorrências', 'fa-triangle-exclamation', 'Registro de ocorrências por área, colaborador, categoria e motivo.', '#ocorrenciasContent'],
        ['rnc', 'RNC', 'fa-circle-exclamation', 'Relatórios de não conformidade: classificação, plano de ação e acompanhamento.', '#rncContent'],
        ['backup', 'Backup', 'fa-database', 'Baixar e restaurar os dados do sistema.', '#backupContent']
      ].flatMap(([aba, nome, icone, texto, alvo]) => [
        passoMenuTut(aba, nome, `Clique em <b>${nome}</b> no menu lateral.`, { icone, pular: () => !abaPermitidaTut(aba) }),
        { alvo, titulo: nome, icone, acao: 'ver', antes: irAbaTut(aba), pular: () => !abaPermitidaTut(aba), texto }
      ]),
      fimTut('Você conheceu as abas do seu acesso. Cada uma tem tutoriais próprios na Central de treinamento.')
    ]
  },

  // ── Dashboard ───────────────────────────────────────────────
  {
    id: 'dashboard-indicadores', modulo: 'dashboard', icone: 'fa-chart-pie', abas: ['dashboard'],
    titulo: 'Lendo o Dashboard', desc: 'Abas de tarefas e ocorrências, filtros e indicadores.',
    passos: [
      passoMenuTut('dashboard', 'Abrir o Dashboard', 'Clique em <b>Dashboard</b> no menu lateral.'),
      { alvo: '#dashSubtabsBar', titulo: 'Tarefas e Ocorrências', icone: 'fa-layer-group', acao: 'ver', antes: irAbaTut('dashboard'),
        texto: 'O painel tem duas visões: <b>Tarefas</b> (atividades, rotinas e documentos) e <b>Ocorrências</b>.' },
      { alvo: '#filtersBarDashboard', titulo: 'Filtros do painel', icone: 'fa-filter', acao: 'ver', pular: ocultoTut('#filtersBarDashboard'),
        texto: 'Filtre os indicadores por área, responsável e revisor. O período fica no botão de <b>Data</b> do cabeçalho.' },
      { alvo: '#fbarMyTasksDash', titulo: 'Minhas tarefas', icone: 'fa-user', acao: 'ver', pular: ocultoTut('#fbarMyTasksDash'),
        texto: 'Mostra só o que está com você, como responsável ou revisor.' },
      { alvo: '#dashboardContent', titulo: 'Indicadores', icone: 'fa-chart-line', acao: 'ver',
        texto: 'Totais, atrasados, concluídos e gráficos por setor. Clique em um indicador (fora do treinamento) para ver a lista correspondente.' },
      { alvo: '#dashSubtabOcorrencias', titulo: 'Ocorrências', icone: 'fa-triangle-exclamation', acao: 'clique',
        pular: () => !abaPermitidaTut('ocorrencias') || ocultoTut('#dashSubtabOcorrencias')(),
        avancaSe: () => visivelTut(qsTut('#dashboardOcContent')),
        texto: 'Clique em <b>Ocorrências</b> para ver os indicadores de ocorrências.' },
      { alvo: '#dashboardOcContent', titulo: 'Painel de ocorrências', icone: 'fa-chart-column', acao: 'ver',
        pular: () => !visivelTut(qsTut('#dashboardOcContent')),
        texto: 'Ocorrências por tipo, categoria, motivo e colaborador, com os filtros próprios logo acima.' },
      fimTut('Você sabe ler o Dashboard. Use os filtros para focar no seu setor.')
    ]
  },

  // ── Atividades ──────────────────────────────────────────────
  {
    id: 'atividades-navegar', modulo: 'atividades', icone: 'fa-compass', abas: ['atividades'],
    titulo: 'Navegando nas Atividades', desc: 'Kanban, lista, calendário, filtros e busca.',
    passos: [...passosVisaoTut('atividades', 'Atividades'), fimTut('Você sabe encontrar suas atividades.')]
  },
  {
    id: 'atividades-criar', modulo: 'atividades', icone: 'fa-plus', abas: ['atividades'], permitido: permEditarCardsTut,
    titulo: 'Criar uma atividade', desc: 'Título, setor, status, prazo, responsáveis e checklist.',
    passos: passosCriarTut({ aba: 'atividades', nome: { plural: 'Atividades', novo: 'uma nova atividade' }, gaveta: 'modalAtividades', pre: 'ativ',
      exTitulo: 'Treinamento — organizar arquivo', datas: 'ativDataConclusao' })
  },

  // ── Rotinas ─────────────────────────────────────────────────
  {
    id: 'rotinas-navegar', modulo: 'auditoria', icone: 'fa-compass', abas: ['auditoria'],
    titulo: 'Navegando nas Rotinas', desc: 'Kanban, lista, calendário, filtros e busca.',
    passos: [...passosVisaoTut('auditoria', 'Rotinas'), fimTut('Você sabe acompanhar as rotinas.')]
  },
  {
    id: 'rotinas-criar', modulo: 'auditoria', icone: 'fa-plus', abas: ['auditoria'], permitido: permEditarCardsTut,
    titulo: 'Criar uma rotina', desc: 'Dados da rotina, frequência e agenda automática.',
    passos: (() => {
      const ps = passosCriarTut({ aba: 'auditoria', nome: { plural: 'Rotinas', novo: 'uma nova rotina' }, gaveta: 'modalAuditoria', pre: 'audit',
        exTitulo: 'Treinamento — conferência semanal', datas: 'auditDataPrevisao' });
      // Depois do prazo: repetição da rotina
      ps.splice(7, 0, { alvo: grupoTut('auditRotina'), esperar: '#modalAuditoria.open', titulo: 'Repetição', icone: 'fa-rotate', acao: 'ver',
        texto: 'Em <b>Rotina</b> e <b>Frequência</b> você define se o registro se repete (diário, semanal, mensal…). O sistema gera as próximas datas sozinho.' });
      return ps;
    })()
  },

  // ── Documentos ──────────────────────────────────────────────
  {
    id: 'documentos-navegar', modulo: 'documentos', icone: 'fa-compass', abas: ['documentos'],
    titulo: 'Navegando nos Documentos', desc: 'Kanban, lista, calendário de revisões, filtros e busca.',
    passos: [...passosVisaoTut('documentos', 'Documentos'), fimTut('Você sabe acompanhar os documentos e suas revisões.')]
  },
  {
    id: 'documentos-criar', modulo: 'documentos', icone: 'fa-plus', abas: ['documentos'], permitido: permEditarCardsTut,
    titulo: 'Cadastrar um documento', desc: 'Dados do documento, próxima revisão e responsáveis.',
    passos: passosCriarTut({ aba: 'documentos', nome: { plural: 'Documentos', novo: 'um novo documento' }, gaveta: 'modalDocumentos', pre: 'doc',
      exTitulo: 'Treinamento — POP de recepção', datas: 'docDataProximaRevisao' })
  },

  // ── Reuniões ────────────────────────────────────────────────
  {
    id: 'reunioes-agenda', modulo: 'reunioes', icone: 'fa-calendar-days', abas: ['reunioes'],
    titulo: 'Agenda de reuniões', desc: 'Visões da agenda, próximas reuniões e calendário.',
    passos: [
      passoMenuTut('reunioes', 'Abrir Reuniões', 'Clique em <b>Reuniões</b> no menu lateral.'),
      { alvo: '#reuViews', titulo: 'Visões', icone: 'fa-eye', acao: 'ver', antes: irAbaTut('reunioes'),
        texto: 'Veja a agenda por <b>dia</b>, <b>semana</b>, <b>mês</b> ou em <b>lista</b>.' },
      { alvo: '#reuMini', titulo: 'Calendário', icone: 'fa-calendar', acao: 'ver', pular: ocultoTut('#reuMini'),
        texto: 'Clique em um dia para ir direto até ele.' },
      { alvo: '#reuUpcoming', titulo: 'Próximas reuniões', icone: 'fa-clock', acao: 'ver', pular: ocultoTut('#reuUpcoming'),
        texto: 'As próximas reuniões em que você participa.' },
      { alvo: '#reuMain', titulo: 'Agenda', icone: 'fa-people-group', acao: 'ver',
        texto: 'Clique em uma reunião (fora do treinamento) para ver pauta, participantes, link e ata.' },
      fimTut('Você sabe consultar a agenda de reuniões.')
    ]
  },
  {
    id: 'reunioes-criar', modulo: 'reunioes', icone: 'fa-plus', abas: ['reunioes'], permitido: permReuTut,
    titulo: 'Agendar uma reunião', desc: 'Título, data, participantes e link da reunião.',
    passos: [
      passoMenuTut('reunioes', 'Abrir Reuniões', 'Clique em <b>Reuniões</b> no menu lateral.'),
      { alvo: '#reuNewBtn', titulo: 'Nova reunião', icone: 'fa-plus', acao: 'clique', antes: irAbaTut('reunioes'), avancaSe: () => visivelTut(qsTut('#reuFTitulo')),
        texto: 'Clique em <b>Nova reunião</b>.' },
      { alvo: '#reuFTitulo', titulo: 'Título', icone: 'fa-heading', acao: 'digitar', valor: 'Treinamento — alinhamento da equipe',
        texto: 'O assunto da reunião.' },
      { alvo: () => qsTut('#reuFPart')?.closest('.reu-field, .reu-f, label, div') || qsTut('#reuFPart'), titulo: 'Participantes', icone: 'fa-users', acao: 'ver', pular: ocultoTut('#reuFPart'),
        texto: 'Quem participa. Eles veem a reunião na agenda e recebem o aviso.' },
      { alvo: '#reuFMeet', titulo: 'Link', icone: 'fa-video', acao: 'ver', pular: ocultoTut('#reuFMeet'),
        texto: 'Link da chamada de vídeo, se for on-line.' },
      { alvo: '#reuFSave', titulo: 'Salvar', icone: 'fa-floppy-disk', acao: 'ver',
        texto: 'Grava a reunião. Fora do treinamento, data e horário precisam estar preenchidos.' },
      { alvo: '#reuFormModal .reu-modal-foot .reu-btn:not(.reu-btn--pri):not(.reu-btn--danger)', titulo: 'Fechar', icone: 'fa-xmark', acao: 'clique',
        avancaSe: () => !qsTut('#reuFormModal.open'),
        texto: 'Clique em <b>Cancelar</b>. Como há dados digitados, o sistema pede confirmação para fechar sem salvar.' },
      fimTut('Você sabe agendar uma reunião.')
    ]
  },

  // ── Ocorrências ─────────────────────────────────────────────
  {
    id: 'ocorrencias-consultar', modulo: 'ocorrencias', icone: 'fa-magnifying-glass', abas: ['ocorrencias'],
    titulo: 'Consultar ocorrências', desc: 'Tipos, filtros de data e setor, busca e tabela.',
    passos: [
      passoMenuTut('ocorrencias', 'Abrir Ocorrências', 'Clique em <b>Ocorrências</b> no menu lateral.'),
      { alvo: '#ocTypeBtn', titulo: 'Área', icone: 'fa-tags', acao: 'ver', antes: irAbaTut('ocorrencias'),
        texto: 'Escolha a área (tipo) de ocorrência que quer ver.' },
      { alvo: '#ocHeadDateWrap', titulo: 'Período', icone: 'fa-calendar-days', acao: 'ver', pular: ocultoTut('#ocHeadDateWrap'),
        texto: 'Filtra as ocorrências pela data.' },
      { alvo: '#ocHeadSetorWrap', titulo: 'Setores', icone: 'fa-building', acao: 'ver', pular: ocultoTut('#ocHeadSetorWrap'),
        texto: 'Filtra pelos setores do seu acesso.' },
      { alvo: '#ocSearchToggleBtn', titulo: 'Busca', icone: 'fa-magnifying-glass', acao: 'ver', pular: ocultoTut('#ocSearchToggleBtn'),
        texto: 'Procura por colaborador, motivo ou comentário.' },
      { alvo: '#ocXlsxBtn', titulo: 'Exportar', icone: 'fa-file-excel', acao: 'ver', pular: ocultoTut('#ocXlsxBtn'),
        texto: 'Baixa a lista filtrada em planilha Excel.' },
      { alvo: '#ocorrenciasContent', titulo: 'Lista', icone: 'fa-table', acao: 'ver',
        texto: 'Clique em uma ocorrência (fora do treinamento) para ver os detalhes.' },
      fimTut('Você sabe consultar as ocorrências.')
    ]
  },
  {
    id: 'ocorrencias-registrar', modulo: 'ocorrencias', icone: 'fa-plus', abas: ['ocorrencias'], permitido: permOcTut,
    titulo: 'Registrar uma ocorrência', desc: 'Área, data, colaborador, setor, categoria, motivo e comentário.',
    passos: [
      passoMenuTut('ocorrencias', 'Abrir Ocorrências', 'Clique em <b>Ocorrências</b> no menu lateral.'),
      { alvo: '#addBtn', titulo: 'Nova ocorrência', icone: 'fa-plus', acao: 'clique', antes: irAbaTut('ocorrencias'), avancaSe: gavetaTut('modalOcorrencia'),
        texto: 'O botão <b>+</b> abre a gaveta de registro.' },
      ...[
        ['ocFTipo', 'Área', 'fa-tags', 'A área da ocorrência. Define as categorias e motivos disponíveis.'],
        ['ocFData', 'Data', 'fa-calendar', 'Quando aconteceu. Já vem com a data de hoje.'],
        ['ocFColab', 'Colaborador', 'fa-user', 'Quem está envolvido. Digite para buscar.'],
        ['ocFSetor', 'Setor', 'fa-building', 'O setor onde aconteceu.'],
        ['ocFCategoria', 'Categoria e motivo', 'fa-list', 'Classifique a ocorrência. O <b>motivo</b> aparece conforme a categoria escolhida.']
      ].map(([id, titulo, icone, texto]) => ({ alvo: grupoTut(id), esperar: '#modalOcorrencia.open', titulo, icone, acao: 'ver', texto })),
      { alvo: '#ocFComentario', esperar: '#modalOcorrencia.open', titulo: 'Comentário', icone: 'fa-comment', acao: 'digitar', valor: 'Ocorrência registrada no treinamento.',
        texto: 'Descreva o que aconteceu.' },
      { alvo: '#modalOcorrencia [onclick="ocSaveForm()"]', esperar: '#modalOcorrencia.open', titulo: 'Salvar', icone: 'fa-floppy-disk', acao: 'ver',
        texto: 'Grava a ocorrência. Os campos com * são obrigatórios.' },
      { alvo: ['#modalOcorrencia .form-drawer-header [onclick="ocCloseDrawer()"]', '#modalOcorrencia .form-drawer-footer [onclick="ocCloseDrawer()"]'], esperar: '#modalOcorrencia.open',
        titulo: 'Fechar', icone: 'fa-xmark', acao: 'clique', avancaSe: gavetaFechadaTut,
        texto: 'Clique em <b>Cancelar</b> para fechar sem salvar. Como há dados digitados, o sistema pede confirmação para descartar.' },
      fimTut('Você sabe registrar uma ocorrência.')
    ]
  },

  // ── RNC ─────────────────────────────────────────────────────
  {
    id: 'rnc-consultar', modulo: 'rnc', icone: 'fa-magnifying-glass', abas: ['rnc'],
    titulo: 'Acompanhar as RNC', desc: 'Visões, filtros, busca e avisos da RNC.',
    passos: [
      passoMenuTut('rnc', 'Abrir RNC', 'Clique em <b>RNC</b> no menu lateral.'),
      { alvo: '#rncContent', titulo: 'Relatórios de não conformidade', icone: 'fa-circle-exclamation', acao: 'ver', antes: irAbaTut('rnc'),
        texto: 'Cada RNC tem classificação (crítica, maior, menor), origem, plano de ação e status.' },
      { alvo: '#rncHeadDateWrap', titulo: 'Período', icone: 'fa-calendar-days', acao: 'ver', pular: ocultoTut('#rncHeadDateWrap'),
        texto: 'Filtra as RNC pela data.' },
      { alvo: '#rncHeadSetorWrap', titulo: 'Setores', icone: 'fa-building', acao: 'ver', pular: ocultoTut('#rncHeadSetorWrap'),
        texto: 'Filtra pelos setores do seu acesso.' },
      { alvo: '#rncSearchWrap', titulo: 'Busca', icone: 'fa-magnifying-glass', acao: 'ver', pular: ocultoTut('#rncSearchWrap'),
        texto: 'Procura pelo título ou descrição.' },
      { alvo: '#rncNotificationContainer', titulo: 'Avisos da RNC', icone: 'fa-bell', acao: 'ver', pular: ocultoTut('#rncNotificationContainer'),
        texto: 'O sino desta aba avisa RNC vencidas ou perto do prazo.' },
      fimTut('Você sabe acompanhar as RNC.')
    ]
  },
  {
    id: 'rnc-abrir', modulo: 'rnc', icone: 'fa-plus', abas: ['rnc'], permitido: permRncTut,
    titulo: 'Abrir uma RNC', desc: 'Título, setor, classificação, origem, descrição e plano de ação.',
    passos: [
      passoMenuTut('rnc', 'Abrir RNC', 'Clique em <b>RNC</b> no menu lateral.'),
      { alvo: '#addBtn', titulo: 'Nova RNC', icone: 'fa-plus', acao: 'clique', antes: irAbaTut('rnc'), avancaSe: gavetaTut('modalRnc'),
        texto: 'O botão <b>+</b> abre a gaveta da RNC.' },
      { alvo: '#rncFTitulo', esperar: '#modalRnc.open', titulo: 'Título', icone: 'fa-heading', acao: 'digitar', valor: 'Treinamento — amostra sem identificação',
        texto: 'Resumo da não conformidade.' },
      { alvo: () => qsTut('#rncFSetor')?.closest('.field-group, .rnc-field, .form-group') || qsTut('#rncFSetor'), esperar: '#modalRnc.open', titulo: 'Setor', icone: 'fa-building', acao: 'ver',
        texto: 'O setor onde a não conformidade aconteceu.' },
      { alvo: `#modalRnc [onclick="rncSelectClass('maior')"]`, esperar: '#modalRnc.open', titulo: 'Classificação', icone: 'fa-layer-group', acao: 'clique',
        texto: 'Clique em <b>Maior</b>. A classificação (crítica, maior ou menor) define a gravidade e os prazos.' },
      { alvo: () => qsTut('#rncFOrigem')?.closest('.field-group, .rnc-field, .form-group') || qsTut('#rncFOrigem'), esperar: '#modalRnc.open', titulo: 'Origem e detalhamento', icone: 'fa-sitemap', acao: 'ver',
        texto: 'De onde veio a não conformidade (auditoria, reclamação, ocorrência…) e o detalhe.' },
      { alvo: '#rncFDescricao', esperar: '#modalRnc.open', titulo: 'Descrição do ocorrido', icone: 'fa-align-left', acao: 'digitar', valor: 'Descrição feita no treinamento.',
        texto: 'Conte o que aconteceu, com o máximo de detalhes.' },
      { alvo: '#rncFPlanoAcao', esperar: '#modalRnc.open', titulo: 'Plano de ação', icone: 'fa-list-check', acao: 'ver',
        texto: 'O que será feito para corrigir e evitar que se repita, com datas de início e conclusão.' },
      { alvo: '#modalRnc [onclick="rncSaveForm()"]', esperar: '#modalRnc.open', titulo: 'Salvar', icone: 'fa-floppy-disk', acao: 'ver',
        texto: 'Grava a RNC. Os campos com * são obrigatórios.' },
      { alvo: ['#modalRnc .form-drawer-header [onclick="rncCloseDrawerGuarded()"]', '#modalRnc .form-drawer-footer .btn-cancel'], esperar: '#modalRnc.open',
        titulo: 'Fechar', icone: 'fa-xmark', acao: 'clique', avancaSe: gavetaFechadaTut,
        texto: 'Clique em <b>Cancelar</b> para fechar. Como há dados digitados, o sistema pede confirmação para descartar.' },
      fimTut('Você sabe abrir uma RNC.')
    ]
  },

  // ── Backup ──────────────────────────────────────────────────
  {
    id: 'backup-central', modulo: 'backup', icone: 'fa-cloud-arrow-down', abas: ['backup'],
    titulo: 'Central de backup', desc: 'Baixar os dados e restaurar a partir de um arquivo.',
    passos: [
      passoMenuTut('backup', 'Abrir Backup', 'Clique em <b>Backup</b> no menu lateral.'),
      { alvo: '#backupContent .backup-card-hero', titulo: 'Central de Backup', icone: 'fa-database', acao: 'ver', antes: irAbaTut('backup'),
        texto: 'Guarde uma cópia dos dados ou restaure uma cópia anterior.' },
      { alvo: '#backupContent .btn-export', titulo: 'Baixar dados', icone: 'fa-download', acao: 'ver',
        texto: 'Baixa um arquivo com todos os registros. Guarde em local seguro.' },
      { alvo: '#backupContent .btn-import', titulo: 'Restaurar', icone: 'fa-upload', acao: 'ver',
        texto: 'Envia um arquivo de backup e <b>substitui</b> os dados atuais. Use com cuidado. No treinamento, nada é gravado.' },
      fimTut('Você conhece a Central de Backup.')
    ]
  },

  // ── Configurações (somente administrador) ───────────────────
  {
    id: 'config-usuarios', modulo: 'config', icone: 'fa-users-gear', abas: ['configuracoes'],
    titulo: 'Usuários e permissões', desc: 'Cadastro de usuários, grupos e o que cada um pode fazer.',
    passos: [
      passoMenuTut('configuracoes', 'Abrir Configurações', 'Clique em <b>Configurações</b> no menu lateral.'),
      { alvo: '#configContent .usr-page-header', titulo: 'Usuários', icone: 'fa-users', acao: 'ver', antes: irAbaTut('configuracoes'),
        texto: 'Lista de quem acessa a Gestão Operacional.' },
      { alvo: '#configContent .cfg-section-tabs', titulo: 'Usuários e grupos', icone: 'fa-layer-group', acao: 'ver', pular: ocultoTut('#configContent .cfg-section-tabs'),
        texto: 'Em <b>Grupos</b> você define permissões uma vez e aplica a vários usuários.' },
      { alvo: '#cfgNewBtn', titulo: 'Novo usuário', icone: 'fa-user-plus', acao: 'ver', pular: ocultoTut('#cfgNewBtn'),
        texto: 'Cadastra um usuário. No cadastro você escolhe as <b>abas permitidas</b>, os setores e as permissões (editar cards, RNC, reuniões, ocorrências). Os tutoriais de cada pessoa seguem essas permissões.' },
      fimTut('Você conhece a área de usuários e permissões.')
    ]
  }
];
