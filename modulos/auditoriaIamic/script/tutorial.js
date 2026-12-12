// ═══════════════════════════════════════════════════════════════
// tutorial.js — Central de treinamento: botão do cabeçalho, painel de
// tutoriais, modo simulação e o passo a passo guiado (tela escurecida,
// só o local do clique liberado e legenda) — GESTÃO OPERACIONAL
// ═══════════════════════════════════════════════════════════════
//
// Mesmo modelo do módulo Comercial (modulos/comercial/script/tutorial.js).
// Os tutoriais (dados) ficam em tutoriais.js e estão descritos em Tutorial.md.
// Todo treinamento roda em modo simulação: nada é gravado no Firebase.
//
// Permissão: o tutorial só aparece se TODAS as abas de `abas` estiverem liberadas
// para o usuário (userAllowedTabs, a mesma regra do menu lateral) e se
// `permitido()` (opcional) não devolver false. Ex.: criar rotina exige editar cards.
//
// Passo: { alvo, titulo, texto, icone, cor?, dica?, acao: 'clique' | 'digitar' | 'ver',
//          valor?, avancaSe?, esperar?, antes?, pular? }
//   alvo     seletor CSS, lista de seletores (vale o primeiro visível) ou função → elemento; sem alvo = cartão central
//   acao     clique: clicar no destaque avança · digitar: Enter ou Próximo avança · ver: só observar (destaque não clicável)
//   valor    digitar: sugestão (texto ou função → texto) que o botão "Preencher para mim" escreve no campo
//   avancaSe clique: função → true quando o clique deu certo (ex.: gaveta abriu); senão o passo fica
//   esperar  seletor que precisa existir antes do passo começar (ex.: '#modalAuditoria.open')
//   antes    função chamada ao entrar no passo (prepara a tela)
//   pular    função → true quando o passo não se aplica (o tutorial segue para o próximo)

const TUT_ESPERA = 6000;      // ms procurando o alvo antes de oferecer "Pular passo"
const TUT_PAD = 6;            // folga do destaque em volta do alvo

// Grupos do painel (ordem de exibição); `aba` liga o grupo à aba do menu lateral
const TUT_MODULOS = {
  geral:       { nome: 'Primeiros passos', icone: 'fa-compass',               cor: '#2563eb' },
  dashboard:   { nome: 'Dashboard',        icone: 'fa-chart-line',            cor: '#0e7490' },
  atividades:  { nome: 'Atividades',       icone: 'fa-list-check',            cor: '#16a34a' },
  auditoria:   { nome: 'Rotinas',          icone: 'fa-clipboard-check',       cor: '#3b82f6' },
  documentos:  { nome: 'Documentos',       icone: 'fa-file-alt',              cor: '#8b5cf6' },
  reunioes:    { nome: 'Reuniões',         icone: 'fa-people-group',          cor: '#6366f1' },
  ocorrencias: { nome: 'Ocorrências',      icone: 'fa-triangle-exclamation',  cor: '#f59e0b' },
  rnc:         { nome: 'RNC',              icone: 'fa-circle-exclamation',    cor: '#dc2626' },
  backup:      { nome: 'Backup',           icone: 'fa-database',              cor: '#64748b' },
  config:      { nome: 'Configurações',    icone: 'fa-gear',                  cor: '#475569' }
};

// ── Utilidades ────────────────────────────────────────────────
const escTut = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcentoTut = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contemTut = (txt, q) => !q || semAcentoTut(txt).includes(semAcentoTut(q).trim());
const usuarioTut = () => (typeof currentuser !== 'undefined' ? currentuser : null);
const adminTut = () => typeof userIsAdmin === 'function' && userIsAdmin();
const avisoTut = (msg, tipo = 'info') => { if (typeof showToast === 'function') showToast(msg, tipo); };

// ── Permissão e progresso ─────────────────────────────────────
// Aba liberada: mesma regra do menu lateral (userAllowedTabs) e botão da aba visível e ativo
function abaPermitidaTut(aba) {
  if (!usuarioTut()) return false;
  if (aba === 'configuracoes' && !adminTut()) return false;
  const lib = typeof userAllowedTabs === 'function' ? userAllowedTabs() : null;
  if (Array.isArray(lib) && !lib.includes(aba)) return false;
  const b = document.getElementById('tab' + aba.charAt(0).toUpperCase() + aba.slice(1));
  return !b || (!b.disabled && b.style.display !== 'none');
}
const tutorialPermitido = t => !!usuarioTut() && (t.abas || []).every(abaPermitidaTut) && t.permitido?.() !== false;
const tutoriaisPermitidos = () => (typeof TUTORIAIS === 'undefined' ? [] : TUTORIAIS).filter(tutorialPermitido);
const _tutFeitoChave = () => { const u = usuarioTut(); return `tutFeito:${(u && (u.id || u.user)) || ''}`; };
function tutFeitos() { try { return JSON.parse(localStorage.getItem(_tutFeitoChave()) || '{}') || {}; } catch { return {}; } }
function marcarTutFeito(id) {
  const f = tutFeitos(); f[id] = Date.now();
  try { localStorage.setItem(_tutFeitoChave(), JSON.stringify(f)); } catch {}
}
const minutosTut = t => Math.max(1, Math.round(t.passos.length * 20 / 60));

// ═══ Modo simulação ═══════════════════════════════════════════
// Ligado: set/update/runTransaction do Firebase, uploads (Storage e Apps Script)
// não chegam ao servidor; o localStorage é guardado e volta ao encerrar, e a
// página recarrega: nada do treinamento sobra em memória.
const SIM = { ativo: false, orig: null, bloqueios: 0, avisou: false };
const SIM_LS = 'gop-sim-ls', SIM_MSG = 'gop-sim-msg';
const simPreserva = k => k.startsWith('tutFeito:') || k === 'darkMode' || k === 'perfMode';

function simBloqueou(oque) {
  SIM.bloqueios++;
  console.info('[SIM] gravação ignorada:', oque);
  if (!SIM.avisou) { SIM.avisou = true; avisoTut('Modo simulação: a ação funcionou na tela, mas nada foi gravado no sistema.', 'info'); }
}

function iniciarSimulacao() {
  if (SIM.ativo) return;
  const copia = {};
  try {
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!simPreserva(k)) copia[k] = localStorage.getItem(k); }
    sessionStorage.setItem(SIM_LS, JSON.stringify(copia));
  } catch (e) {}
  const w = window;
  SIM.orig = { set: w.firebaseSet, update: w.firebaseUpdate, tx: w.firebaseRunTransaction, up: w.firebaseUploadBytesResumable, del: w.firebaseDeleteObject, fetch: w.fetch };
  w.firebaseSet = (ref) => { simBloqueou('set ' + (ref && ref.toString ? ref.toString() : '')); return Promise.resolve(); };
  w.firebaseUpdate = (ref) => { simBloqueou('update ' + (ref && ref.toString ? ref.toString() : '')); return Promise.resolve(); };
  w.firebaseRunTransaction = () => { simBloqueou('transaction'); return Promise.resolve({ committed: false, snapshot: { val: () => null, exists: () => false } }); };
  w.firebaseDeleteObject = () => { simBloqueou('storage delete'); return Promise.resolve(); };
  w.firebaseUploadBytesResumable = () => { simBloqueou('upload'); throw new Error('Envio de arquivos desativado no modo simulação'); };
  // Requisições que não são leitura (upload do Drive, Apps Script): recusadas
  w.fetch = (url, opt = {}) => {
    const m = String(opt.method || (url && url.method) || 'GET').toUpperCase();
    if (m !== 'GET' && m !== 'HEAD') { simBloqueou('fetch ' + m); return Promise.reject(new Error('Envio desativado no modo simulação')); }
    return SIM.orig.fetch.call(window, url, opt);
  };
  SIM.ativo = true;
  document.documentElement.classList.add('sim-on');
  desenharFaixaSimulacao();
  console.info('[SIM] modo simulação ligado');
}

function restaurarLocalSimulacao() {
  try {
    const copia = JSON.parse(sessionStorage.getItem(SIM_LS) || 'null');
    if (copia) {
      const atuais = [];
      for (let i = 0; i < localStorage.length; i++) atuais.push(localStorage.key(i));
      atuais.filter(k => !simPreserva(k)).forEach(k => localStorage.removeItem(k));
      Object.entries(copia).forEach(([k, v]) => localStorage.setItem(k, v));
    }
    sessionStorage.removeItem(SIM_LS);
  } catch (e) {}
}

function encerrarSimulacao(msg = 'Treinamento encerrado. Nenhum dado do sistema foi alterado.') {
  restaurarLocalSimulacao();
  SIM.ativo = false;
  try { sessionStorage.setItem(SIM_MSG, msg); } catch (e) {}
  document.documentElement.classList.add('sim-saindo');
  // Encerrar descarta tudo: formulários abertos (reunião, gaveta) não podem segurar a página com "Sair do site?"
  descartarAbertosSimulacao();
  addEventListener('beforeunload', e => e.stopImmediatePropagation(), true);
  location.reload();
}

// Fecha sem salvar o que estiver aberto, com as funções do próprio módulo
function descartarAbertosSimulacao() {
  const tenta = f => { try { f(); } catch (e) {} };
  tenta(() => { if (typeof reuCloseForm === 'function') reuCloseForm(); });
  tenta(() => { if (typeof reuCloseDetail === 'function') reuCloseDetail(true); });
  tenta(() => { if (typeof closeFormDrawer === 'function' && document.querySelector('.form-drawer.open')) closeFormDrawer(); });
}

async function confirmarFimSimulacao() {
  const ok = await confirmarTut({ titulo: 'Encerrar o treinamento?', icone: 'fa-flask', tom: 'pausa', botao: 'Encerrar',
    texto: 'Tudo o que foi feito na simulação será descartado. Os dados reais continuam como estavam.' });
  if (ok) { fecharCamadaTut(); encerrarSimulacao(); }
}

function desenharFaixaSimulacao() {
  let el = document.getElementById('sim-faixa');
  if (!SIM.ativo) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'sim-faixa'; el.className = 'sim-faixa'; document.body.appendChild(el); }
  el.innerHTML = `<span class="sim-faixa-ic"><i class="fa-solid fa-flask"></i></span>
    <span class="sim-faixa-t"><b>Modo simulação</b><span>Treinamento: nada do que você fizer é gravado no sistema</span></span>
    <button onclick="confirmarFimSimulacao()"><i class="fa-solid fa-power-off"></i><span>Encerrar treinamento</span></button>`;
}

// Recarregou no meio de uma simulação (F5): devolve o localStorage; mostra o aviso de fim
(function () {
  if (sessionStorage.getItem(SIM_LS)) restaurarLocalSimulacao();
  const msg = sessionStorage.getItem(SIM_MSG);
  if (!msg) return;
  sessionStorage.removeItem(SIM_MSG);
  let n = 0;
  const t = setInterval(() => { if (usuarioTut() || ++n > 40) { clearInterval(t); avisoTut(msg, 'success'); } }, 500);
})();
// Fechar a aba com a simulação ligada: avisa
addEventListener('beforeunload', e => { if (SIM.ativo && !document.documentElement.classList.contains('sim-saindo')) { e.preventDefault(); e.returnValue = ''; } });

// ── Janela de confirmação (true = botão, false = cancelar, null = fechou) ──
function confirmarTut({ titulo, texto, icone = 'fa-circle-question', tom = '', botao = 'Confirmar', cancelar = 'Cancelar' }) {
  return new Promise(res => {
    document.getElementById('tut-modal')?.remove();
    const m = document.createElement('div');
    m.id = 'tut-modal'; m.className = 'tut-modal';
    m.innerHTML = `<div class="tut-modal-card" role="dialog" aria-modal="true">
      <div class="tut-modal-ic ${tom === 'pausa' ? 'pausa' : ''}"><i class="fa-solid ${icone}"></i></div>
      <h3>${escTut(titulo)}</h3><div class="tut-modal-txt">${texto || ''}</div>
      <div class="tut-modal-pe"><button class="tut-b" data-r="0">${escTut(cancelar)}</button>
        <button class="tut-b pri" data-r="1"><i class="fa-solid ${tom === 'play' ? 'fa-play' : 'fa-check'}"></i>${escTut(botao)}</button></div></div>`;
    const fim = r => { m.remove(); document.removeEventListener('keydown', tecla, true); res(r); };
    const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fim(null); } };
    m.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-r]'); if (b) fim(b.dataset.r === '1'); else if (e.target === m) fim(null); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(m);
    setTimeout(() => m.querySelector('.tut-b.pri')?.focus(), 30);
  });
}

// ── Botão e painel do cabeçalho ───────────────────────────────
let _tutAberto = false, _tutBusca = '', _tutAssin = '';

function montarSlotTut() {
  let el = document.getElementById('tb-tutorial');
  if (el) return el;
  const acoes = document.querySelector('.header .header-actions');
  if (!acoes) return null;
  el = document.createElement('div');
  el.id = 'tb-tutorial';
  acoes.insertBefore(el, document.getElementById('notificationContainer') || acoes.firstChild);
  return el;
}

function atualizarTutorialBtn() {
  const el = montarSlotTut();
  if (!el) return;
  if (!usuarioTut()) { el.innerHTML = ''; _tutAberto = false; return; }
  const ts = tutoriaisPermitidos(), feitos = tutFeitos(), novos = ts.filter(t => !feitos[t.id]).length;
  if (!ts.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="tut-menu ${_tutAberto ? 'open' : ''}" id="tut-menu">
      <button class="tut-btn" data-tut="tb-tutorial" onclick="event.stopPropagation();alternarTutoriais()" title="Central de treinamento" aria-haspopup="true" aria-expanded="${_tutAberto}">
        <i class="fa-solid fa-graduation-cap"></i><span>Tutorial</span>${novos && novos === ts.length ? '<b class="tut-novo"></b>' : ''}</button>
      <div class="tut-pan" id="tut-pan" onclick="event.stopPropagation()">${_tutAberto ? painelTutoriais() : ''}</div></div>`;
  if (!Object.keys(feitos).length) setTimeout(mostrarIntroTut, 900);
}

// Aviso de boas-vindas: a cada entrada no módulo, enquanto o usuário não concluiu nenhum tutorial,
// escurece a tela e destaca o botão. Uma vez a cada carregamento do módulo.
let _tutIntroMostrado = '';   // uma vez por carregamento da página (por usuário)
// O portal guarda o módulo escondido e o mostra de novo sem recarregar: o iframe escondido fica com
// largura 0; quando volta a ter largura é uma nova entrada no módulo e o aviso pode aparecer outra vez.
let _tutLargAnt = innerWidth;
addEventListener('resize', () => {
  if (!_tutLargAnt && innerWidth) { _tutIntroMostrado = ''; setTimeout(mostrarIntroTut, 600); }
  if (!innerWidth) document.getElementById('tut-intro')?.querySelector('.tut-intro-sair')?.click();
  _tutLargAnt = innerWidth;
});
function mostrarIntroTut() {
  const btn = document.querySelector('#tb-tutorial .tut-btn');
  const chave = 'tutIntroVisto:' + _tutFeitoChave();
  const html = document.documentElement;
  if (!btn || document.getElementById('tut-intro') || Object.keys(tutFeitos()).length) return;
  if (html.classList.contains('tut-ativo') || html.classList.contains('sim-on')) return;
  if (_tutIntroMostrado === chave) return;
  _tutIntroMostrado = chave;
  const r = btn.getBoundingClientRect();
  if (!r.width) return;
  const box = document.createElement('div');
  box.id = 'tut-intro';
  box.innerHTML = `<div class="tut-intro-foco"></div>
    <div class="tut-intro-card" role="dialog" aria-label="Central de treinamento">
      <div class="tut-intro-ic"><i class="fa-solid fa-graduation-cap"></i></div>
      <h3>Conheça a Central de treinamento</h3>
      <p>Este botão abre tutoriais passo a passo que mostram, na própria tela, como usar cada parte da Gestão Operacional.
        Você só vê os tutoriais das áreas que tem permissão para acessar.</p>
      <p class="tut-intro-sim"><i class="fa-solid fa-flask"></i><span>Durante o tutorial você pode criar e preencher o que quiser:
        é um treinamento, <b>nada é salvo</b> e tudo volta ao normal quando ele termina.</span></p>
      <div class="tut-intro-acoes">
        <button type="button" class="tut-intro-sair">Agora não</button>
        <button type="button" class="tut-intro-ir"><i class="fa-solid fa-play"></i> Ver tutoriais</button>
      </div>
    </div>`;
  const foco = box.querySelector('.tut-intro-foco'), card = box.querySelector('.tut-intro-card');
  // O cabeçalho ainda se rearranja depois de montado (botões que chegam depois, resize):
  // o destaque e o cartão seguem o botão a cada quadro enquanto o aviso está aberto.
  let ult = '', raf = 0;
  const posicionar = () => {
    const b = document.querySelector('#tb-tutorial .tut-btn');
    if (!b || !document.body.contains(box)) return;
    const q = b.getBoundingClientRect(), cardW = Math.min(360, innerWidth - 24);
    const sig = [q.left, q.top, q.width, q.height, innerWidth].join();
    if (sig !== ult) {
      ult = sig;
      Object.assign(foco.style, { left: q.left - 6 + 'px', top: q.top - 6 + 'px', width: q.width + 12 + 'px', height: q.height + 12 + 'px' });
      Object.assign(card.style, { width: cardW + 'px', top: q.bottom + 18 + 'px',
        left: Math.max(12, Math.min(q.left + q.width / 2 - cardW / 2, innerWidth - cardW - 12)) + 'px' });
    }
    raf = requestAnimationFrame(posicionar);
  };
  const fechar = () => { cancelAnimationFrame(raf); box.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') fechar(); };
  box.querySelector('.tut-intro-sair').onclick = fechar;
  box.querySelector('.tut-intro-ir').onclick = () => { fechar(); if (!_tutAberto) alternarTutoriais(); };
  box.querySelector('.tut-intro-foco').onclick = box.querySelector('.tut-intro-ir').onclick;
  box.addEventListener('click', e => { if (e.target === box) fechar(); });
  document.addEventListener('keydown', esc);
  document.body.appendChild(box);
  posicionar();
  setTimeout(() => box.querySelector('.tut-intro-ir')?.focus(), 50);
}

// Redesenha só quando muda o usuário ou as permissões (o listener pode trocar o cadastro)
function verificarTutorialBtn() {
  const u = usuarioTut();
  const assin = u ? JSON.stringify([u.id || u.user, u.isAdmin, u.tabs, u.canEditCards, u.canManageReu, u.canManageOc, u.rncCanEdit, tutoriaisPermitidos().length]) : '';
  if (assin === _tutAssin && document.getElementById('tb-tutorial')) return;
  _tutAssin = assin;
  atualizarTutorialBtn();
}

function fecharPopsTut() {
  ['closeNotificationModal', 'closeNewCardsModal', 'msgCloseDrawer'].forEach(f => { try { if (typeof window[f] === 'function') window[f](); } catch (e) {} });
}

function alternarTutoriais() {
  const el = document.getElementById('tut-menu');
  if (!el) return;
  fecharPopsTut();
  _tutAberto = !_tutAberto;
  if (_tutAberto) {
    _tutBusca = '';
    const pan = document.getElementById('tut-pan');
    pan.innerHTML = painelTutoriais();
    // celular: o botão não fica no canto; encosta o painel na borda direita da tela
    pan.style.right = innerWidth <= 768 ? `${Math.round(el.getBoundingClientRect().right - (innerWidth - 12))}px` : '';
  }
  el.classList.toggle('open', _tutAberto);
  el.querySelector('.tut-btn').setAttribute('aria-expanded', _tutAberto);
  if (_tutAberto) setTimeout(() => document.getElementById('tut-q')?.focus(), 60);
}
function fecharTutoriais() { if (_tutAberto) alternarTutoriais(); _tutAberto = false; }
document.addEventListener('click', fecharTutoriais);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _tutAberto && !TUT.t) fecharTutoriais(); });

function painelTutoriais() {
  const ts = tutoriaisPermitidos(), feitos = tutFeitos(), nFeitos = ts.filter(t => feitos[t.id]).length;
  return `
    <div class="tut-h"><span class="tut-h-ic"><i class="fa-solid fa-graduation-cap"></i></span>
      <div><b>Central de treinamento</b><span>${ts.length} tutoria${ts.length === 1 ? 'l' : 'is'} para o seu acesso · ${nFeitos} concluído${nFeitos === 1 ? '' : 's'}</span></div>
      <button class="tut-x" onclick="fecharTutoriais()" title="Fechar"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="tut-prog-g" title="${nFeitos} de ${ts.length} concluídos"><span style="width:${ts.length ? nFeitos / ts.length * 100 : 0}%"></span></div>
    <div class="tut-aviso"><i class="fa-solid fa-flask"></i><span>Os treinamentos rodam em <b>modo simulação</b>: você usa o sistema de verdade, mas nada é gravado.</span></div>
    ${SIM.ativo
      ? `<div class="tut-pratica on"><span class="tut-pratica-ic"><i class="fa-solid fa-flask"></i></span>
          <span class="tut-pratica-t"><b>Simulação ligada</b><span>Pratique à vontade: nada está sendo gravado.</span></span>
          <button class="tut-pratica-b sair" onclick="fecharTutoriais();confirmarFimSimulacao()"><i class="fa-solid fa-power-off"></i>Encerrar</button></div>`
      : `<button class="tut-pratica" onclick="praticarSimulacao()"><span class="tut-pratica-ic"><i class="fa-solid fa-flask"></i></span>
          <span class="tut-pratica-t"><b>Praticar livremente</b><span>Crie, edite e teste o que quiser sem roteiro. Nada é gravado.</span></span>
          <span class="tut-pratica-b"><i class="fa-solid fa-play"></i>Começar</span></button>`}
    <div class="tut-busca"><div class="tut-search"><i class="fa-solid fa-magnifying-glass"></i>
      <input id="tut-q" placeholder="Buscar tutorial…" value="${escTut(_tutBusca)}" oninput="_tutBusca=this.value;document.getElementById('tut-l').innerHTML=listaTutoriais()"></div></div>
    <div class="tut-l" id="tut-l">${listaTutoriais()}</div>`;
}

function listaTutoriais() {
  const feitos = tutFeitos();
  const ts = tutoriaisPermitidos().filter(t => contemTut(`${t.titulo} ${t.desc} ${TUT_MODULOS[t.modulo]?.nome || ''}`, _tutBusca));
  if (!ts.length) return `<div class="tut-vazio"><i class="fa-solid fa-magnifying-glass"></i><b>Nenhum tutorial encontrado</b><span>Tente outra palavra.</span></div>`;
  let i = 0;
  return Object.entries(TUT_MODULOS).map(([k, m]) => {
    const doGrupo = ts.filter(t => t.modulo === k);
    if (!doGrupo.length) return '';
    return `<div class="tut-g"><div class="tut-g-h" style="--c:${m.cor}"><i class="fa-solid ${m.icone}"></i>${m.nome}<span>${doGrupo.length}</span></div>
      ${doGrupo.map(t => `<button class="tut-it ${feitos[t.id] ? 'feito' : ''}" style="--c:${m.cor};animation-delay:${Math.min(i++, 10) * 30}ms" onclick="iniciarTutorial('${t.id}')">
        <span class="tut-it-ic"><i class="fa-solid ${t.icone || m.icone}"></i></span>
        <span class="tut-it-c"><b>${escTut(t.titulo)}</b><span>${escTut(t.desc)}</span>
          <span class="tut-it-m"><span><i class="fa-solid fa-shoe-prints"></i>${t.passos.length} passos</span><span><i class="fa-regular fa-clock"></i>~${minutosTut(t)} min</span>
            ${feitos[t.id] ? '<span class="ok"><i class="fa-solid fa-circle-check"></i>concluído</span>' : ''}</span></span>
        <span class="tut-play" title="Iniciar treinamento"><i class="fa-solid ${feitos[t.id] ? 'fa-rotate-right' : 'fa-play'}"></i></span></button>`).join('')}</div>`;
  }).join('');
}

// Modo simulação sem tutorial: o usuário pratica por conta própria até encerrar pela faixa do topo
async function praticarSimulacao() {
  fecharTutoriais();
  if (SIM.ativo) return;
  const ok = await confirmarTut({
    titulo: 'Praticar no modo simulação?', icone: 'fa-flask', tom: 'play', botao: 'Começar a praticar', cancelar: 'Agora não',
    texto: `<span class="modal-li">
        <span><i class="fa-solid fa-flask"></i><span>Você usa o sistema de verdade, mas <b>nada é gravado</b> no banco de dados</span></span>
        <span><i class="fa-solid fa-pen-to-square"></i><span>Crie, edite e exclua o que quiser para treinar, sem passo a passo</span></span>
        <span><i class="fa-solid fa-rotate-left"></i><span>Ao encerrar, tudo o que foi feito é descartado</span></span></span>
      <small>Para sair, use <b>Encerrar treinamento</b> na faixa do topo da tela.</small>`
  });
  if (!ok) return;
  iniciarSimulacao();
  avisoTut('Modo simulação ligado. Pratique à vontade.', 'success');
}

// ── Passo a passo ─────────────────────────────────────────────
const TUT = { t: null, i: 0, el: null, desde: 0, rolou: false, raf: 0, ultimo: '', pausa: false, apertou: -1, esperando: -1 };
const valorTut = p => typeof p.valor === 'function' ? p.valor() : p.valor;

async function iniciarTutorial(id) {
  const t = (typeof TUTORIAIS === 'undefined' ? [] : TUTORIAIS).find(x => x.id === id);
  fecharTutoriais();
  if (!t || !tutorialPermitido(t)) return avisoTut('Tutorial indisponível para o seu acesso', 'warning');
  if (!SIM.ativo) {
    const ok = await confirmarTut({
      titulo: 'Entrar no modo simulação?', icone: 'fa-flask', tom: 'play', botao: 'Iniciar treinamento', cancelar: 'Agora não',
      texto: `<span class="modal-ex"><b>${escTut(t.titulo)}</b><span>${t.passos.length} passos · cerca de ${minutosTut(t)} min</span></span>
        <span class="modal-li">
          <span><i class="fa-solid fa-flask"></i><span>Você usa o sistema de verdade, mas <b>nada é gravado</b> no banco de dados</span></span>
          <span><i class="fa-solid fa-hand-pointer"></i><span>A tela escurece e só o local destacado fica liberado para clicar</span></span>
          <span><i class="fa-solid fa-rotate-left"></i><span>Ao encerrar, tudo o que foi feito no treinamento é descartado</span></span></span>
        <small>Uma faixa no topo da tela mostra que a simulação está ligada.</small>`
    });
    if (!ok) return;
    iniciarSimulacao();
  }
  if (typeof closeFormDrawer === 'function' && document.querySelector('.form-drawer.open')) { try { closeFormDrawer(); } catch (e) {} }
  fecharPopsTut();
  TUT.t = t;
  montarCamadaTut();
  irPassoTut(0);
}

function montarCamadaTut() {
  document.getElementById('tut-camada')?.remove();
  const c = document.createElement('div');
  c.id = 'tut-camada'; c.className = 'tut-camada';
  c.innerHTML = `<div class="tut-bloq" data-b="c"></div><div class="tut-bloq" data-b="b"></div><div class="tut-bloq" data-b="e"></div><div class="tut-bloq" data-b="d"></div>
    <div class="tut-tampa"></div><div class="tut-foco"></div><div class="tut-card" role="dialog" aria-live="polite"></div>`;
  c.querySelectorAll('.tut-bloq, .tut-tampa').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); chamarAtencaoTut(); }));
  document.body.appendChild(c);
  document.documentElement.classList.add('tut-ativo');
  document.addEventListener('click', cliqueTut, true);
  document.addEventListener('pointerdown', apertoTut, true);
  document.addEventListener('pointerup', soltouTut, true);
  document.addEventListener('keydown', teclaTut, true);
  cancelAnimationFrame(TUT.raf);
  TUT.raf = requestAnimationFrame(quadroTut);
}

function fecharCamadaTut() {
  cancelAnimationFrame(TUT.raf);
  document.removeEventListener('click', cliqueTut, true);
  document.removeEventListener('pointerdown', apertoTut, true);
  document.removeEventListener('pointerup', soltouTut, true);
  document.removeEventListener('keydown', teclaTut, true);
  document.getElementById('tut-camada')?.remove();
  document.documentElement.classList.remove('tut-ativo');
  TUT.t = null; TUT.el = null;
}

const passoTut = () => TUT.t?.passos[TUT.i];

function irPassoTut(i, dir = 1) {
  const ps = TUT.t.passos;
  while (i >= 0 && i < ps.length && ps[i].pular?.()) i += dir;
  if (i >= ps.length) return concluirTut();
  if (i < 0) i = 0;
  TUT.i = i; TUT.el = null; TUT.desde = Date.now(); TUT.rolou = false; TUT.ultimo = '';
  const p = ps[i];
  try { p.antes?.(); } catch (e) { console.warn('[Tutorial] antes do passo falhou:', e); }
  TUT.el = acharAlvoTut(p);
  desenharCardTut();
}

const avancarTut = () => irPassoTut(TUT.i + 1, 1);
const voltarTut = () => irPassoTut(TUT.i - 1, -1);

// Elemento visível na tela (tem tamanho, não está escondido)
function visivelTut(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth)) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.opacity !== '0';
}

function acharAlvoTut(p) {
  if (!p.alvo) return null;
  if (p.esperar && !document.querySelector(p.esperar)) return null;
  const cands = typeof p.alvo === 'function' ? [p.alvo()] : (Array.isArray(p.alvo) ? p.alvo : [p.alvo]).map(s => document.querySelector(s));
  return cands.find(visivelTut) || null;
}

// Janela do sistema aberta que não faz parte do passo (confirmações, gerenciadores): libera a tela até ela fechar
const TUT_JANELAS = '.modal, .confirm-dlg-overlay, .confirm-danger-overlay, #ocConfirmBackdrop, #rncConfirmBackdrop, #ocManagerBackdrop, #rncColEditBackdrop, #rncDmotBackdrop, .reu-overlay--top, #tut-modal';
function janelaAbertaTut() {
  return [...document.querySelectorAll(TUT_JANELAS)].find(j => getComputedStyle(j).display !== 'none' && visivelTut(j)) || null;
}

function quadroTut() {
  const c = document.getElementById('tut-camada'), p = passoTut();
  if (!c || !p) return;
  TUT.raf = requestAnimationFrame(quadroTut);
  const el = p.alvo ? acharAlvoTut(p) : null;
  const jan = janelaAbertaTut();
  const pausa = !!jan && jan.id !== 'tut-modal' && !(el && jan.contains(el));
  if (pausa !== TUT.pausa) { TUT.pausa = pausa; TUT.ultimo = ''; c.classList.toggle('pausa', pausa); }
  if (pausa) return;

  const mudou = !!el !== !!TUT.el;
  TUT.el = el;
  if (mudou) desenharCardTut();
  if (el && !TUT.rolou) {
    TUT.rolou = true;
    const r = el.getBoundingClientRect(), topo = document.querySelector('.header')?.getBoundingClientRect().bottom || 0;
    const naGaveta = el.closest('.form-drawer');
    if (r.top < (naGaveta ? 0 : topo) + 8 || r.bottom > innerHeight - 8) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  atualizarProximoTut(c, p);
  const procurando = p.alvo && !el;
  if (procurando && Date.now() - TUT.desde > TUT_ESPERA && !c.classList.contains('perdido')) desenharCardTut(true);
  const r = el ? el.getBoundingClientRect() : null;
  const h = r ? { x: r.left - TUT_PAD, y: r.top - TUT_PAD, w: r.width + TUT_PAD * 2, h: r.height + TUT_PAD * 2 }
    : { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 };
  const chave = `${Math.round(h.x)},${Math.round(h.y)},${Math.round(h.w)},${Math.round(h.h)},${innerWidth},${innerHeight}`;
  if (chave === TUT.ultimo) return;
  TUT.ultimo = chave;
  posicionarTut(c, h, !!el);
}

function posicionarTut(c, h, comAlvo) {
  const W = innerWidth, H = innerHeight, x2 = h.x + h.w, y2 = h.y + h.h;
  const css = (sel, s) => Object.assign(c.querySelector(sel).style, s);
  const px = v => `${Math.max(0, v)}px`;
  css('[data-b="c"]', { left: 0, top: 0, width: '100%', height: px(h.y) });
  css('[data-b="b"]', { left: 0, top: px(y2), width: '100%', height: px(H - y2) });
  css('[data-b="e"]', { left: 0, top: px(h.y), width: px(h.x), height: px(h.h) });
  css('[data-b="d"]', { left: px(x2), top: px(h.y), width: px(W - x2), height: px(h.h) });
  css('.tut-tampa', { left: px(h.x), top: px(h.y), width: px(h.w), height: px(h.h) });
  css('.tut-foco', { left: `${h.x}px`, top: `${h.y}px`, width: `${h.w}px`, height: `${h.h}px` });
  c.classList.toggle('sem-alvo', !comAlvo);
  posicionarCardTut(c, comAlvo ? h : null);
}

// Legenda: abaixo, acima, à direita ou à esquerda do destaque; no celular, presa embaixo (ou em cima)
function posicionarCardTut(c, h) {
  const card = c.querySelector('.tut-card'), W = innerWidth, H = innerHeight, m = 12, g = 16;
  const cw = card.offsetWidth, ch = card.offsetHeight;
  let lado = 'centro', left = (W - cw) / 2, top = (H - ch) / 2, seta = 0;
  if (h && W <= 640) {
    lado = h.y + h.h / 2 > H / 2 ? 'cel-topo' : 'cel-base';
    top = lado === 'cel-topo' ? Math.max(m, Math.min(h.y - ch - g, 70)) : H - ch - m;
    left = m;
  } else if (h) {
    const cx = h.x + h.w / 2, cabeX = l => Math.max(m, Math.min(W - cw - m, l));
    if (h.y + h.h + g + ch <= H - m) { lado = 'baixo'; top = h.y + h.h + g; left = cabeX(cx - cw / 2); }
    else if (h.y - g - ch >= m) { lado = 'cima'; top = h.y - g - ch; left = cabeX(cx - cw / 2); }
    else if (h.x + h.w + g + cw <= W - m) { lado = 'dir'; left = h.x + h.w + g; top = Math.max(m, Math.min(H - ch - m, h.y + h.h / 2 - ch / 2)); }
    else if (h.x - g - cw >= m) { lado = 'esq'; left = h.x - g - cw; top = Math.max(m, Math.min(H - ch - m, h.y + h.h / 2 - ch / 2)); }
    else { lado = 'canto'; left = W - cw - m; top = H - ch - m; }
    seta = lado === 'baixo' || lado === 'cima' ? Math.max(18, Math.min(cw - 18, cx - left))
      : Math.max(18, Math.min(ch - 18, h.y + h.h / 2 - top));
  }
  card.dataset.lado = lado;
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
  card.style.setProperty('--seta', `${Math.round(seta)}px`);
}

function desenharCardTut(perdido = false, falhou = false) {
  const c = document.getElementById('tut-camada'), p = passoTut();
  if (!c || !p) return;
  const t = TUT.t, m = TUT_MODULOS[t.modulo] || TUT_MODULOS.geral, n = t.passos.length, cor = p.cor || m.cor;
  const procurando = p.alvo && !TUT.el;
  c.classList.toggle('perdido', !!(procurando && perdido));
  c.classList.toggle('so-ver', !p.alvo || p.acao === 'ver' || !!procurando);
  const acao = !p.alvo ? '' : procurando
    ? (perdido ? `<div class="tut-acao aviso"><i class="fa-solid fa-circle-question"></i><span>Não encontrei este local na tela. Ele pode depender dos dados cadastrados ou do seu acesso — pule este passo para continuar.</span></div>`
      : `<div class="tut-acao"><i class="fa-solid fa-circle-notch fa-spin"></i><span>Preparando a tela…</span></div>`)
    : falhou ? `<div class="tut-acao aviso"><i class="fa-solid fa-triangle-exclamation"></i><span>Ainda não deu certo: veja o aviso na tela, complete o que faltar e clique de novo.</span></div>`
    : p.acao === 'clique' ? `<div class="tut-acao"><i class="fa-solid fa-hand-pointer"></i><span>Clique no local destacado para continuar (o botão Próximo fica bloqueado)</span></div>`
    : p.acao === 'digitar' ? `<div class="tut-acao"><i class="fa-solid fa-keyboard"></i><span>Digite no campo destacado${valorTut(p) != null ? `. Sugestão: <b>${escTut(valorTut(p))}</b>` : ''}. Próximo libera quando o campo estiver preenchido</span>
        ${valorTut(p) != null ? `<button onclick="preencherTut()"><i class="fa-solid fa-wand-magic-sparkles"></i>Preencher para mim</button>` : ''}</div>`
    : `<div class="tut-acao ver"><i class="fa-solid fa-eye"></i><span>Observe o destaque e clique em Próximo</span></div>`;
  const ultimo = TUT.i >= n - 1, rotProx = procurando && perdido ? 'Pular passo' : ultimo ? 'Concluir' : 'Próximo';
  c.querySelector('.tut-card').innerHTML = `
    <div class="tut-c-top">
      <span class="tut-c-ic" style="--c:${cor}"><i class="fa-solid ${p.icone || t.icone || m.icone}"></i></span>
      <div class="tut-c-tt"><span class="tut-c-mod"><i class="fa-solid fa-flask"></i>Simulação · ${escTut(t.titulo)}</span><h4>${escTut(p.titulo)}</h4></div>
      <button class="tut-c-x" onclick="sairTut()" title="Sair do treinamento"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="tut-c-txt">${p.texto || ''}</div>
    ${p.dica ? `<div class="tut-dica"><i class="fa-solid fa-lightbulb"></i><span>${p.dica}</span></div>` : ''}
    ${acao}
    <div class="tut-c-pe">
      <div class="tut-passos"><span>${TUT.i + 1} de ${n}</span><div class="tut-barra"><span style="width:${(TUT.i + 1) / n * 100}%;background:${cor}"></span></div></div>
      <button class="tut-b" ${TUT.i ? '' : 'disabled'} onclick="voltarTut()"><i class="fa-solid fa-arrow-left"></i>Voltar</button>
      <button class="tut-b pri" onclick="proximoTut()">${rotProx}<i class="fa-solid ${ultimo && !procurando ? 'fa-flag-checkered' : 'fa-arrow-right'}"></i></button></div>`;
  TUT.ultimo = '';
  const card = c.querySelector('.tut-card');
  card.classList.remove('entra'); void card.offsetWidth; card.classList.add('entra');
}

// Obrigatório: passo de clique só avança clicando no destaque; passo de digitar, só com o campo preenchido
const campoTut = () => !TUT.el ? null : TUT.el.matches('input, textarea, [contenteditable="true"]') ? TUT.el : TUT.el.querySelector('input, textarea, [contenteditable="true"]');
const valorCampoTut = f => !f ? '' : f.matches('[contenteditable="true"]') ? f.textContent : f.value;
function bloqueioTut(p = passoTut()) {
  if (!p?.alvo || !TUT.el) return '';
  if (p.acao === 'clique') return 'Clique no local destacado para continuar';
  if (p.acao === 'digitar' && !String(valorCampoTut(campoTut()) ?? '').trim()) return 'Preencha o campo destacado para continuar';
  return '';
}
function atualizarProximoTut(c, p) {
  const b = c.querySelector('.tut-c-pe .tut-b.pri'), motivo = bloqueioTut(p);
  if (!b || b.disabled === !!motivo) return;
  b.disabled = !!motivo;
  b.title = motivo;
}
function proximoTut() {
  if (bloqueioTut()) return chamarAtencaoTut();
  avancarTut();
}

function preencherTut() {
  const p = passoTut(), v = valorTut(p), inp = campoTut();
  if (!inp || v == null) return;
  inp.focus();
  if (inp.matches('[contenteditable="true"]')) inp.textContent = v; else inp.value = v;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}

// Clique de verdade no alvo: deixa a tela reagir e segue para o próximo passo
const noAlvoTut = e => { const p = passoTut(); return p && !TUT.pausa && p.acao === 'clique' && TUT.el && TUT.el.contains(e.target) && !e.target.closest?.('#tut-camada, #sim-faixa'); };
function cliqueTut(e) { if (noAlvoTut(e)) depoisDoCliqueTut(); }
function apertoTut(e) { TUT.apertou = noAlvoTut(e) ? TUT.i : -1; }
function soltouTut() { if (TUT.apertou === TUT.i && TUT.t) { TUT.apertou = -1; depoisDoCliqueTut(); } }
function depoisDoCliqueTut() {
  const i = TUT.i, p = passoTut();
  if (TUT.esperando === i) return;
  TUT.esperando = i;
  const ini = Date.now(), checar = () => {
    if (!TUT.t || TUT.i !== i) { TUT.esperando = -1; return; }
    if (!p.avancaSe || p.avancaSe()) { TUT.esperando = -1; return avancarTut(); }
    if (janelaAbertaTut()) return setTimeout(checar, 150);          // aguardando a resposta de uma confirmação
    if (Date.now() - ini < 1500) return setTimeout(checar, 120);
    TUT.esperando = -1;
    desenharCardTut(false, true);
  };
  setTimeout(checar, 90);
}

function teclaTut(e) {
  if (!TUT.t || TUT.pausa || janelaAbertaTut()) return;
  const p = passoTut();
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); sairTut(); return; }
  if (e.key === 'Enter' && p.acao === 'digitar' && TUT.el?.contains(document.activeElement) && !document.activeElement.matches('textarea')) {
    e.preventDefault(); e.stopImmediatePropagation(); bloqueioTut(p) ? chamarAtencaoTut() : avancarTut();
  }
}

function chamarAtencaoTut() {
  const c = document.getElementById('tut-camada');
  if (!c) return;
  const card = c.querySelector('.tut-card'), foco = c.querySelector('.tut-foco');
  [card, foco].forEach(x => { x.classList.remove('chama'); void x.offsetWidth; x.classList.add('chama'); });
}

// Sair no meio: encerra o treinamento (descarta a simulação) ou continua explorando
async function sairTut() {
  const c = document.getElementById('tut-camada');
  if (c) c.hidden = true;
  const r = await confirmarTut({ titulo: 'Sair do treinamento?', icone: 'fa-door-open', tom: 'pausa', botao: 'Encerrar treinamento', cancelar: 'Explorar livremente',
    texto: 'Encerrar descarta tudo o que foi feito na simulação. Em <b>Explorar livremente</b> você continua no modo simulação, sem o passo a passo.' });
  if (r === true) { fecharCamadaTut(); encerrarSimulacao(); return; }
  if (r === false) { fecharCamadaTut(); avisoTut('Modo simulação continua ligado. Use a faixa do topo para encerrar.', 'warning'); return; }
  if (c) c.hidden = false;
  TUT.ultimo = '';
}

function concluirTut() {
  const t = TUT.t, c = document.getElementById('tut-camada');
  marcarTutFeito(t.id);
  const prox = tutoriaisPermitidos().find(x => x.modulo === t.modulo && x.id !== t.id && !tutFeitos()[x.id])
    || tutoriaisPermitidos().find(x => !tutFeitos()[x.id]);
  TUT.i = t.passos.length; TUT.el = null;
  cancelAnimationFrame(TUT.raf);
  c.className = 'tut-camada sem-alvo so-ver fim';
  posicionarTut(c, { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 }, false);
  const card = c.querySelector('.tut-card');
  card.innerHTML = `
    <div class="tut-fim-ic"><i class="fa-solid fa-trophy"></i></div>
    <h4>Treinamento concluído!</h4>
    <div class="tut-c-txt">Você terminou <b>${escTut(t.titulo)}</b>. Lembre-se: tudo foi feito em simulação e será descartado ao encerrar.</div>
    ${prox ? `<button class="tut-prox" onclick="seguirTut('${prox.id}')"><i class="fa-solid fa-forward"></i><span><small>Próximo sugerido</small>${escTut(prox.titulo)}</span></button>` : ''}
    <div class="tut-c-pe fim">
      <button class="tut-b" onclick="fecharCamadaTut();avisoTut('Modo simulação continua ligado. Use a faixa do topo para encerrar.','warning')"><i class="fa-solid fa-compass"></i>Explorar livremente</button>
      <button class="tut-b pri" onclick="fecharCamadaTut();encerrarSimulacao()"><i class="fa-solid fa-power-off"></i>Encerrar treinamento</button></div>`;
  card.classList.remove('entra'); void card.offsetWidth; card.classList.add('entra');
  posicionarCardTut(c, null);
  atualizarTutorialBtn();
}

function seguirTut(id) {
  fecharCamadaTut();
  if (typeof closeFormDrawer === 'function' && document.querySelector('.form-drawer.open')) { try { closeFormDrawer(); } catch (e) {} }
  iniciarTutorial(id);
}

addEventListener('resize', () => { TUT.ultimo = ''; });

// ── Ajudas para escrever os passos (usadas em tutoriais.js) ──
const qsTut = s => document.querySelector(s);
const celularTut = () => innerWidth <= 768;
// O menu lateral deste módulo é recolhido (abre pelo botão ☰) em qualquer largura: abre quando não está visível
const abrirMenuTut = () => { const sb = qsTut('.sidebar'); if (sb && sb.getBoundingClientRect().right <= 0) document.body.classList.add('sidebar-open'); };
const fecharMenuTut = () => document.body.classList.remove('sidebar-open');
const abaBtnTut = aba => '#tab' + aba.charAt(0).toUpperCase() + aba.slice(1);
const abaAtualTut = () => (typeof currentTab !== 'undefined' ? currentTab : '');
// Item do menu lateral (no celular abre o menu antes); avança quando a aba abriu
const passoMenuTut = (aba, titulo, texto, extra = {}) => ({
  alvo: abaBtnTut(aba), titulo, texto, icone: extra.icone || 'fa-hand-pointer', acao: 'clique',
  avancaSe: () => abaAtualTut() === aba, antes: abrirMenuTut, ...extra
});
// Garante a aba antes do passo (fecha gaveta, menu e painéis)
const irAbaTut = (aba, prep) => () => {
  fecharMenuTut(); fecharPopsTut();
  if (typeof closeFormDrawer === 'function' && document.querySelector('.form-drawer.open')) { try { closeFormDrawer(); } catch (e) {} }
  if (abaAtualTut() !== aba && typeof switchTab === 'function') switchTab(aba);
  prep?.();
};

// ── Integração: botão aparece ao logar e acompanha mudanças de permissão ──
(function () {
  const envolver = nome => {
    const f = window[nome];
    if (typeof f !== 'function' || f._tut) return;
    const novo = function () { const r = f.apply(this, arguments); try { verificarTutorialBtn(); } catch (e) {} return r; };
    novo._tut = true;
    window[nome] = novo;
  };
  const ligar = () => {
    envolver('updateCurrentuserUI');
    envolver('applyuserPermissionsToTabs');
    verificarTutorialBtn();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
  setInterval(verificarTutorialBtn, 3000);   // rede de segurança (listener de usuários atualiza o cadastro)
})();
