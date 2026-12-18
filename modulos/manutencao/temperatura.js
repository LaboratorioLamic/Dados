// ════════════════════════════════════════════════════════════════
// temperatura.js — Controle de Temperatura (aba do módulo Manutenção)
//
// Dados: nó RAIZ "temperatura" do applamic (banco do Dados LAMIC), fora de manutencao/,
// para ter regras próprias no banco (firebase/database.rules.json) sem mexer no resto do Manutenção.
//   temperatura/equipamentos/{id}: { id, unidadeId, ativoId|null, ambienteId|null, codigo, tipo, legenda, min, max, ativo, criadoEm }
//     obrigatorio: false = sob rotina (ex.: caixas de transporte): sem pendência, sem sino, sem cobrança
//     vínculo: ativoId (geladeira, freezer, estufa…) OU ambienteId (sala do org: temperatura ambiente) OU nenhum
//   temperatura/leituras/{unidadeId}/{AAAA-MM}/{equipId}_{DD}_{turno}:
//       { equipId, data, turno, min, max, atual, justificativa (= observação), abono|null, ocorrenciaId,
//         abono: 'manutencao'|'inoperante'|'desligado'|'outro' → sem leitura justificada (atual null), não gera pendência
//         login, nome, gravadoEm, editadoEm, editadoPor }
//   temperatura/acesso/{login}: { unidades: { unidadeId: true }, em }
//       Índice gerado a partir dos SETORES VISÍVEIS do grupo (Configurações › Usuários e grupos):
//       unidade com algum setor visível → vê a Temperatura dela. Grupo sem setor marcado → só a unidade do RH.
//       Gravado por quem tem temperatura.configurar (ao salvar grupos/usuários e no botão Recalcular).
// unidadeId = id em rh_unidades (RH). Feriados: nó raiz "feriados". Regras de pendência: js/temperatura-calc.js.
//
// Permissões: grupos do PORTAL (Administração › Grupos): temperatura.ver, .lancar,
// .configurar. O banco confere as mesmas permissões nas regras.
// Unidade do usuário = usuarios/{login}/unidadeId (gravado pelo RH).
// ════════════════════════════════════════════════════════════════

const TEMP_RAIZ = 'temperatura';
const TEMP_CORTE = { manha: 12, tarde: 17 };       // hora a partir da qual o turno de hoje fica atrasado
const TEMP_TURNOS = { manha: 'Manhã', tarde: 'Tarde' };
// dia sem leitura justificado (abono): conta como preenchido, observação obrigatória
const TEMP_ABONOS = { limpeza: 'Limpeza', manutencao: 'Em manutenção', inoperante: 'Fora de funcionamento', desligado: 'Desligado / sem uso', outro: 'Outro motivo' };
const _tOk = (l) => l != null && (l.atual != null || !!l.abono);
const TEMP_ICON_TURNO = { manha: 'fa-cloud-sun', tarde: 'fa-sun' };
const TEMP_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const tempState = {
  equipamentos: {}, acesso: null, acessos: {}, feriados: {}, leituras: {},
  unidadeId: null, ano: 0, mes: 0, equipSel: null, eqAba: 'ativos', eqBusca: '',
  offLeituras: null, prontos: false, perms: null, rh: {},
};
let _tChart = null;
let _tChartVez = 0;   // só a chamada mais recente desenha (render e seleção podem chegar juntas)
let _tempModal = null;   // { uid, data, turno, equipId, edicao, rasc: {chave: nós}, chave, mes, carregado, salvando }

// ── banco: caminhos completos a partir da raiz do applamic ──────
function dbListenT(path, cb) {
  const r = rootDb.ref(path);
  r.on('value', s => cb(s.val()), e => console.warn('[temperatura]', path, e && e.code));
  return () => r.off('value');
}
async function dbGetT(path) { try { return (await rootDb.ref(path).once('value')).val(); } catch (e) { console.warn('[temperatura]', path, e && e.code); return null; } }
// Leitura que decide gravação/exclusão/exportação: erro ou demora lança exceção (nunca vira "vazio")
async function dbLerT(path, ms = 30000) {
  let t;
  try {
    return (await Promise.race([rootDb.ref(path).once('value'),
      new Promise((_, erro) => { t = setTimeout(() => erro(new Error('tempo esgotado')), ms); })])).val();
  } catch (e) { console.warn('[temperatura]', path, e && (e.code || e.message)); throw e; } finally { clearTimeout(t); }
}
const _T_ERRO_LER = 'Não foi possível ler os dados do banco. Nada foi alterado; verifique a conexão e tente de novo.';
let _tGravando = 0;   // gravações ainda não confirmadas pelo servidor
async function dbUpdateT(up) {
  _tGravando++;
  const t = setTimeout(() => _tToast('Sem confirmação do servidor: ainda NÃO salvo. Mantenha esta aba aberta até a conexão voltar.', 'error'), 8000);
  try { await rootDb.ref().update(up); return true; } catch (e) { console.error('[temperatura] gravar:', e); return false; }
  finally { clearTimeout(t); _tGravando--; }
}
window.addEventListener('beforeunload', e => { if (_tGravando || _tTemRascunho()) { e.preventDefault(); e.returnValue = ''; } });

// ── permissões (grupos do portal) ───────────────────────────────
const _T_PERM = { visualizar: 'ver', lancarLeituras: 'lancar', exportarLeituras: 'exportar', importarLeituras: 'importar', configurarTemperatura: 'configurar' };
function _tPerfil() { return typeof _authPerfilDados !== 'undefined' ? _authPerfilDados : null; }
function _tLogin() { return _tPerfil()?.login || ''; }
function _tAdmin() { return _tPerfil()?.grupo === 'admin'; }
// Permissão: admin do portal, grupo do portal (temperatura_*), grupo do Manutenção (temperatura.*) ou índice acesso.perms.
// O banco aceita o grupo do portal ou o índice (gravado por quem configura a partir dos grupos do Manutenção).
const _T_PERM_MANUT = { visualizar: 'verTemperatura', lancarLeituras: 'lancarLeituras', exportarLeituras: 'exportarLeituras', importarLeituras: 'importarLeituras', configurarTemperatura: 'configurarTemperatura' };
function _tCan(k) {
  if (_tAdmin()) return true;
  const curto = _T_PERM[k] || k;
  if (tempState.perms?.['temperatura_' + curto] === true) return true;
  if (tempState.acesso?.perms?.[curto] === true) return true;
  return typeof authHasPermission === 'function' && authHasPermission('temperatura.' + (_T_PERM_MANUT[k] || k));
}
function tempPodeVer() { return _tCan('visualizar'); }
function tempPodeConfigurar() { return _tCan('configurarTemperatura'); }

// ── utilidades ──────────────────────────────────────────────────
const _tEsc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _tP2 = (n) => String(n).padStart(2, '0');
const _tYm = (a, m) => `${a}-${_tP2(m + 1)}`;
const _tIso = (a, m, d) => `${a}-${_tP2(m + 1)}-${_tP2(d)}`;
const _tBR = (iso) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
const _tNum = (v) => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
// limite crítico: média da faixa ± k desvios (desvio = meia faixa). Padrão: atual k=2; mín/máx k=3 (cada equipamento pode customizar)
const T_K_ATUAL = 'atual', T_K_EXTREMO = 'extremo', T_DP_PADRAO = { atual: 2, extremo: 3 };
function _tDp(e, qual) { const v = qual === T_K_ATUAL ? e?.dpAtual : e?.dpExtremo; return v > 0 ? v : T_DP_PADRAO[qual]; }
function _tLimCritK(min, max, k) { if (min == null || max == null || !(k > 0)) return null; const md = (min + max) / 2, dp = (max - min) / 2; return [md - k * dp, md + k * dp]; }
function _tLimCrit(e, qual) { return _tLimCritK(e?.min, e?.max, _tDp(e, qual)); }
function _tCrit(e, v, k) { const l = _tLimCrit(e, k); return v != null && !!l && (v < l[0] || v > l[1]); }
function _tLeituraCrit(e, at, mn, mx) { return _tCrit(e, at, T_K_ATUAL) || _tCrit(e, mn, T_K_EXTREMO) || _tCrit(e, mx, T_K_EXTREMO); }
const _tFmt = (v) => v == null ? '—' : Number(v).toFixed(1).replace('.', ',');
function _tAgora() { return new Date(Date.now() + (window._dbClockSkewMs || 0)); }
function _tToast(m, t) { if (typeof showToast === 'function') showToast(m, t); }
function _tChave(equipId, iso, turno) { return `${equipId}_${iso.slice(8, 10)}_${turno}`; }

function _tLoadScript(src, teste) {
  if (teste()) return Promise.resolve();
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('Falha ao carregar ' + src)); document.head.appendChild(s); });
}
const _tChartJs = () => _tLoadScript('https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js', () => typeof Chart !== 'undefined');
const _tXlsx = () => _tLoadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', () => typeof XLSX !== 'undefined');

// ── unidades visíveis ───────────────────────────────────────────
function _tTodasUnidades() {
  return Object.entries(tempState.rh || {}).filter(([, u]) => u && u.nome && u.ativa !== false)
    .map(([id, u]) => ({ id, nome: u.nome, sigla: u.sigla || '' }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}
const _tNormNome = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
// unidadeId vem do RH (usuarios/{login}/unidadeId); o banco usa esse id nas regras
function _tMinhaUnidadeId() { return _tPerfil()?.unidadeId || null; }
function _tUnidadesVisiveis() {
  return TempCalc.unidadesVisiveis({ todas: _tTodasUnidades(), admin: _tAdmin(), minha: _tMinhaUnidadeId(),
    acesso: tempState.acesso });
}
// unidade do org (Manutenção) ligada à unidade do RH — usada só para filtrar ativos
function _tOrgDaUnidadeRh(rhId) { return Object.values((typeof orgState !== 'undefined' && orgState.unidades) || {}).find(u => u && String(u.rhId) === String(rhId))?.id || null; }
const _tNomeUnidade = (id) => { const u = _tTodasUnidades().find(x => x.id === id); return u ? (u.nome || u.sigla) : '—'; };

// ── feriados ────────────────────────────────────────────────────
function _tFeriado(iso) { return TempCalc.feriado(tempState.feriados, iso); }
function _tDiaUtil(a, m, d) { return TempCalc.diaUtil(tempState.feriados, a, m, d); }

// ── equipamentos / leituras ─────────────────────────────────────
// Mnemônicos liberados ao usuário (índice acesso/{login}.equips); sem lista = todos das unidades visíveis
// Vale a interseção do índice com o cadastro do usuário/grupo (índice atrasado não libera nada); até o índice chegar, nada aparece.
function _tEquipLiberado(e) {
  if (_tAdmin()) return true;
  if (!tempState.acessoPronto) return false;
  const l = tempState.acesso?.equips;
  if (l && !l[e.id]) return false;
  const login = _tLogin();
  const u = typeof authState !== 'undefined' ? (authState.users || []).find(x => x && x.dadosLogin === login) : null;
  const lista = u ? _tListaMnemonicos(u) : null;
  return !lista || lista.includes(e.id);
}
// mnemônicos do usuário: grupo (lista vazia = todos) ∩ usuário (lista vazia = todos os do grupo); null = sem restrição
function _tListaMnemonicos(u) {
  const ids = (x) => x && typeof x === 'object' ? Object.values(x) : [];
  const gl = ids((authState.groups || []).find(x => x.id === u.grupoId)?.tempEquipIds), ul = ids(u.tempEquipIds);
  if (gl.length && ul.length) return ul.filter(id => gl.includes(id));
  return ul.length ? ul : gl.length ? gl : null;
}
function _tEquipsDaUnidade(uid) {
  return Object.values(tempState.equipamentos || {}).filter(e => e && e.unidadeId === uid && e.ativo !== false && _tEquipLiberado(e))
    .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true }));
}
function _tLeitura(equipId, iso, turno) { const l = tempState.leituras[_tChave(equipId, iso, turno)]; return l && l.data === iso ? l : null; }   // a chave só tem o dia: confere o mês
function _tAtrasado(iso, turno) { return TempCalc.atrasado(iso, turno, _tAgora()); }
function _tAtivo(id) { return (typeof state !== 'undefined' ? state.ativos : []).find(a => a && a.id === id) || null; }
function _tAmbiente(id) { return id && typeof orgState !== 'undefined' ? orgState.ambientes?.[id] || null : null; }
// rótulo do vínculo: ativo, ambiente (sala) ou nenhum
function _tVinculo(e) {
  const at = e.ativoId ? _tAtivo(e.ativoId) : null;
  if (at) return { tipo: 'ativo', curto: at.codigo || at.nome, longo: (at.codigo ? at.codigo + ' · ' : '') + at.nome, ic: 'fa-box' };
  const am = _tAmbiente(e.ambienteId);
  if (am) return { tipo: 'ambiente', curto: am.nome, longo: 'Sala: ' + am.nome, ic: 'fa-door-open' };
  return null;
}
function _tTagVinculo(e) { const v = _tVinculo(e); return v ? `<span class="temp-tag"><i class="fas ${v.ic}"></i> ${_tEsc(v.curto)}</span>` : '<span class="temp-tag amb">sem vínculo</span>'; }

// Dias do mês (até hoje) sem leitura "atual" em algum turno — regra em js/temperatura-calc.js
function _tPendencias(uid = tempState.unidadeId, a = tempState.ano, m = tempState.mes) {
  return TempCalc.pendencias({ equips: _tEquipsDaUnidade(uid), leituras: tempState.leituras, feriados: tempState.feriados, ano: a, mes: m, agora: _tAgora() });
}

// ── inicialização ───────────────────────────────────────────────
function tempIniciar() {
  if (tempState.prontos || !_tLogin()) return;   // sem login ainda: o índice de acesso não poderia ser ouvido
  tempState.prontos = true;
  const ag = _tAgora();
  tempState.ano = ag.getFullYear(); tempState.mes = ag.getMonth();
  rootDb.ref('rh_unidades').on('value', s => { tempState.rh = s.val() || {}; _tAtualizar(); }, e => console.warn('[temperatura] rh_unidades:', e && e.code));
  dbListenT(`${TEMP_RAIZ}/equipamentos`, v => { tempState.equipamentos = v || {}; _tAtualizar(); });
  const login = _tLogin();
  if (login) dbListenT(`${TEMP_RAIZ}/acesso/${login}`, v => { tempState.acesso = v || null; tempState.acessoPronto = true; _tAtualizar(); });
  if (tempPodeConfigurar()) {
    dbListenT(`${TEMP_RAIZ}/acesso`, v => { tempState.acessos = v || {}; if (document.getElementById('cpanel-temperatura')?.classList.contains('active')) tempRenderConfig(); });
    setTimeout(() => tempGravarAcessos(true), 4000);   // mantém o índice em dia com grupos/setores
  }
  if (typeof rootDb !== 'undefined') rootDb.ref('feriados').on('value', s => { tempState.feriados = s.val() || {}; _tAtualizar(); }, e => console.warn('[temperatura] feriados:', e && e.code));
  // turno pode virar "atrasado" com a tela aberta
  setInterval(() => { if (_tAbaAtiva()) tempRender(); else _tAtualizarBadge(); }, 60000);
}
function _tAbaAtiva() { return document.getElementById('tab-temperatura')?.classList.contains('active'); }
function _tAtualizar() {
  if (document.getElementById('cpanel-temperatura')?.classList.contains('active')) tempRenderConfig();
  if (_tAbaAtiva()) tempRender(); else _tAtualizarBadge();
}

function _tOuvirLeituras() {
  const uid = tempState.unidadeId, ym = _tYm(tempState.ano, tempState.mes);
  const chave = uid ? `${uid}/${ym}` : '';
  if (tempState._ouvindo === chave) return;
  if (tempState.offLeituras) { tempState.offLeituras(); tempState.offLeituras = null; }
  if (tempState.offLeiturasAnt) { tempState.offLeiturasAnt(); tempState.offLeiturasAnt = null; }
  tempState._ouvindo = chave; tempState.leituras = {}; tempState.leiturasAnt = {};
  if (!uid) return;
  const redesenhar = () => { if (_tAbaAtiva()) tempRender(); else _tAtualizarBadge(); };
  tempState.offLeituras = dbListenT(`${TEMP_RAIZ}/leituras/${chave}`, v => { tempState.leituras = v || {}; redesenhar(); });
  // mês anterior: só para o sino (pendências que sobraram do mês passado)
  const [aa, ma] = _tMesAnt();
  tempState.offLeiturasAnt = dbListenT(`${TEMP_RAIZ}/leituras/${uid}/${_tYm(aa, ma)}`, v => { tempState.leiturasAnt = v || {}; redesenhar(); });
}
function _tMesAnt() { return tempState.mes === 0 ? [tempState.ano - 1, 11] : [tempState.ano, tempState.mes - 1]; }
// Sino/badge: pendências do mês selecionado + do mês anterior (mais recentes primeiro)
function _tPendenciasSino(uid = tempState.unidadeId) {
  const [aa, ma] = _tMesAnt();
  const ant = TempCalc.pendencias({ equips: _tEquipsDaUnidade(uid), leituras: tempState.leiturasAnt || {}, feriados: tempState.feriados, ano: aa, mes: ma, agora: _tAgora() });
  return [..._tPendencias(uid), ...ant];
}

function _tAtualizarBadge() {
  const el = document.getElementById('temp-nav-badge'); if (!el || !tempState.unidadeId) return;
  const n = _tPendenciasSino().filter(x => x.atrasado).length;
  el.textContent = n; el.style.display = n ? '' : 'none';
}

// ── render da aba ───────────────────────────────────────────────
function tempRender() {
  tempIniciar();
  const tab = document.getElementById('tab-temperatura'); if (!tab) return;
  const vis = _tUnidadesComEquip();
  if (!vis.find(u => u.id === tempState.unidadeId)) tempState.unidadeId = (vis.find(u => u.id === _tMinhaUnidadeId()) || vis[0])?.id || null;
  _tOuvirLeituras();
  if (!vis.length) {
    tab.innerHTML = `<div class="temp-vazio"><i class="fas fa-building-circle-exclamation"></i><b>Nenhuma unidade disponível</b>
      <p>Sua unidade é a do seu cadastro no RH. Peça ao RH para vincular (ou salvar de novo) seu cadastro de funcionário, ou ao administrador para liberar o acesso.</p></div>`;
    return;
  }
  const eqs = _tEquipsDaUnidade(tempState.unidadeId);
  if (!tempState.eqAba) tempState.eqAba = 'ativos';
  if (!eqs.some(e => _tEhCaixa(e) === (tempState.eqAba === 'caixas')) && eqs.length) tempState.eqAba = tempState.eqAba === 'caixas' ? 'ativos' : 'caixas';
  const daAba = eqs.filter(e => _tEhCaixa(e) === (tempState.eqAba === 'caixas'));
  if (!daAba.find(e => e.id === tempState.equipSel)) tempState.equipSel = daAba[0]?.id || null;
  const pendUn = _tPendencias();                                   // unidade inteira (KPI)
  const atrUn = pendUn.filter(p => p.atrasado);
  const pend = _tPendenciasSino().filter(p => p.equip.id === tempState.equipSel);  // sino: só o mnemônico selecionado, mês atual + anterior
  const atr = pend.filter(p => p.atrasado);
  const eqSel = tempState.equipamentos[tempState.equipSel];
  const ag = _tAgora(), hoje = _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate());
  // leituras carregadas são só do mês selecionado: em outro mês o status é o do mês, não o de hoje
  const mesAtual = tempState.ano === ag.getFullYear() && tempState.mes === ag.getMonth();
  const mesFuturo = _tYm(tempState.ano, tempState.mes) > hoje.slice(0, 7);
  const statusHoje = (e) => {
    if (!mesAtual) {
      if (e.obrigatorio === false) { const n = Object.values(tempState.leituras || {}).filter(l => l?.equipId === e.id && l.atual != null).length; return { cls: 'rot', txt: `<i class="fas fa-truck"></i> sob rotina${n ? ' · ' + n + ' no mês' : ''}` }; }
      if (mesFuturo) return { cls: 'meio', txt: '<i class="fas fa-clock"></i> mês futuro' };
      const n = pendUn.filter(p => p.equip.id === e.id).length;
      return n ? { cls: 'pend', txt: `<i class="fas fa-circle-exclamation"></i> ${n} dia${n > 1 ? 's' : ''} pendente${n > 1 ? 's' : ''}` } : { cls: 'ok', txt: '<i class="fas fa-check"></i> completo' };
    }
    if (e.obrigatorio === false) { const n = ['manha', 'tarde'].filter(t => _tLeitura(e.id, hoje, t)?.atual != null).length; return { cls: 'rot', txt: `<i class="fas fa-truck"></i> sob rotina${n ? ' · ' + n + ' hoje' : ''}` }; }
    // retroativo pendente (dias anteriores a hoje) tem prioridade sobre o status de hoje
    const nRetro = pendUn.filter(p => p.equip.id === e.id && p.iso < hoje).length;
    if (nRetro) return { cls: 'pend', txt: `<i class="fas fa-circle-exclamation"></i> ${nRetro} retroativo${nRetro > 1 ? 's' : ''} pendente${nRetro > 1 ? 's' : ''}` };
    if (!_tDiaUtil(ag.getFullYear(), ag.getMonth(), ag.getDate())) return { cls: 'ok', txt: '<i class="fas fa-mug-hot"></i> sem leitura hoje' };
    const f = ['manha', 'tarde'].filter(t => !_tOk(_tLeitura(e.id, hoje, t)));
    if (!f.length) return { cls: 'ok', txt: '<i class="fas fa-check"></i> completo' };
    const late = f.some(t => _tAtrasado(hoje, t));
    return { cls: late ? 'pend' : 'meio', txt: `${late ? '<i class="fas fa-circle-exclamation"></i>' : '<i class="fas fa-clock"></i>'} falta ${f.map(t => TEMP_TURNOS[t].toLowerCase()).join(' e ')}` };
  };
  tempState._statusHoje = statusHoje;
  const leiturasMes = Object.values(tempState.leituras || {});
  const kEqs = eqSel ? [eqSel] : eqs;   // KPIs: só o mnemônico selecionado
  const fora = leiturasMes.filter(l => { if (eqSel && l.equipId !== eqSel.id) return false; const e = tempState.equipamentos[l.equipId]; return e && l.atual != null && (l.atual < e.min || l.atual > e.max); }).length;
  const eqsObrig = kEqs.filter(e => e.obrigatorio !== false);
  const hojeCompletos = eqsObrig.filter(e => statusHoje(e).cls === 'ok').length;

  tab.innerHTML = `
  <div class="temp-head">
    <div class="temp-chip"><button class="temp-btn" onclick="tempTogglePop('temp-pop-un',event)"><i class="fas fa-building"></i>Unidade: <b>${_tEsc(_tNomeUnidade(tempState.unidadeId))}</b>${vis.length > 1 ? '<i class="fas fa-chevron-down"></i>' : ''}</button>
      ${vis.length > 1 ? `<div class="temp-pop" id="temp-pop-un"><input placeholder="Buscar unidade..." oninput="tempFiltrarUnidades(this.value)"><div id="temp-lista-un">${_tListaUnidades(vis, '')}</div></div>` : ''}</div>
    <div class="temp-chip"><button class="temp-btn" onclick="tempTogglePop('temp-pop-mes',event)"><i class="fas fa-calendar"></i><b>${TEMP_MESES[tempState.mes]} / ${tempState.ano}</b><i class="fas fa-chevron-down"></i></button>
      <div class="temp-pop" id="temp-pop-mes" style="width:250px"><div class="temp-ano-nav"><button onclick="tempMudarAno(-1,event)"><i class="fas fa-chevron-left"></i></button><b>${tempState.ano}</b><button onclick="tempMudarAno(1,event)"><i class="fas fa-chevron-right"></i></button></div>
        <div class="temp-mgrid">${TEMP_MESES.map((n, i) => `<div class="temp-it ${i === tempState.mes ? 'sel' : ''}" onclick="tempMudarMes(${i})">${n}</div>`).join('')}</div></div></div>
    <div class="temp-sp"></div>
    <div class="temp-chip temp-bell"><button class="temp-btn" onclick="tempTogglePop('temp-pop-notif',event)" title="Dias não preenchidos"><i class="fas fa-bell"></i></button>
      ${pend.length ? `<span class="temp-bdg ${atr.length ? '' : 'amb'}">${pend.length}</span>` : ''}
      <div class="temp-pop temp-pop-dir" id="temp-pop-notif"><div class="temp-ph"><span>Dias não preenchidos${eqSel ? ' — ' + _tEsc(eqSel.codigo) : ''}</span><small>${TEMP_MESES[_tMesAnt()[1]]} e ${TEMP_MESES[tempState.mes]}/${tempState.ano} · sem dom./feriados</small></div>
        <div class="temp-notif-lista">${pend.map(p => `<div class="temp-ni" onclick="tempAbrirRegistro('${p.iso}','${p.faltam[0]}','${p.equip.id}')">
          <i class="fas ${p.atrasado ? 'fa-circle-exclamation temp-ic-red' : 'fa-clock temp-ic-amb'}"></i>
          <div><div class="temp-ni-t">${_tBR(p.iso).slice(0, 5)} — ${_tEsc(p.equip.codigo)}</div><div class="temp-ni-s">${p.atrasado ? 'Atrasado' : 'Hoje, no prazo'} · falta ${p.faltam.map(t => TEMP_TURNOS[t].toLowerCase()).join(' e ')}</div></div>
          <i class="fas fa-chevron-right temp-ni-seta"></i></div>`).join('') || '<div class="temp-ni temp-ni-s"><i class="fas fa-circle-check temp-ic-grn"></i> Tudo preenchido</div>'}</div></div></div>
    ${_tCan('exportarLeituras') || _tCan('importarLeituras') ? `<div class="temp-chip"><button class="temp-btn" onclick="tempTogglePop('temp-pop-bkp',event)"><i class="fas fa-database"></i>Backup<i class="fas fa-chevron-down"></i></button>
      <div class="temp-pop temp-pop-dir" id="temp-pop-bkp" style="width:270px">
        ${_tCan('exportarLeituras') ? `<div class="temp-it" onclick="tempEscolherMnemonicos('exportar')"><span><i class="fas fa-file-excel"></i> Exportar mnemônicos (.xlsx)</span></div>` : ''}
        ${_tCan('importarLeituras') ? `<div class="temp-it" onclick="tempEscolherMnemonicos('importar')"><span><i class="fas fa-file-import"></i> Importar mnemônicos (.xlsx)</span></div>` : ''}
        ${_tCan('exportarLeituras') ? `<div class="temp-it" onclick="tempEscolherPeriodo('unidade')"><span><i class="fas fa-file-export"></i> Exportar unidade (.xlsx)</span></div>` : ''}
        ${_tCan('exportarLeituras') && vis.length > 1 ? `<div class="temp-it" onclick="tempEscolherPeriodo('todas')"><span><i class="fas fa-file-zipper"></i> Exportar unidades visíveis</span></div>` : ''}
      </div></div>` : ''}
    ${_tCan('lancarLeituras') && eqSel ? `<button class="temp-btn pri" onclick="tempAbrirRegistro(null, null, tempState.equipSel)" title="Registrar leituras de ${_tEsc(eqSel.codigo)}"><i class="fas fa-plus"></i>Registrar ${_tEsc(eqSel.codigo)}</button>` : ''}
  </div>
  <div class="temp-kpis">
    <div class="temp-kpi"><div class="v">${eqSel ? _tEsc(eqSel.codigo) : eqs.length}</div><div class="l">${eqSel ? 'Equipamento selecionado' : 'Equipamentos monitorados'}</div></div>
    <div class="temp-kpi grn"><div class="v">${hojeCompletos}/${eqsObrig.length}</div><div class="l">${mesAtual ? 'Completos hoje' : 'Completos no mês'}${kEqs.length > eqsObrig.length ? ` · sob rotina` : ''}</div></div>
    <div class="temp-kpi red"><div class="v">${atr.length}</div><div class="l">Pendências atrasadas no mês</div></div>
    <div class="temp-kpi amb"><div class="v">${fora}</div><div class="l">Leituras fora da faixa no mês</div></div>
  </div>
  ${eqs.length ? `<div class="temp-grid">
    <div class="temp-card temp-eq-card">
      <div class="temp-eq-topo">
        <div class="temp-subabas">${['ativos', 'caixas'].map(k => `<button type="button" class="${tempState.eqAba === k ? 'on' : ''}" onclick="tempEqAba('${k}')"><i class="fas ${k === 'caixas' ? 'fa-truck' : 'fa-snowflake'}"></i> ${k === 'caixas' ? 'Caixas' : 'Ativos'} <em>${eqs.filter(e => _tEhCaixa(e) === (k === 'caixas')).length}</em></button>`).join('')}</div>
        <label class="temp-busca"><i class="fas fa-magnifying-glass"></i><input type="search" id="temp-eq-busca" placeholder="Buscar equipamento ou mnemônico…" value="${_tEsc(tempState.eqBusca)}" oninput="tempEqBuscar(this.value)" autocomplete="off"><button type="button" class="temp-busca-x" title="Limpar busca" onclick="tempEqLimpar()" ${tempState.eqBusca ? '' : 'hidden'}><i class="fas fa-xmark"></i></button></label>
        <small class="temp-fx">${mesAtual ? 'status de hoje' : 'status do mês'}</small>
      </div>
      <div class="temp-eq-lista" id="temp-eq-lista">${_tListaEquipHtml()}</div>
    </div>
    <div class="temp-card" id="temp-detalhe">${_tDetalheHtml()}</div>
  </div>` : `<div class="temp-vazio"><i class="fas fa-temperature-empty"></i><b>Nenhum equipamento nesta unidade</b><p>Cadastre em Configurações › Temperatura.</p></div>`}`;
  _tDesenharGrafico();
  _tAtualizarBadge();
}

// Unidades visíveis que têm equipamento (ativo e liberado ao usuário). Sem nenhum em lugar algum: todas (mostra o aviso de vazio).
function _tUnidadesComEquip() {
  const vis = _tUnidadesVisiveis();
  const com = vis.filter(u => _tEquipsDaUnidade(u.id).length);
  return com.length ? com : vis;
}
function _tListaUnidades(vis, q) {
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return vis.filter(u => n(u.nome + ' ' + u.sigla).includes(n(q))).map(u => {
    const qtd = _tEquipsDaUnidade(u.id).length;
    return `<div class="temp-it ${u.id === tempState.unidadeId ? 'sel' : ''}" onclick="tempMudarUnidade('${u.id}')"><span>${_tEsc(u.nome || u.sigla)}</span><small>${qtd} eq.</small></div>`;
  }).join('') || '<div class="temp-it"><small>Nenhuma unidade</small></div>';
}

function _tDetalheHtml() {
  const e = tempState.equipamentos[tempState.equipSel]; if (!e) return '';
  const a = tempState.ano, m = tempState.mes, ultimo = new Date(a, m + 1, 0).getDate();
  const ag = _tAgora(), hoje = _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate());
  const podeLancar = _tCan('lancarLeituras');
  const cel = (v, k) => _tCrit(e, v, k) ? `<td class="crit" title="Temperatura crítica"><i class="fas fa-triangle-exclamation"></i> ${_tFmt(v)}</td>`
    : `<td class="${v != null && (v < e.min || v > e.max) ? 'out' : ''}">${_tFmt(v)}</td>`;
  const quick = (iso, t) => {
    if (!podeLancar) return `<td colspan="3" class="miss">—</td>`;
    // caixas (sob rotina): botão verde, sem cobrança de prazo
    if (e.obrigatorio === false) return `<td colspan="3"><button class="temp-qf rot" onclick="tempAbrirRegistro('${iso}','${t}','${e.id}')"><i class="fas fa-plus"></i> Preencher ${TEMP_TURNOS[t].toLowerCase()}</button></td>`;
    const noPrazo = iso === hoje && !_tAtrasado(iso, t);
    return `<td colspan="3"><button class="temp-qf ${noPrazo ? 'wait' : ''}" onclick="tempAbrirRegistro('${iso}','${t}','${e.id}')"><i class="fas ${noPrazo ? 'fa-clock' : 'fa-plus'}"></i> Preencher ${TEMP_TURNOS[t].toLowerCase()}${noPrazo ? ` (até ${TEMP_CORTE[t]}h)` : ''}</button></td>`;
  };
  const linhas = [];
  for (let d = ultimo; d >= 1; d--) {
    const iso = _tIso(a, m, d);
    if (iso > hoje) continue;
    const fer = _tFeriado(iso), dom = new Date(a, m, d).getDay() === 0;
    const lm = _tLeitura(e.id, iso, 'manha'), lt = _tLeitura(e.id, iso, 'tarde');
    if (e.obrigatorio === false && !lm && !lt && iso !== hoje) continue;   // sob rotina: só os dias com leitura (+ hoje, para preencher)
    if ((fer || dom) && !lm && !lt) { if (fer) linhas.push(`<tr class="hol"><td>${iso.slice(8)}/${iso.slice(5, 7)}</td><td colspan="8"><i class="fas fa-calendar-xmark"></i> ${_tEsc(fer.nome || 'Feriado')}</td></tr>`); continue; }
    const resp = [lm, lt].filter(Boolean).map(l => l.nome || l.login).filter((v, i, arr) => arr.indexOf(v) === i).join(', ');
    const bloco = (l, t) => l?.abono ? `<td colspan="3" class="temp-abn-c" title="${_tEsc(l.justificativa || '')}"><i class="fas fa-wrench"></i> ${_tEsc(TEMP_ABONOS[l.abono] || l.abono)}</td>`
      : l && l.atual != null ? cel(l.min, T_K_EXTREMO) + cel(l.max, T_K_EXTREMO) + cel(l.atual, T_K_ATUAL) : quick(iso, t);
    const just = [lm, lt].some(l => l?.justificativa || l?.ocorrenciaId);   // balão: observação e/ou ocorrência
    const critDia = [lm, lt].some(l => l && !l.abono && _tLeituraCrit(e, l.atual, l.min, l.max));
    linhas.push(`<tr${critDia ? ' class="crit-lin"' : ''}><td>${iso.slice(8)}/${iso.slice(5, 7)}${just ? ` <button type="button" class="temp-nota-bt ${[lm, lt].some(l => l?.ocorrenciaId) ? 'oc' : ''}" title="Ver observação" onclick="tempVerNotas(event,'${e.id}','${iso}')"><i class="fas fa-comment-dots"></i></button>` : ''}</td><td>${_tEsc(resp || '—')}</td>${bloco(lm, 'manha')}${bloco(lt, 'tarde')}
      <td class="temp-act">${podeLancar && (lm || lt) ? `<i class="fas fa-pen" title="Editar" onclick="tempAbrirRegistro('${iso}','${lm ? 'manha' : 'tarde'}','${e.id}',true)"></i><i class="fas fa-trash" title="Excluir" onclick="tempExcluirLeitura('${e.id}','${iso}')"></i>` : ''}</td></tr>`);
  }
  const vinc = _tVinculo(e);
  const M = `<i class="fas fa-cloud-sun temp-ic-cy"></i>`, T = `<i class="fas fa-sun temp-ic-amb"></i>`;
  // cabeçalho: identificação à esquerda; faixa, limites críticos (DP) e vínculo em cartões
  const lim = (k) => { const l = _tLimCrit(e, k); return l ? `${_tFmt(l[0])} a ${_tFmt(l[1])} ºC` : '—'; };
  const dpA = _tFmt(_tDp(e, T_K_ATUAL)), dpE = _tFmt(_tDp(e, T_K_EXTREMO));
  return `<div class="temp-info">
      <div class="temp-info-id"><span class="temp-info-ic"><i class="fas fa-temperature-half"></i></span>
        <div><b>${_tEsc(e.codigo)}</b><small>${_tEsc(e.tipo || '—')}${e.legenda ? ' · ' + _tEsc(e.legenda) : ''}</small></div></div>
      <div class="temp-info-cards">
        <div class="temp-info-c ok"><small><i class="fas fa-check"></i> Faixa aceitável</small><b>${_tFmt(e.min)} a ${_tFmt(e.max)} ºC</b></div>
        <div class="temp-info-c crit"><small><i class="fas fa-triangle-exclamation"></i> Crítico atual · ${dpA} DP</small><b>${lim(T_K_ATUAL)}</b></div>
        <div class="temp-info-c crit"><small><i class="fas fa-arrows-up-down"></i> Crítico mín/máx · ${dpE} DP</small><b>${lim(T_K_EXTREMO)}</b></div>
        <div class="temp-info-c"><small><i class="fas ${vinc ? vinc.ic : 'fa-link-slash'}"></i> Vínculo</small><b title="${vinc ? _tEsc(vinc.longo) : ''}">${vinc ? _tEsc(vinc.longo) : '—'}</b></div>
      </div></div>
    <div class="temp-tw"><table><thead><tr><th>Data</th><th>Responsável</th><th>${M} Mín</th><th>${M} Máx</th><th>${M} Atual</th><th>${T} Mín</th><th>${T} Máx</th><th>${T} Atual</th><th></th></tr></thead>
    <tbody>${linhas.join('') || '<tr><td colspan="9" class="miss">Sem dias neste período.</td></tr>'}</tbody></table></div>
    <div class="temp-chartw"><canvas id="temp-chart"></canvas></div>`;
}

async function _tDesenharGrafico() {
  const cv = document.getElementById('temp-chart'); const e = tempState.equipamentos[tempState.equipSel];
  if (!cv || !e) return;
  const vez = ++_tChartVez;
  try { await _tChartJs(); } catch { return; }
  if (vez !== _tChartVez || !document.body.contains(cv)) return;
  const a = tempState.ano, m = tempState.mes, ultimo = new Date(a, m + 1, 0).getDate();
  const dias = [], man = [], tar = [], faixa = { manha: [[], []], tarde: [[], []] };   // [mín[], máx[]] registrados por turno
  const rotina = e.obrigatorio === false;   // caixas: só os dias com leitura, sem buracos no eixo
  for (let d = 1; d <= ultimo; d++) {
    const iso = _tIso(a, m, d);
    const lm = _tLeitura(e.id, iso, 'manha'), lt = _tLeitura(e.id, iso, 'tarde');
    const vm = lm?.atual ?? null, vt = lt?.atual ?? null;
    if (rotina ? (vm == null && vt == null) : !_tDiaUtil(a, m, d)) continue;
    dias.push(rotina ? `${_tP2(d)}/${_tP2(m + 1)}` : d); man.push(vm); tar.push(vt);
    [['manha', lm], ['tarde', lt]].forEach(([t, l]) => { const ok = l?.atual != null && l.min != null && l.max != null; faixa[t][0].push(ok ? l.min : null); faixa[t][1].push(ok ? l.max : null); });
  }
  const lim2 = _tLimCrit(e, T_K_ATUAL) || [-Infinity, Infinity];
  const vals = [...man, ...tar, ...faixa.manha[0], ...faixa.manha[1], ...faixa.tarde[0], ...faixa.tarde[1]].filter(v => v != null);
  const perto = [vals.some(v => v <= lim2[0]), vals.some(v => v >= lim2[1])];   // [inferior, superior]
  // o canvas é recriado a cada render: o gráfico anterior pode estar em canvas já removido
  try { _tChart?.destroy(); } catch (err) { /* canvas antigo já saiu da página */ }
  try { Chart.getChart(cv)?.destroy(); } catch (err) { /* idem */ }
  _tChart = new Chart(cv, {
    type: 'line',
    data: { labels: dias, datasets: [
      { label: 'Manhã', data: man, borderColor: '#00a8cc', backgroundColor: '#00a8cc', tension: .3, pointRadius: 3, spanGaps: rotina },
      { label: 'Tarde', data: tar, borderColor: '#f4a261', backgroundColor: '#f4a261', tension: .3, pointRadius: 3, spanGaps: rotina },
      { label: 'Máx', data: dias.map(() => e.max), borderColor: '#e63946', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 },
      { label: 'Mín', data: dias.map(() => e.min), borderColor: '#2a9d8f', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 },
      // limite crítico da temperatura atual (média ± DP atual): só o lado que algum valor alcançou
      ...(_tLimCrit(e, T_K_ATUAL) || []).map((v, i) => [v, i]).filter(([, i]) => perto[i]).map(([v, i]) => ({ label: (i && perto[0]) ? '_crit_max' : 'Limite crítico', grupo: 'Limite crítico', data: dias.map(() => v), borderColor: '#9d0208', borderDash: [2, 3], pointRadius: 0, borderWidth: 1.5 })),
      // faixa mín–máx registrada em cada turno (área na cor do turno)
      // manhã: azul sólido; tarde: laranja tracejado — cores e bordas distintas para destacar uma da outra
      ...[['manha', 'Manhã', '0,150,199', [], .22], ['tarde', 'Tarde', '231,111,31', [5, 4], .20]].flatMap(([t, grupo, c, dash, a]) => [
        { label: `_max_${t}`, grupo, data: faixa[t][1], borderColor: `rgba(${c},.75)`, borderDash: dash, borderWidth: 1.2, pointRadius: 0, tension: .3, spanGaps: rotina, fill: '+1', backgroundColor: `rgba(${c},${a})`, order: 5 },
        { label: `_min_${t}`, grupo, data: faixa[t][0], borderColor: `rgba(${c},.75)`, borderDash: dash, borderWidth: 1.2, pointRadius: 0, tension: .3, spanGaps: rotina, fill: false, order: 5 },
      ]),
    ] },
    options: { maintainAspectRatio: false, animation: false, plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 12, filter: (it) => !it.text.startsWith('_') },
        onClick: (ev, it, lg) => {   // ocultar a linha do turno oculta também a faixa dele
          const ch = lg.chart, vis = !ch.isDatasetVisible(it.datasetIndex);
          ch.setDatasetVisibility(it.datasetIndex, vis);
          ch.data.datasets.forEach((d, i) => { if (d.grupo === it.text) ch.setDatasetVisibility(i, vis); });
          ch.update();
        } },
      tooltip: { filter: (it) => !it.dataset.label.startsWith('_') },
    } },
  });
}

// ── interações ──────────────────────────────────────────────────
function tempTogglePop(id, ev) {
  ev?.stopPropagation();
  document.querySelectorAll('#tab-temperatura .temp-pop').forEach(p => { if (p.id !== id) p.classList.remove('open'); });
  document.getElementById(id)?.classList.toggle('open');
}
document.addEventListener('click', ev => { if (!ev.target.closest('.temp-pop')) document.querySelectorAll('#tab-temperatura .temp-pop.open').forEach(p => p.classList.remove('open')); });
function tempFiltrarUnidades(q) { const el = document.getElementById('temp-lista-un'); if (el) el.innerHTML = _tListaUnidades(_tUnidadesComEquip(), q); }
function tempMudarUnidade(id) { tempState.unidadeId = id; tempState.equipSel = null; tempRender(); }
function tempMudarMes(i) { tempState.mes = i; tempRender(); }
function tempMudarAno(d, ev) { ev?.stopPropagation(); tempState.ano += d; tempRender(); setTimeout(() => document.getElementById('temp-pop-mes')?.classList.add('open'), 0); }
// ── lista de equipamentos: sub-abas Ativos / Caixas + busca ─────
// Caixa = equipamento sob rotina (obrigatorio === false), ex.: caixas de transporte.
function _tEhCaixa(e) { return e?.obrigatorio === false; }
function _tListaEquipHtml() {
  const st = tempState._statusHoje || (() => ({ cls: '', txt: '' }));
  const q = _tNormNome(tempState.eqBusca || '');
  const lista = _tEquipsDaUnidade(tempState.unidadeId).filter(e => _tEhCaixa(e) === (tempState.eqAba === 'caixas'))
    .filter(e => !q || _tNormNome([e.codigo, e.tipo, e.legenda, _tVinculo(e)?.longo].join(' ')).includes(q));
  if (!lista.length) return `<div class="temp-eq-vazio"><i class="fas ${q ? 'fa-magnifying-glass' : 'fa-box-open'}"></i>${q ? 'Nada encontrado para “' + _tEsc(tempState.eqBusca) + '”' : 'Nenhum equipamento nesta aba'}</div>`;
  return lista.map(e => { const s = st(e); return `<div class="temp-eq ${e.id === tempState.equipSel ? 'sel' : ''}" onclick="tempSelecionarEquip('${e.id}')">
    <div class="temp-eq-txt"><div class="n">${_tEsc(e.codigo)}${_tTagVinculo(e)}</div>
    <div class="s">${_tEsc(e.tipo)}${e.legenda ? ' · ' + _tEsc(e.legenda) : ''} · ${_tFmt(e.min)}~${_tFmt(e.max)} ºC</div></div><span class="temp-st ${s.cls}">${s.txt}</span></div>`; }).join('');
}
function tempEqAba(k) { tempState.eqAba = k; tempState.equipSel = null; tempRender(); }
function tempEqBuscar(v) {
  tempState.eqBusca = v;
  const el = document.getElementById('temp-eq-lista'); if (el) el.innerHTML = _tListaEquipHtml();
  const x = document.querySelector('.temp-busca-x'); if (x) x.hidden = !v;
}
function tempEqLimpar() { const i = document.getElementById('temp-eq-busca'); if (i) { i.value = ''; i.focus(); } tempEqBuscar(''); }

function tempSelecionarEquip(id) {
  tempState.equipSel = id;
  const lista = document.getElementById('temp-eq-lista'), top = lista ? lista.scrollTop : 0;
  tempRender();
  const nova = document.getElementById('temp-eq-lista'); if (nova) nova.scrollTop = top;
}

// ── balão da linha: observações, motivo do "sem leitura" e ocorrência vinculada ──
function tempVerNotas(ev, equipId, iso) {
  ev.stopPropagation();
  const velho = document.getElementById('temp-nota-pop');
  if (velho) { velho.remove(); if (velho.dataset.k === equipId + iso) return; }
  const e = tempState.equipamentos[equipId] || {};
  const ocs = (typeof ocState !== 'undefined' && ocState.ocorrencias) || {};
  const blocos = ['manha', 'tarde'].map(t => {
    const l = _tLeitura(equipId, iso, t); if (!l) return '';
    const oc = l.ocorrenciaId ? ocs[l.ocorrenciaId] : null;
    const ocHtml = l.ocorrenciaId
      ? `<div class="temp-nota-oc sim"><i class="fas fa-triangle-exclamation"></i> Ocorrência vinculada: ${typeof ocOpenView === 'function'
          ? `<a href="#" onclick="document.getElementById('temp-nota-pop')?.remove();switchTab('ocorrencias');setTimeout(()=>ocOpenView('${l.ocorrenciaId}'),80);return false;">${_tEsc(oc?.numero || 'abrir')}</a>`
          : `<b>${_tEsc(oc?.numero || l.ocorrenciaId)}</b>`}${oc?.status ? ` <small>· ${_tEsc(oc.status)}</small>` : ''}</div>`
      : `<div class="temp-nota-oc"><i class="fas fa-circle-check"></i> Sem ocorrência vinculada</div>`;
    return `<div class="temp-nota-b"><div class="temp-nota-t"><i class="fas ${TEMP_ICON_TURNO[t]}"></i> ${TEMP_TURNOS[t]}
        ${l.abono ? `<span class="temp-nota-tag"><i class="fas fa-screwdriver-wrench"></i> ${_tEsc(TEMP_ABONOS[l.abono] || l.abono)}</span>` : `<span class="temp-nota-val">${_tFmt(l.atual)} ºC</span>`}</div>
      <p>${l.justificativa ? _tEsc(l.justificativa) : '<span class="temp-nota-vz">Sem observação</span>'}</p>
      ${ocHtml}<small class="temp-nota-por">${_tEsc(l.nome || l.login || '')}${l.editadoPor ? ' · editado por ' + _tEsc(l.editadoPor) : ''}</small></div>`;
  }).join('');
  const p = document.createElement('div');
  p.id = 'temp-nota-pop'; p.className = 'temp-nota-pop'; p.dataset.k = equipId + iso;
  p.innerHTML = `<div class="temp-nota-h"><b>${_tEsc(e.codigo || '')} · ${_tBR(iso)}</b><button onclick="this.closest('.temp-nota-pop').remove()">&times;</button></div>${blocos}`;
  document.body.appendChild(p);
  const r = ev.currentTarget.getBoundingClientRect();
  p.style.top = Math.min(r.bottom + 6, innerHeight - p.offsetHeight - 10) + 'px';
  p.style.left = Math.min(r.left, innerWidth - p.offsetWidth - 10) + 'px';
  setTimeout(() => document.addEventListener('mousedown', function f(x) {
    if (!p.contains(x.target)) { p.remove(); document.removeEventListener('mousedown', f); }
  }), 0);
}

// ── modal de registro ──────────────────────────────────────────
function tempAbrirRegistro(iso, turno, equipId, edicao) {
  if (!_tCan('lancarLeituras')) { _tToast('Sem permissão para lançar leituras.', 'error'); return; }
  document.querySelectorAll('#tab-temperatura .temp-pop.open').forEach(p => p.classList.remove('open'));
  const ag = _tAgora();
  const data = iso || _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate());
  if (_tempModal?.salvando) { _tToast('Aguarde: gravação em andamento.', 'info'); return; }
  _tempModal = { uid: tempState.unidadeId, rasc: {}, chave: '', mes: {}, carregado: false, salvando: false, data, turno: turno || (ag.getHours() < TEMP_CORTE.manha ? 'manha' : 'tarde'), equipId: equipId || null, edicao: !!edicao };
  let ov = document.getElementById('temp-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
  ov.onclick = (e) => { if (e.target === ov) tempFecharRegistro(); };
  const nome = currentSession?.nomeCompleto || _tLogin();
  ov.innerHTML = `<div class="temp-modal" role="dialog" aria-modal="true">
    <div class="temp-mh"><h3><i class="fas fa-plus temp-ic-cy"></i> Registrar leituras — ${_tEsc(_tNomeUnidade(tempState.unidadeId))}</h3><button class="temp-x" onclick="tempFecharRegistro()">&times;</button>
      <div class="temp-mh-row">
        <label>Data <input type="hidden" id="temp-m-data" value="${data}"><button type="button" class="temp-dbtn" id="temp-m-dbtn" onclick="tempCalAbrir(this)"><i class="fas fa-calendar-days"></i><span>${_tBR(data)}</span><i class="fas fa-chevron-down temp-dbtn-c"></i></button></label>
        <label>Turno <span class="temp-seg">${['manha', 'tarde'].map(t => `<button type="button" data-t="${t}" class="${t === _tempModal.turno ? 'on' : ''}" onclick="tempModalTurno('${t}')"><i class="fas ${TEMP_ICON_TURNO[t]}"></i> ${TEMP_TURNOS[t]}</button>`).join('')}</span></label>
        <label>Responsável <span class="temp-ro"><i class="fas fa-user-lock"></i> ${_tEsc(nome)}</span></label>
      </div></div>
    <div class="temp-mb"><table><thead><tr><th>Equipamento</th><th>Faixa</th><th>Mín</th><th>Máx</th><th>Atual</th></tr></thead><tbody id="temp-m-tb"></tbody></table></div>
    <div class="temp-mf"><span class="temp-msg" id="temp-m-msg">Tab/Enter avança. <b style="color:#e08a1e">Laranja</b> = fora da faixa · <b style="color:#e63946">Vermelho</b> = mín/máx/atual incoerentes. Parado: "Sem leitura".</span><div class="temp-sp"></div>
      <button class="temp-btn" onclick="tempFecharRegistro()">Cancelar</button><button class="temp-btn pri" id="temp-m-salvar" onclick="tempSalvarRegistro()"><i class="fas fa-check"></i>Salvar</button></div></div>`;
  ov.classList.add('open');
  tempModalMudou();
}
// ── calendário próprio do registro (o nativo não aceita estilo) ──
const TEMP_DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
let _tCalVis = null;   // { a, m } mês exibido
function tempCalAbrir(btn) {
  let p = document.getElementById('temp-cal');
  if (p) { p.remove(); return; }
  const sel = document.getElementById('temp-m-data').value;
  _tCalVis = { a: +sel.slice(0, 4), m: +sel.slice(5, 7) - 1 };
  p = document.createElement('div'); p.id = 'temp-cal'; p.className = 'temp-cal';
  document.body.appendChild(p);
  const r = btn.getBoundingClientRect();
  p.style.top = (r.bottom + 6) + 'px'; p.style.left = r.left + 'px';
  _tCalRender();
  setTimeout(() => document.addEventListener('mousedown', _tCalFora), 0);
}
function _tCalFora(ev) {
  const p = document.getElementById('temp-cal');
  if (p && !p.contains(ev.target) && !ev.target.closest('#temp-m-dbtn')) _tCalFechar();
}
function _tCalFechar() { document.getElementById('temp-cal')?.remove(); document.removeEventListener('mousedown', _tCalFora); }
function tempCalMes(d) {
  let { a, m } = _tCalVis; m += d;
  if (m < 0) { m = 11; a--; } else if (m > 11) { m = 0; a++; }
  _tCalVis = { a, m }; _tCalRender();
}
function tempCalEscolher(iso) {
  if (_tempModal?.salvando) return;
  document.getElementById('temp-m-data').value = iso;
  const b = document.querySelector('#temp-m-dbtn span'); if (b) b.textContent = _tBR(iso);
  _tCalFechar(); tempModalMudou();
}
function _tCalRender() {
  const p = document.getElementById('temp-cal'); if (!p) return;
  const { a, m } = _tCalVis, ag = _tAgora();
  const hoje = _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate()), sel = document.getElementById('temp-m-data').value;
  const ini = new Date(a, m, 1).getDay(), ult = new Date(a, m + 1, 0).getDate();
  const podeProx = _tIso(a, m, 1) < hoje.slice(0, 8) + '01' || (a < ag.getFullYear() || (a === ag.getFullYear() && m < ag.getMonth()));
  const cel = [];
  for (let i = 0; i < ini; i++) cel.push('<span></span>');
  for (let d = 1; d <= ult; d++) {
    const iso = _tIso(a, m, d), fer = _tFeriado(iso), dom = new Date(a, m, d).getDay() === 0;
    const cls = ['temp-cal-d', iso === sel ? 'sel' : '', iso === hoje ? 'hoje' : '', dom || fer ? 'folga' : ''].join(' ');
    cel.push(iso > hoje ? `<button class="${cls}" disabled>${d}</button>`
      : `<button class="${cls}" onclick="tempCalEscolher('${iso}')" ${fer ? `title="${_tEsc(fer.nome || 'Feriado')}"` : ''}>${d}${fer ? '<i></i>' : ''}</button>`);
  }
  p.innerHTML = `<div class="temp-cal-h"><button class="temp-cal-nav" onclick="tempCalMes(-1)"><i class="fas fa-chevron-left"></i></button>
      <b>${['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][m]} <span>${a}</span></b>
      <button class="temp-cal-nav" onclick="tempCalMes(1)" ${podeProx ? '' : 'disabled'}><i class="fas fa-chevron-right"></i></button></div>
    <div class="temp-cal-g">${TEMP_DOW.map((w, i) => `<em class="${i === 0 ? 'folga' : ''}">${w}</em>`).join('')}${cel.join('')}</div>
    <div class="temp-cal-f"><span><i class="temp-cal-dot"></i> feriado</span><button onclick="tempCalEscolher('${hoje}')"><i class="fas fa-calendar-day"></i> Hoje</button></div>`;
}
// ── rascunho: linhas digitadas e ainda não salvas ──
function _tSerial(tr) {
  const campos = [...tr.querySelectorAll('[data-f]'), ...(_tDet(tr)?.querySelectorAll('[data-f]') || [])];
  return tr.classList.contains('abn') + '|' + campos.filter(i => !/^oc./.test(i.dataset.f)).map(i => i.type === 'checkbox' || i.type === 'radio' ? i.checked : i.value.trim()).join('|');
}
function _tSuja(tr) { return tr._ini !== undefined && tr._ini !== _tSerial(tr); }
function _tNosSujos(nos) { return nos.some(n => n.matches?.('tr[data-eq]') && _tSuja(n)); }
function _tNosTela() { return [...(document.getElementById('temp-m-tb')?.children || [])]; }
function _tTemRascunho() { return !!_tempModal && (_tNosSujos(_tNosTela()) || Object.values(_tempModal.rasc).some(x => _tNosSujos([...x.nos.children]))); }
function _tFecharRegistroJa() { _tCalFechar(); document.getElementById('temp-ov')?.classList.remove('open'); const tb = document.getElementById('temp-m-tb'); if (tb) tb.innerHTML = ''; _tempModal = null; }
async function tempFecharRegistro() {
  const m = _tempModal;
  if (m?.salvando) { _tToast('Aguarde: gravação em andamento.', 'info'); return; }
  if (_tTemRascunho()) {
    if (!await uiConfirmar({ tipo: 'aviso', titulo: 'Descartar leituras digitadas?', mensagem: 'Há leituras digitadas e ainda não salvas.', confirmar: 'Descartar' })) return;
    if (_tempModal !== m || m.salvando) return;
  }
  _tFecharRegistroJa();
}
function tempModalTurno(t) {
  if (!_tempModal || _tempModal.salvando) return;
  _tempModal.turno = t;
  document.querySelectorAll('.temp-seg button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  tempModalMudou();
}
function _tLinhaPronta(tr, l) {   // marca o estado inicial da linha (para saber o que foi digitado)
  tr._ant = l || null; tr._ini = _tSerial(tr);
  tempValidar(tr.querySelector('[data-f=atual]'));
}
async function tempModalMudou() {
  const m = _tempModal; if (!m || m.salvando) return;
  const tb = document.getElementById('temp-m-tb'), btn = document.getElementById('temp-m-salvar');
  if (m.carregado) {   // guarda as linhas do turno/data anterior
    const nos = document.createElement('tbody'); nos.append(..._tNosTela());
    if (_tNosSujos([...nos.children])) m.rasc[m.chave] = { nos, mes: m.mes }; else delete m.rasc[m.chave];
  }
  m.data = document.getElementById('temp-m-data').value || m.data;
  const { data, turno } = m, chave = `${data}|${turno}`, ym = data.slice(0, 7);
  m.chave = chave; m.carregado = false; btn.disabled = true;
  document.getElementById('temp-m-msg').textContent = 'Tab/Enter avança. Laranja = fora da faixa · Vermelho = mín/máx/atual incoerentes. Parado: "Sem leitura".';
  const g = m.rasc[chave];
  if (g) { delete m.rasc[chave]; tb.replaceChildren(...g.nos.children); m.mes = g.mes; m.carregado = true; btn.disabled = false; return; }
  tb.innerHTML = '<tr><td colspan="5">Carregando…</td></tr>';
  let mes;
  try { mes = (await dbLerT(`${TEMP_RAIZ}/leituras/${m.uid}/${ym}`)) || {}; }
  catch (e) {
    if (_tempModal === m && m.chave === chave && !m.carregado) tb.innerHTML = `<tr><td colspan="5" class="temp-aviso">${_T_ERRO_LER} <button class="temp-lnk" onclick="tempModalMudou()">tentar de novo</button></td></tr>`;
    return;
  }
  if (_tempModal !== m || m.chave !== chave || m.carregado) return;   // trocou de turno/data enquanto carregava
  m.mes = mes;
  const eqs = _tEquipsDaUnidade(m.uid).filter(e => !m.equipId || e.id === m.equipId);
  const [y, mo, d] = data.split('-').map(Number);
  const aviso = !_tDiaUtil(y, mo - 1, d) ? `<tr><td colspan="5" class="temp-aviso"><i class="fas fa-triangle-exclamation"></i> ${_tFeriado(data) ? 'Feriado: ' + _tEsc(_tFeriado(data).nome || '') : 'Domingo'} — leitura opcional.</td></tr>` : '';
  tb.innerHTML = aviso + (eqs.map(e => {
    const l = mes[_tChave(e.id, data, turno)];
    if (_tOk(l) && !m.edicao) return `<tr data-pronta="${e.id}"><td><b>${_tEsc(e.codigo)}</b><div class="temp-fx">${_tEsc(e.tipo || '')}${e.legenda ? ' · ' + _tEsc(e.legenda) : ''}</div></td><td class="temp-fx">${_tFmt(e.min)} ~ ${_tFmt(e.max)} ºC</td>
      <td colspan="3" class="temp-done"><i class="fas fa-check"></i> já registrado (${_tEsc(l.nome || l.login || '')}${l.gravadoEm ? ', ' + new Date(l.gravadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}) — ${l.abono ? 'sem leitura: ' + _tEsc(TEMP_ABONOS[l.abono] || l.abono) : 'atual ' + _tFmt(l.atual) + ' ºC'}
      <button class="temp-lnk" onclick="tempEditarLinha('${e.id}')"><i class="fas fa-pen"></i> editar</button></td></tr>`;
    return _tLinhaForm(e, l, mes[_tChave(e.id, data, turno === 'manha' ? 'tarde' : 'manha')]);
  }).join('') || '<tr><td colspan="5">Sem equipamentos.</td></tr>');
  tb.querySelectorAll('tr[data-eq]').forEach(tr => _tLinhaPronta(tr, mes[_tChave(tr.dataset.eq, data, turno)]));
  m.carregado = true; btn.disabled = false;
  setTimeout(() => document.querySelector('#temp-m-tb input')?.focus(), 30);
}
function tempEditarLinha(equipId) {   // troca só esta linha; as outras mantêm o que foi digitado
  const m = _tempModal, e = tempState.equipamentos[equipId]; if (!m || !e || m.salvando) return;
  const velha = document.querySelector(`#temp-m-tb tr[data-pronta="${equipId}"]`); if (!velha) return;
  const l = m.mes[_tChave(equipId, m.data, m.turno)];
  velha.insertAdjacentHTML('beforebegin', _tLinhaForm(e, l, m.mes[_tChave(equipId, m.data, m.turno === 'manha' ? 'tarde' : 'manha')]));
  velha.remove();
  const tr = document.querySelector(`#temp-m-tb tr[data-eq="${equipId}"]`);
  _tLinhaPronta(tr, l); tr.querySelector('[data-f=atual]')?.focus();
}
// alguém mudou o registro depois que a linha foi aberta?
function _tMudou(a, b) { const f = x => x ? JSON.stringify([x.min ?? null, x.max ?? null, x.atual ?? null, x.abono || null, x.justificativa || null]) : ''; return f(a) !== f(b); }
function _tLinhaForm(e, l, outro) {   // outro = leitura do outro turno (bloqueia 'dia todo')
  const v = (x) => x == null ? '' : String(x).replace('.', ',');
  const fora = l?.atual != null && (l.atual < e.min || l.atual > e.max);
  const ab = !!l?.abono, obs = ab || !!l?.justificativa;
  const podeOc = typeof ocGerarDeTemperatura === 'function' && !l?.ocorrenciaId;
  const motivos = Object.entries(TEMP_ABONOS).map(([k, t]) => `<label class="temp-chipr"><input type="radio" name="ab-${e.id}" data-f="abono" value="${k}" onchange="tempValidar(this)" ${(l?.abono || 'limpeza') === k ? 'checked' : ''}><span>${t}</span></label>`).join('');
  return `<tr data-eq="${e.id}" class="temp-lin ${ab ? 'abn' : ''} ${obs || fora ? 'det-on' : ''} ${fora ? 'fora' : ''} ${l?.justificativa ? 'obs-on' : ''}"><td><b>${_tEsc(e.codigo)}</b><div class="temp-fx">${_tEsc(e.tipo || '')}${e.legenda ? ' · ' + _tEsc(e.legenda) : ''}</div>
      <div class="temp-acts"><button type="button" class="temp-pill" onclick="tempObsToggle(this)"><i class="fas fa-comment-dots"></i> Observação</button><button type="button" class="temp-pill amb temp-abn-bt" onclick="tempAbonoToggle(this)"><i class="fas ${ab ? 'fa-rotate-left' : 'fa-screwdriver-wrench'}"></i> <span>${ab ? 'Voltar à leitura' : 'Sem leitura'}</span></button></div></td>
    <td class="temp-fx">${_tFmt(e.min)} ~ ${_tFmt(e.max)} ºC</td>
    <td class="c-num"><input type="text" inputmode="decimal" data-f="min" value="${ab ? '' : v(l?.min)}" oninput="tempValidar(this)"></td>
    <td class="c-num"><input type="text" inputmode="decimal" data-f="max" value="${ab ? '' : v(l?.max)}" oninput="tempValidar(this)"></td>
    <td class="c-num"><input type="text" inputmode="decimal" data-f="atual" value="${ab ? '' : v(l?.atual)}" oninput="tempValidar(this)"></td>
    <td class="c-abn" colspan="3"><span class="temp-abn-tag"><i class="fas fa-screwdriver-wrench"></i> Sem leitura — informe o motivo abaixo</span></td></tr>
  <tr class="temp-det"><td colspan="5"><div class="temp-det-in">
      <div class="temp-abn"><span class="temp-det-lb">Motivo</span><div class="temp-chips">${motivos}</div>
</div>
      <div class="temp-obs"><i class="fas fa-comment-dots"></i><input type="text" data-f="just" maxlength="300" placeholder="${ab && l?.abono !== 'limpeza' ? 'Observação obrigatória — ex.: compressor parou, aguardando conserto' : 'Observação (opcional)'}" value="${_tEsc(l?.justificativa || '')}" oninput="tempValidar(this)"></div>
      <div class="temp-sws">
        <label class="temp-swl temp-dia-sw ${outro?.atual != null ? 'off' : ''}" ${outro?.atual != null ? `title="Já há leitura no outro turno (${_tFmt(outro.atual)} ºC)"` : ''}><input type="checkbox" data-f="dia" ${outro?.atual != null ? 'disabled' : ''}><span class="temp-sw"></span>
          <span>Aplicar ao dia todo (manhã e tarde)${outro?.atual != null ? ` <small><i class="fas fa-lock"></i> outro turno já tem leitura</small>` : ''}</span></label>
      ${podeOc ? `<label class="temp-swl temp-oc-sw ${ab || fora ? '' : 'hide'}" title="Cria a ocorrência no módulo Ocorrências usando o texto da observação"><input type="checkbox" data-f="oc" onchange="tempOcToggle(this)"><span class="temp-sw red"></span>
        <span>Gerar Ocorrência</span></label>` : ''}</div>
      ${podeOc ? _tOcForm(e, fora, ab) : ''}
    </div></td></tr>`;
}
// mini-formulário da ocorrência (abre ao ligar "Gerar Ocorrência"); observação vira a descrição
function _tOcForm(e, fora, ab) {
  const cat = (typeof ocState !== 'undefined' && ocState.catalogos) || {};
  const todos = typeof OC_TIPOS !== 'undefined' ? OC_TIPOS : {};
  const tipos = Object.fromEntries(['falha', 'parada', 'ambiental'].map(k => [k, todos[k] || { label: k }]));   // só tipos que fazem sentido aqui
  const tipo = ab ? 'parada' : 'falha';
  const subs = _tSubtiposOc(tipo);
  const sub = fora ? 'Temperatura fora da faixa' : '';
  const dets = cat.metodosDetec || ['Monitoramento de temperatura'];
  return `<div class="temp-ocf">
    <div class="temp-ocf-h"><span class="temp-ocf-ic"><i class="fas fa-triangle-exclamation"></i></span><div><b>Nova ocorrência</b><small>A observação acima vira a descrição · impacto: não afeta o paciente</small></div></div>
    <div class="temp-ocf-g">
      ${_tPick('ocTipo', 'Tipo', Object.entries(tipos).map(([k, t]) => ({ v: k, t: t.label, i: TEMP_OC_ICO[k] })), tipo)}
      ${_tPick('ocSub', 'Subtipo', subs.map(v => ({ v, t: v })), sub, 'Selecione')}
      <div class="temp-pk"><span class="temp-pk-l">Detecção</span><input type="hidden" data-f="ocDet" value="Monitoramento de temperatura">
        <div class="temp-pk-bt fixo" title="Fixo para ocorrências da Temperatura"><i class="fas fa-temperature-half"></i><span>Monitoramento de temperatura</span><i class="fas fa-lock temp-pk-c"></i></div></div>
    </div>
    <label class="temp-ocf-campo"><span>O que foi feito de imediato</span><div class="temp-ocf-in"><i class="fas fa-bolt"></i><input type="text" data-f="ocAcao" maxlength="300" placeholder="ex.: amostras transferidas para o freezer reserva"></div></label>
    <label class="temp-swl temp-ocf-par"><input type="checkbox" data-f="ocParado"><span class="temp-sw red"></span><span><b>O equipamento está sem funcionar?</b><small>marca o ativo como parado na ocorrência</small></span></label>
  </div>`;
}
const TEMP_OC_ICO = { falha: 'fa-plug-circle-xmark', parada: 'fa-circle-pause', ambiental: 'fa-temperature-half', dano: 'fa-burst', acidente: 'fa-user-injured', uso_indevido: 'fa-user-xmark', alerta_fabricante: 'fa-bullhorn' };
// seletor em popover (botão + lista estilizada); valor fica num input hidden data-f
function _tPick(f, rot, ops, val, vazio = '') {
  const at = ops.find(o => o.v === val);
  return `<div class="temp-pk"><span class="temp-pk-l">${rot}</span><input type="hidden" data-f="${f}" value="${_tEsc(at ? val : '')}">
    <button type="button" class="temp-pk-bt ${at ? '' : 'vz'}" data-op="${_tEsc(JSON.stringify(ops))}" onclick="tempPk(this)">
      ${at?.i ? `<i class="fas ${at.i}"></i>` : ''}<span>${_tEsc(at ? at.t : (vazio || '—'))}</span><i class="fas fa-chevron-down temp-pk-c"></i></button></div>`;
}
function tempPk(btn) {
  const velho = document.getElementById('temp-pk-pop'); if (velho) { velho.remove(); if (velho._btn === btn) return; }
  const ops = JSON.parse(btn.dataset.op || '[]'), inp = btn.parentElement.querySelector('input[type=hidden]');
  const p = document.createElement('div'); p.id = 'temp-pk-pop'; p.className = 'temp-pk-pop'; p._btn = btn;
  p.innerHTML = ops.length ? ops.map((o, i) => `<button type="button" class="${o.v === inp.value ? 'on' : ''}" data-i="${i}">${o.i ? `<i class="fas ${o.i}"></i>` : ''}<span>${_tEsc(o.t)}</span>${o.v === inp.value ? '<i class="fas fa-check temp-pk-ok"></i>' : ''}</button>`).join('') : '<div class="temp-pk-vz">Sem opções</div>';
  document.body.appendChild(p);
  const r = btn.getBoundingClientRect();
  p.style.minWidth = r.width + 'px'; p.style.left = r.left + 'px';
  p.style.top = (r.bottom + 6 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 6 : r.bottom + 6) + 'px';
  p.onclick = (ev) => {
    const b = ev.target.closest('button[data-i]'); if (!b) return;
    const o = ops[+b.dataset.i]; inp.value = o.v;
    btn.classList.remove('vz');
    btn.innerHTML = `${o.i ? `<i class="fas ${o.i}"></i>` : ''}<span>${_tEsc(o.t)}</span><i class="fas fa-chevron-down temp-pk-c"></i>`;
    p.remove();
    if (inp.dataset.f === 'ocTipo') tempOcTipo(btn);
  };
  setTimeout(() => document.addEventListener('mousedown', function f(x) { if (!p.contains(x.target) && !btn.contains(x.target)) { p.remove(); document.removeEventListener('mousedown', f); } }), 0);
}
function _tSubtiposOc(tipo) { return (typeof OC_SUBTIPOS_TEMPERATURA !== 'undefined' && OC_SUBTIPOS_TEMPERATURA[tipo]) || []; }
function tempOcTipo(el) {
  const cat = (typeof ocState !== 'undefined' && ocState.catalogos) || {};
  const box = el.closest('.temp-ocf'), tipo = box.querySelector('[data-f=ocTipo]').value;
  const pk = box.querySelector('[data-f=ocSub]').closest('.temp-pk');
  pk.outerHTML = _tPick('ocSub', 'Subtipo', _tSubtiposOc(tipo).map(v => ({ v, t: v })), '', 'Selecione');
}
function tempOcToggle(cb) {
  const tr = _tLinTr(cb);
  tr.classList.toggle('ocf-on', cb.checked);
  if (cb.checked) {   // remonta com os padrões do momento (fora da faixa → Falha / Temperatura fora da faixa; sem leitura → Parada)
    const e = tempState.equipamentos[tr.dataset.eq], at = _tNum(tr.querySelector('[data-f=atual]').value);
    const box = _tDet(tr)?.querySelector('.temp-ocf');
    if (e && box) box.outerHTML = _tOcForm(e, at != null && (at < e.min || at > e.max), tr.classList.contains('abn'));
  }
  tempValidar(tr.querySelector('[data-f=atual]'));
  if (cb.checked) _tDet(tr)?.querySelector('[data-f=just]')?.focus();
}
function _tLinTr(el) { const tr = el.closest('tr'); return tr?.classList.contains('temp-det') ? tr.previousElementSibling : tr; }
function _tDet(tr) { return tr.nextElementSibling?.classList.contains('temp-det') ? tr.nextElementSibling : null; }
function tempObsToggle(b) {   // abre/fecha o campo (fica aberto se obrigatório: fora da faixa ou sem leitura)
  const tr = _tLinTr(b), on = tr.classList.toggle('obs-on');
  tempValidar(tr.querySelector('[data-f=atual]'));
  if (on) _tDet(tr)?.querySelector('[data-f=just]')?.focus();
}
function tempAbonoToggle(b) {
  const tr = _tLinTr(b), on = tr.classList.toggle('abn');
  tr.querySelectorAll('[data-f=min],[data-f=max],[data-f=atual]').forEach(i => { if (on) { i.value = ''; i.classList.remove('bad', 'warn', 'good'); } });
  b.querySelector('span').textContent = on ? 'Voltar à leitura' : 'Sem leitura';
  b.querySelector('i').className = 'fas ' + (on ? 'fa-rotate-left' : 'fa-screwdriver-wrench');
  tempValidar(tr.querySelector('[data-f=atual]'));
  if (on) _tDet(tr)?.querySelector('[data-f=just]')?.focus(); else tr.querySelector('[data-f=atual]').focus();
}
function tempValidar(inp) {
  const tr = _tLinTr(inp); const e = tempState.equipamentos[tr?.dataset.eq]; if (!e) return;
  const g = (f) => _tNum(tr.querySelector(`[data-f=${f}]`).value);
  const mn = g('min'), mx = g('max'), at = g('atual');
  // vermelho + balanço = regra quebrada (mín ≤ atual ≤ máx); laranja = fora da faixa do equipamento; verde = ok
  const marca = (f, v, incoerente) => {
    const i = tr.querySelector(`[data-f=${f}]`), era = i.classList.contains('bad');
    i.classList.remove('bad', 'warn', 'good');
    if (v == null || !i.value.trim()) return;
    if (incoerente) { i.classList.add('bad'); if (!era) { i.classList.remove('shake'); void i.offsetWidth; i.classList.add('shake'); } }
    else i.classList.add(v < e.min || v > e.max ? 'warn' : 'good');
  };
  marca('atual', at, (mn != null && at != null && mn > at) || (mx != null && at != null && mx < at));
  marca('min', mn, (at != null && mn > at) || (mx != null && mn > mx));
  marca('max', mx, (at != null && mx < at) || (mn != null && mx < mn));
  const fora = at != null && (at < e.min || at > e.max), ab = tr.classList.contains('abn');
  const crit = !ab && _tLeituraCrit(e, at, mn, mx);
  [['atual', at, T_K_ATUAL], ['min', mn, T_K_EXTREMO], ['max', mx, T_K_EXTREMO]].forEach(([f, v, k]) => tr.querySelector(`[data-f=${f}]`).classList.toggle('crit', !ab && _tCrit(e, v, k)));
  const det = _tDet(tr), jt = det?.querySelector('[data-f=just]');
  const sw = det?.querySelector('.temp-oc-sw');
  tr.classList.toggle('fora', fora && !ab);
  tr.classList.toggle('crit', crit);
  // fora da faixa: só sugere observação (sem ocorrência). Aberto por valor
  // digitado (fora/crítico) espera 1 s parado — "1" a caminho de "15" não abre.
  clearTimeout(tr._detT);
  if (ab || tr.classList.contains('obs-on')) tr.classList.add('det-on');
  else if (fora || crit) { if (!tr.classList.contains('det-on')) tr._detT = setTimeout(() => tr.classList.add('det-on'), 1000); }
  else tr.classList.remove('det-on');
  if (!ab && !fora && tr.classList.contains('ocf-on')) { tr.classList.remove('ocf-on'); const c = det?.querySelector('[data-f=oc]'); if (c) c.checked = false; }
  const ocf = tr.classList.contains('ocf-on');
  const limp = det?.querySelector('[data-f=abono]:checked')?.value === 'limpeza';   // limpeza: observação opcional
  if (jt) jt.placeholder = ocf ? 'Descrição da ocorrência — o que aconteceu?' : ab && !limp ? 'Observação obrigatória — ex.: compressor parou, aguardando conserto' : crit ? 'Temperatura crítica — obrigatório descrever o motivo da alteração (ex.: porta aberta, queda de energia)' : fora ? 'Fora da faixa — sugerimos anotar o motivo (ex.: porta ficou aberta) · opcional' : 'Observação (opcional)';
  sw?.classList.toggle('hide', !ab && !fora);
  jt?.classList.toggle('obrig', crit && (jt.value || '').trim().length < 3);
  let av = det?.querySelector('.temp-crit-av');
  if (crit && !av && det) { av = document.createElement('div'); av.className = 'temp-crit-av'; av.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Temperatura crítica registrada. Descreva na observação o motivo da alteração para poder salvar.'; det.querySelector('.temp-det-in')?.prepend(av); }
  if (!crit) av?.remove();
}
function _tValidarInput(i) { if (i) tempValidar(i); }

async function tempSalvarRegistro() {
  const m = _tempModal; if (!m || !m.carregado || m.salvando) return;
  const { data, turno, uid } = m, ym = data.slice(0, 7);
  const ag = _tAgora();
  if (data > _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate())) { _tToast('Não é possível registrar data futura.', 'error'); return; }
  const up = {}, erros = [], ocorrer = [];
  const btn = document.getElementById('temp-m-salvar'), tb = document.getElementById('temp-m-tb');
  const travar = (on) => { m.salvando = on; btn.disabled = on; tb.inert = on; };
  travar(true);
  try {
  let mes;
  try { mes = (await dbLerT(`${TEMP_RAIZ}/leituras/${uid}/${ym}`)) || {}; } catch (e) { _tToast(_T_ERRO_LER, 'error'); return; }
  document.querySelectorAll('#temp-m-tb tr[data-eq]').forEach(tr => {
    const e = tempState.equipamentos[tr.dataset.eq]; if (!e) return;
    const querOc = !!_tDet(tr)?.querySelector('[data-f=oc]')?.checked;
    if (!_tSuja(tr) && !querOc) return;   // linha não mexida: não regrava
    if (_tMudou(tr._ant, mes[_tChave(e.id, data, turno)])) { erros.push(`${e.codigo}: registro alterado por outra pessoa; anote o valor, feche e abra de novo`); return; }
    const g = (f) => tr.querySelector(`[data-f=${f}]`) || _tDet(tr)?.querySelector(`[data-f=${f}]`);
    const mn = _tNum(g('min').value), mx = _tNum(g('max').value), at = _tNum(g('atual').value);
    const just = (g('just')?.value || '').trim();
    const nome = e.codigo;
    const ocOn = !!g('oc')?.checked;
    const ocf = ocOn ? { tipo: g('ocTipo')?.value, subtipo: g('ocSub')?.value || '', metodoDetec: g('ocDet')?.value || '', acao: (g('ocAcao')?.value || '').trim(), parado: !!g('ocParado')?.checked } : null;
    if (ocOn && just.length < 3) { erros.push(`${nome}: descreva a ocorrência na observação`); return; }
    if (ocOn && !ocf.acao) { erros.push(`${nome}: informe o que foi feito de imediato`); return; }
    if (tr.classList.contains('abn')) {      // sem leitura justificada: abona o turno (ou o dia todo)
      const abono = _tDet(tr)?.querySelector('[data-f=abono]:checked')?.value || 'outro';
      if (abono !== 'limpeza' && just.length < 3) { erros.push(`${nome}: descreva na observação por que não há leitura`); return; }
      const turnos = g('dia')?.checked ? ['manha', 'tarde'] : [turno];
      turnos.forEach(t => {
        const chave = _tChave(e.id, data, t), ant = mes[chave];
        if (t !== turno && ant?.atual != null) return;     // não apaga leitura já feita no outro turno
        const reg = { equipId: e.id, data, turno: t, min: null, max: null, atual: null, abono, justificativa: just || null,
          ocorrenciaId: ant?.ocorrenciaId || null,
          login: ant?.login || _tLogin(), nome: ant?.nome || currentSession?.nomeCompleto || _tLogin(),
          gravadoEm: ant?.gravadoEm || dbServerTs(), loginOriginal: ant?.loginOriginal || null };
        if (ant) { reg.editadoEm = dbServerTs(); reg.editadoPor = _tLogin(); }
        up[`${TEMP_RAIZ}/leituras/${uid}/${ym}/${chave}`] = reg;
      });
      if (ocOn) ocorrer.push({ e, abono, just, turnos, ocf, caminhos: turnos.map(t => `${TEMP_RAIZ}/leituras/${uid}/${ym}/${_tChave(e.id, data, t)}`).filter(c => up[c]) });
      return;
    }
    if (mn == null && mx == null && at == null && !just) {   // linha totalmente em branco: na edição apaga o registro do turno; no lançamento ignora
      const chave = _tChave(e.id, data, turno);
      if (mes[chave]) up[`${TEMP_RAIZ}/leituras/${uid}/${ym}/${chave}`] = null;
      return;
    }
    if (at == null) { erros.push(`${nome}: informe a temperatura atual`); return; }
    if (_tLeituraCrit(e, at, mn, mx) && just.length < 3) { erros.push(`${nome}: temperatura crítica — descreva na observação o motivo da alteração`); return; }
    if ((mn != null && mn > at) || (mx != null && mx < at) || (mn != null && mx != null && mn > mx)) { erros.push(`${nome}: mínima ≤ atual ≤ máxima`); return; }
    const chave = _tChave(e.id, data, turno), ant = mes[chave];
    const reg = { equipId: e.id, data, turno, min: mn, max: mx, atual: at, abono: null, justificativa: just || null,
      ocorrenciaId: ant?.ocorrenciaId || null,
      login: ant?.login || _tLogin(), nome: ant?.nome || currentSession?.nomeCompleto || _tLogin(),
      gravadoEm: ant?.gravadoEm || dbServerTs(), loginOriginal: ant?.loginOriginal || null };
    if (ant) { reg.editadoEm = dbServerTs(); reg.editadoPor = _tLogin(); }
    up[`${TEMP_RAIZ}/leituras/${uid}/${ym}/${chave}`] = reg;
    if (ocOn && (at < e.min || at > e.max)) ocorrer.push({ e, just, ocf, at, mn, mx, caminhos: [`${TEMP_RAIZ}/leituras/${uid}/${ym}/${chave}`] });
  });
  if (erros.length) { const m = document.getElementById('temp-m-msg'); m.innerHTML = `<span class="temp-ic-red"><i class="fas fa-circle-xmark"></i> ${_tEsc(erros.join(' · '))}</span>`; return; }
  if (!Object.keys(up).length) { _tToast('Nenhuma leitura preenchida.', 'info'); return; }
  const apagar = Object.values(up).filter(v => v === null).length;
  if (apagar && !await uiConfirmar({ tipo: 'perigo', titulo: 'Apagar registro?', mensagem: `${apagar} linha(s) em branco: o registro de ${_tBR(data)} · ${TEMP_TURNOS[turno]} será apagado. Não dá para desfazer.`, confirmar: 'Apagar' })) return;
  // leitura primeiro: falha ao gravar não deixa ocorrência solta nem duplicada
  if (!await dbUpdateT(up)) { _tToast('Erro ao salvar leituras. O que foi digitado continua na tela.', 'error'); return; }
  // ocorrências automáticas (texto = observação); o id é ligado à leitura já gravada
  const geradas = [];
  for (const o of ocorrer) {
    try {
      const un = _tNomeUnidade(uid), quando = `${_tBR(data)}${o.abono ? '' : ' · ' + TEMP_TURNOS[turno]}`;
      const oc = await ocGerarDeTemperatura(o.abono ? {
        ativoId: o.e.ativoId || null, ...o.ocf, dataIso: data,
        titulo: `${TEMP_ABONOS[o.abono] || 'Sem leitura'} — ${o.e.codigo}`,
        descricao: `${o.just}\n\nEquipamento ${o.e.codigo} (${un}) sem leitura de temperatura em ${quando}${o.turnos.length > 1 ? ' (manhã e tarde)' : ' (' + TEMP_TURNOS[turno].toLowerCase() + ')'}.\nMotivo: ${TEMP_ABONOS[o.abono] || o.abono}.`,
        acao: o.ocf.acao, origem: { tipo: 'temperatura', unidadeId: uid, equipId: o.e.id, data },
      } : {
        ativoId: o.e.ativoId || null, ...o.ocf, dataIso: data,
        titulo: `Temperatura fora da faixa — ${o.e.codigo}`,
        descricao: `${o.just}\n\n${quando} (${un}): atual ${_tFmt(o.at)} ºC${o.mn != null ? `, mín ${_tFmt(o.mn)}` : ''}${o.mx != null ? `, máx ${_tFmt(o.mx)}` : ''} — faixa ${_tFmt(o.e.min)} a ${_tFmt(o.e.max)} ºC.`,
        acao: o.ocf.acao,
        especificos: { leitura: `${_tFmt(o.at)} ºC`, faixaAceitavel: `${_tFmt(o.e.min)} a ${_tFmt(o.e.max)} ºC`, unidade: 'ºC', duracaoMin: '' },
        origem: { tipo: 'temperatura', unidadeId: uid, equipId: o.e.id, data },
      });
      if (oc) {
        geradas.push(oc.numero);
        const lig = {};
        o.caminhos.forEach(c => { lig[c + '/ocorrenciaId'] = oc.id; lig[c + '/editadoPor'] = _tLogin(); lig[c + '/editadoEm'] = dbServerTs(); });   // regra do banco exige editadoPor
        if (!await dbUpdateT(lig)) _tToast(`Ocorrência ${oc.numero} criada, mas não ligada à leitura de ${o.e.codigo}. Não gere outra.`, 'error');
      }
    } catch (err) { console.warn('[temperatura] ocorrência', err); _tToast(`Não foi possível gerar a ocorrência de ${o.e.codigo}.`, 'error'); }
  }
  const apag = Object.values(up).filter(v => v === null).length, salv = Object.keys(up).length - apag;
  _tToast(`${salv ? salv + ' leitura(s) salva(s).' : ''}${apag ? ' ' + apag + ' registro(s) apagado(s).' : ''}${geradas.length ? ` Ocorrência ${geradas.join(', ')} gerada.` : ''}`, 'success');
  tb.innerHTML = ''; m.carregado = false; travar(false);
  const resta = Object.entries(m.rasc).find(([, x]) => _tNosSujos([...x.nos.children]));
  if (!resta) { _tFecharRegistroJa(); return; }
  // há outro turno/data digitado e não salvo: volta para ele
  const [dt, t] = resta[0].split('|');
  document.getElementById('temp-m-data').value = dt;
  const rot = document.querySelector('#temp-m-dbtn span'); if (rot) rot.textContent = _tBR(dt);
  tempModalTurno(t);
  _tToast(`Falta salvar: ${_tBR(dt)} · ${TEMP_TURNOS[t]}.`, 'info');
  } finally { if (m.salvando) travar(false); }
}

async function tempExcluirLeitura(equipId, iso) {
  const e = tempState.equipamentos[equipId]; if (!e) return;
  const base = `${TEMP_RAIZ}/leituras/${tempState.unidadeId}/${iso.slice(0, 7)}`;
  const tem = ['manha', 'tarde'].filter(t => _tLeitura(equipId, iso, t));
  if (!tem.length) return;
  let turnos = tem;
  if (tem.length > 1) {
    turnos = await _tEscolherTurnos(`${e.codigo} — ${_tBR(iso)}`);
    if (!turnos) return;
  }
  if (!await uiConfirmar({ tipo: 'perigo', titulo: 'Excluir leitura?', mensagem: `${_tEsc(e.codigo)} — ${_tBR(iso)} (${turnos.map(t => TEMP_TURNOS[t]).join(' e ')}). Não dá para desfazer.`, confirmar: 'Excluir' })) return;
  const r = await dbUpdateT(Object.fromEntries(turnos.map(t => [`${base}/${_tChave(equipId, iso, t)}`, null])));
  _tToast(r ? 'Leitura excluída.' : 'Erro ao excluir.', r ? 'success' : 'error');
}
function _tEscolherTurnos(alvo) {
  return new Promise(fim => {
    let ov = document.getElementById('temp-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
    const sair = v => { ov.classList.remove('open'); fim(v); };
    ov.innerHTML = `<div class="temp-modal" style="width:min(94vw,460px)"><div class="temp-mh"><h3><i class="fas fa-trash temp-ic-red"></i> Excluir qual turno?</h3><button class="temp-x" data-v="">&times;</button>
      <div class="temp-mh-row">${_tEsc(alvo)}</div></div>
      <div class="temp-mf"><button class="temp-btn" data-v="">Cancelar</button><div class="temp-sp"></div><button class="temp-btn" data-v="manha">Manhã</button><button class="temp-btn" data-v="tarde">Tarde</button><button class="temp-btn" data-v="manha,tarde">Ambos</button></div></div>`;
    ov.onclick = ev => { const b = ev.target.closest('[data-v]'); if (b) sair(b.dataset.v ? b.dataset.v.split(',') : null); else if (ev.target === ov) sair(null); };
    ov.classList.add('open');
  });
}

// ── backup por planilha ────────────────────────────────────────
const TEMP_COLS = ['unidade', 'equipamento', 'ativo', 'data', 'turno', 'min', 'max', 'atual', 'responsavel', 'observacao', 'situacao'];
let _tMnemSel = null;   // Set de ids escolhidos em exportar/importar mnemônicos
// escolhe os mnemônicos (já marcado o selecionado na tela) e segue para período (exportar) ou arquivo (importar)
function tempEscolherMnemonicos(acao) {
  if (!_tCan(acao === 'importar' ? 'importarLeituras' : 'exportarLeituras')) { _tToast('Sem permissão.', 'error'); return; }
  document.querySelectorAll('#tab-temperatura .temp-pop.open').forEach(p => p.classList.remove('open'));
  const disp = _tUnidadesVisiveis().flatMap(u => _tEquipsDaUnidade(u.id));
  if (!disp.length) { _tToast('Nenhum mnemônico disponível.', 'info'); return; }
  const imp = acao === 'importar';
  _tPickerMnemonicos({ titulo: imp ? 'Importar mnemônicos' : 'Exportar mnemônicos',
    sub: imp ? 'Só as linhas dos mnemônicos marcados serão importadas. Use a planilha exportada como modelo.' : 'Marque os mnemônicos que entram na planilha.',
    okTxt: imp ? 'Escolher planilha' : 'Continuar', disponiveis: disp, selecionados: tempState.equipSel ? [tempState.equipSel] : null,
    onSalvar(lista) {
      _tMnemSel = new Set(lista.length ? lista : disp.map(e => e.id));
      if (!imp) { setTimeout(() => tempEscolherPeriodo('mnemonicos'), 0); return; }   // depois que o seletor fechar
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xls';
      inp.onchange = () => tempImportar(inp).catch(err => { console.error('[temperatura] importar:', err); _tToast('Não foi possível ler a planilha.', 'error'); });
      inp.click();
    } });
}
// escolha do período antes de exportar: mês selecionado ou ano inteiro
function tempEscolherPeriodo(modo) {
  document.querySelectorAll('#tab-temperatura .temp-pop.open').forEach(p => p.classList.remove('open'));
  let ov = document.getElementById('temp-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
  ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('open'); };
  const alvo = modo === 'mnemonicos' ? `${_tMnemSel.size} mnemônico(s)` : modo === 'todas' ? 'Unidades visíveis' : _tNomeUnidade(tempState.unidadeId);
  ov.innerHTML = `<div class="temp-modal temp-per">
    <div class="temp-eqm-h"><span class="temp-eqm-ic"><i class="fas fa-file-export"></i></span>
      <div><h3>Exportar leituras</h3><small>${_tEsc(alvo)}</small></div><button class="temp-x" onclick="document.getElementById('temp-ov').classList.remove('open')">&times;</button></div>
    <div class="temp-per-op">
      <button onclick="tempExportar('${modo}','mes')"><i class="fas fa-calendar-day"></i><b>Mês</b><small>${TEMP_MESES[tempState.mes]} / ${tempState.ano}</small></button>
      <button onclick="tempExportar('${modo}','ano')"><i class="fas fa-calendar"></i><b>Ano</b><small>Janeiro a dezembro de ${tempState.ano}</small></button>
    </div></div>`;
  ov.classList.add('open');
}
async function tempExportar(modo, periodo = 'mes') {
  document.getElementById('temp-ov')?.classList.remove('open');
  if (!_tCan('exportarLeituras')) { _tToast('Sem permissão para exportar leituras.', 'error'); return; }
  document.querySelectorAll('#tab-temperatura .temp-pop.open').forEach(p => p.classList.remove('open'));
  try { await _tXlsx(); } catch (e) { _tToast(e.message, 'error'); return; }
  const wb = XLSX.utils.book_new();
  const ids = modo === 'mnemonicos' ? _tMnemSel : null;   // null = todos da unidade
  const unids = ids ? _tUnidadesVisiveis().filter(u => _tEquipsDaUnidade(u.id).some(e => ids.has(e.id)))
    : modo === 'todas' ? _tUnidadesVisiveis() : _tUnidadesVisiveis().filter(u => u.id === tempState.unidadeId);
  const L = [], E = [];
  const ymSel = `${tempState.ano}-${String(tempState.mes + 1).padStart(2, '0')}`;
  const noPeriodo = (ym) => periodo === 'ano' ? ym.startsWith(tempState.ano + '-') : ym === ymSel;
  {
    _tToast('Gerando planilha…', 'info');
    for (const u of unids) {
      let tudo;
      try { tudo = (await dbLerT(`${TEMP_RAIZ}/leituras/${u.id}`, 60000)) || {}; } catch (err) { _tToast(`Exportação cancelada: falha ao ler ${u.nome}.`, 'error'); return; }
      Object.entries(tudo).filter(([ym]) => noPeriodo(ym)).forEach(([, mes]) => Object.values(mes || {}).forEach(l => {
        if ((ids && !ids.has(l.equipId)) || !_tEquipLiberado({ id: l.equipId })) return;
        const e = tempState.equipamentos[l.equipId];
        L.push([u.nome, e?.codigo || l.equipId, e?.ativoId ? (_tAtivo(e.ativoId)?.codigo || '') : '', l.data, l.turno, l.min, l.max, l.atual, l.nome || l.login || '', l.justificativa || '', l.abono ? 'sem leitura: ' + (TEMP_ABONOS[l.abono] || l.abono) : '']);
      }));
      Object.values(tempState.equipamentos).filter(e => e.unidadeId === u.id && _tEquipLiberado(e) && (!ids || ids.has(e.id))).forEach(e =>
        E.push([u.nome, e.codigo, e.ativoId ? (_tAtivo(e.ativoId)?.codigo || '') : '', e.tipo || '', e.legenda || '', e.min, e.max, e.ativo === false ? 'arquivado' : 'ativo']));
    }
    L.sort((a, b) => String(a[0]).localeCompare(b[0]) || String(a[3]).localeCompare(b[3]) || String(a[1]).localeCompare(b[1]) || String(a[4]).localeCompare(b[4]));
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([TEMP_COLS, ...L]), 'Leituras');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['unidade', 'equipamento', 'ativo', 'tipo', 'legenda', 'min', 'max', 'status'], ...E]), 'Equipamentos');
  const fer = tempState.feriados || {};
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['data', 'descricao', 'repete'],
    ...Object.entries(fer.fixos || {}).map(([k, v]) => [k, v?.nome || '', 'todo ano']),
    ...Object.entries(fer.datas || {}).map(([k, v]) => [k, v?.nome || '', 'só no ano'])]), 'Feriados');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Campo', 'Regra'], ['unidade', 'nome da unidade como aparece no filtro'], ['equipamento', 'código cadastrado na unidade'],
    ['data', 'AAAA-MM-DD'], ['turno', 'manha ou tarde'], ['min / max / atual', 'número (ponto ou vírgula); atual obrigatório (exceto sem leitura); mín ≤ atual ≤ máx'],
    ['observacao', 'opcional; obrigatória em "sem leitura" (exceto limpeza)'], ['situacao', '"sem leitura: motivo" quando atual vazio'], ['chave', 'unidade + equipamento + data + turno (conflito = já existe)'],
    ['Feriados', 'só informativo: feriados são editados no portal (Administração › Feriados)']]), 'Instruções');
  const alvoNome = ids?.size === 1 ? String(tempState.equipamentos[[...ids][0]]?.codigo || 'mnemonico').replace(/[^\w-]+/g, '_') : ids ? 'mnemonicos' : null;
  const nome = `temperatura-${alvoNome ? alvoNome : modo === 'todas' ? 'unidades' : (unids[0]?.sigla || 'unidade')}-${periodo === 'ano' ? tempState.ano : ymSel}.xlsx`;
  XLSX.writeFile(wb, nome);
}

let _tImport = null;
async function tempImportar(inp) {
  const f = inp.files?.[0]; if (!f) return;
  const ids = _tMnemSel;   // mnemônicos marcados no seletor
  if (!_tCan('importarLeituras')) { _tToast('Sem permissão para importar leituras.', 'error'); return; }
  try { await _tXlsx(); } catch (e) { _tToast(e.message, 'error'); return; }
  const buf = await f.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const ws = wb.Sheets['Leituras'] || wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });   // raw: números e datas sem perda pela formatação
  const vistos = new Set();
  const ag = _tAgora(), hoje = _tIso(ag.getFullYear(), ag.getMonth(), ag.getDate());
  const vis = _tUnidadesVisiveis();
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const cache = {};
  const linhas = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const u = vis.find(x => norm(x.nome) === norm(r.unidade) || norm(x.sigla) === norm(r.unidade));
    const cand = u ? Object.values(tempState.equipamentos).filter(x => x && x.unidadeId === u.id && norm(x.codigo) === norm(r.equipamento)) : [];
    const e = cand.find(x => !ids || ids.has(x.id)) || cand[0];
    let data = String(r.data || '').trim();
    if (typeof r.data === 'number') { const p = XLSX.SSF.parse_date_code(r.data); if (p) data = _tIso(p.y, p.m - 1, p.d); }   // célula de data do Excel
    const br = data.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (br) data = `${br[3]}-${br[2]}-${br[1]}`;
    const turno = norm(r.turno).replace('manhã', 'manha');
    const mn = _tNum(r.min), mx = _tNum(r.max), at = _tNum(r.atual), just = String(r.observacao || r.justificativa || '').trim().slice(0, 300);
    const sit = norm(r.situacao).replace(/^sem leitura:\s*/, '');
    const abono = at == null && sit ? Object.keys(TEMP_ABONOS).find(k => k === sit || norm(TEMP_ABONOS[k]) === sit) || 'outro' : null;
    let st = 'nova', msg = 'Nova';
    if (!u) { st = 'erro'; msg = 'Unidade não encontrada ou sem acesso'; }
    else if (!e) { st = 'erro'; msg = 'Equipamento não encontrado na unidade'; }
    else if (ids && !ids.has(e.id)) { st = 'fora'; msg = 'Mnemônico não selecionado'; }
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(Date.parse(data)) || new Date(data).toISOString().slice(0, 10) !== data) { st = 'erro'; msg = 'Data inválida'; }
    else if (data > hoje) { st = 'erro'; msg = 'Data futura'; }
    else if (!['manha', 'tarde'].includes(turno)) { st = 'erro'; msg = 'Turno inválido'; }
    else if (at == null && !abono) { st = 'erro'; msg = 'Atual vazio'; }
    else if (abono && abono !== 'limpeza' && just.length < 3) { st = 'erro'; msg = 'Sem leitura: falta observação'; }
    else if (!abono && ((mn != null && mn > at) || (mx != null && mx < at))) { st = 'erro'; msg = 'Mín/Máx incoerente'; }
    else if (vistos.has(_tChave(e.id, data, turno) + data)) { st = 'erro'; msg = 'Linha repetida na planilha'; }
    else {
      vistos.add(_tChave(e.id, data, turno) + data);
      const k = `${u.id}/${data.slice(0, 7)}`;
      if (!(k in cache)) { try { cache[k] = (await dbLerT(`${TEMP_RAIZ}/leituras/${k}`)) || {}; } catch (err) { _tToast(_T_ERRO_LER, 'error'); return; } }
      const a = cache[k][_tChave(e.id, data, turno)];
      if (a) {
        const igual = (a.atual ?? null) === at && (a.abono || null) === abono && (abono || ((a.min ?? null) === mn && (a.max ?? null) === mx)) && (!just || just === (a.justificativa || ''));
        st = igual ? 'igual' : 'conf'; msg = igual ? 'Sem alteração' : 'Já existe (conflito)';
      }
    }
    linhas.push({ n: i + 2, r, u, e, data, turno, mn, mx, at, abono, just, st, msg, ant: st === 'conf' ? cache[`${u.id}/${data.slice(0, 7)}`][_tChave(e.id, data, turno)] : null });
  }
  _tImport = { linhas, sobrescrever: false, arquivo: f.name };
  _tDesenharImport();
}
function _tDesenharImport() {
  const { linhas, sobrescrever, arquivo } = _tImport;
  const c = (s) => linhas.filter(l => l.st === s).length;
  let ov = document.getElementById('temp-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
  ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('open'); };
  const cls = { nova: 'ok', conf: 'meio', erro: 'pend', igual: 'rot', fora: 'rot' };
  ov.innerHTML = `<div class="temp-modal"><div class="temp-mh"><h3><i class="fas fa-file-import temp-ic-cy"></i> Importar planilha — prévia</h3><button class="temp-x" onclick="document.getElementById('temp-ov').classList.remove('open')">&times;</button>
    <div class="temp-mh-row"><span><i class="fas fa-file-excel"></i> ${_tEsc(arquivo)}</span><span class="temp-ic-grn"><i class="fas fa-circle-check"></i> ${c('nova')} novas</span>
      <span class="temp-ic-amb"><i class="fas fa-code-merge"></i> ${c('conf')} conflitos</span><span class="temp-ic-red"><i class="fas fa-circle-xmark"></i> ${c('erro')} com erro</span>${c('igual') + c('fora') ? `<span class="temp-fx">${c('igual')} sem alteração · ${c('fora')} não selecionadas</span>` : ''}</div>
    <div class="temp-mh-row"><label>Conflito <span class="temp-seg"><button type="button" class="${sobrescrever ? '' : 'on'}" onclick="_tImport.sobrescrever=false;_tDesenharImport()">Manter atual</button><button type="button" class="${sobrescrever ? 'on' : ''}" onclick="_tImport.sobrescrever=true;_tDesenharImport()">Sobrescrever</button></span></label></div></div>
    <div class="temp-mb"><table><thead><tr><th>Linha</th><th>Unidade</th><th>Equip.</th><th>Data</th><th>Turno</th><th>Mín</th><th>Máx</th><th>Atual</th><th>Status</th></tr></thead><tbody>
    ${linhas.map(l => `<tr><td>${l.n}</td><td>${_tEsc(l.r.unidade)}</td><td>${_tEsc(l.r.equipamento)}</td><td>${_tEsc(l.data)}</td><td>${_tEsc(l.r.turno)}</td><td>${_tFmt(l.mn)}</td><td>${_tFmt(l.mx)}</td><td>${_tFmt(l.at)}</td><td><span class="temp-st ${cls[l.st]}">${_tEsc(l.msg)}</span></td></tr>`).join('') || '<tr><td colspan="9">Planilha vazia ou sem aba Leituras.</td></tr>'}
    </tbody></table></div>
    <div class="temp-mf"><span class="temp-msg">Linhas com erro são ignoradas. Nada grava até confirmar.</span><div class="temp-sp"></div>
      <button class="temp-btn" onclick="document.getElementById('temp-ov').classList.remove('open')">Cancelar</button>
      <button class="temp-btn pri" onclick="tempConfirmarImport()"><i class="fas fa-check"></i>Importar ${c('nova') + (sobrescrever ? c('conf') : 0)} linha(s)</button></div></div>`;
  ov.classList.add('open');
}
async function tempConfirmarImport() {
  if (!_tCan('importarLeituras')) { _tToast('Sem permissão para importar leituras.', 'error'); return; }
  const { linhas, sobrescrever } = _tImport;
  const up = {};
  linhas.filter(l => l.st === 'nova' || (sobrescrever && l.st === 'conf')).forEach(l => {
    up[`${TEMP_RAIZ}/leituras/${l.u.id}/${l.data.slice(0, 7)}/${_tChave(l.e.id, l.data, l.turno)}`] = {
      equipId: l.e.id, data: l.data, turno: l.turno, min: l.abono ? null : l.mn, max: l.abono ? null : l.mx, atual: l.at, abono: l.abono || null, justificativa: l.just || l.ant?.justificativa || null,
      // sobrescrever mantém ocorrência, autor e data originais
      ocorrenciaId: l.ant?.ocorrenciaId || null, loginOriginal: l.ant?.loginOriginal || null,
      login: l.ant?.login || _tLogin(), nome: l.ant?.nome || String(l.r.responsavel || '').trim() || currentSession?.nomeCompleto || '',
      gravadoEm: l.ant?.gravadoEm || dbServerTs(), importado: true,
      // sobrescrever exige editadoPor = quem grava (regra do banco)
      ...(l.st === 'conf' ? { editadoPor: _tLogin(), editadoEm: dbServerTs() } : {}) };
  });
  if (!Object.keys(up).length) { _tToast('Nada para importar.', 'info'); return; }
  const ok = await dbUpdateT(up);
  _tToast(ok ? `${Object.keys(up).length} leitura(s) importada(s).` : 'Erro ao importar.', ok ? 'success' : 'error');
  if (ok) document.getElementById('temp-ov')?.classList.remove('open');
}

// ── configurações (equipamentos e liberação entre unidades) ─────
let _tCfgEdit = null;
// ── filtros da lista de equipamentos (unidade, tipo, categoria) — opções em cascata ──
const _tEqf = { un: '', tipo: '', cat: '' };
const _tEqfVal = { un: e => _tNomeUnidade(e.unidadeId), tipo: e => e.tipo || '', cat: e => e.obrigatorio === false ? 'Transporte' : 'Fixo' };
function _tEqfPassa(e, ignora) { return Object.keys(_tEqf).every(k => k === ignora || !_tEqf[k] || _tEqfVal[k](e) === _tEqf[k]); }
function _tEqfOpcoes(k) { return [...new Set(Object.values(tempState.equipamentos).filter(e => _tEqfPassa(e, k)).map(_tEqfVal[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })); }
function _tEqfPills() {
  const defs = [['un', 'Unidade', 'fa-building'], ['tipo', 'Tipo', 'fa-snowflake'], ['cat', 'Categoria', 'fa-truck']];
  return defs.map(([k, lb, ic]) => `<button type="button" class="uf-pill ${_tEqf[k] ? 'on' : ''}" onclick="tempEqfAbrir('${k}', this)"><i class="fas ${ic}"></i> ${lb}: <b>${_tEsc(_tEqf[k] || 'Todos')}</b> <i class="fas fa-chevron-down"></i></button>`).join('')
    + (_tEqf.un || _tEqf.tipo || _tEqf.cat ? `<button type="button" class="uf-limpar" onclick="tempEqfLimpar()"><i class="fas fa-xmark"></i> Limpar</button>` : '');
}
function tempEqfAbrir(k, btn) {
  document.querySelector('.uf-pop')?.remove();
  const sem = v => String(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pop = document.createElement('div'); pop.className = 'uf-pop';
  pop.innerHTML = `<input type="text" placeholder="Filtrar...">` + `<div class="uf-pop-l">${['', ..._tEqfOpcoes(k)].map(o => `<div class="uf-op ${_tEqf[k] === o ? 'sel' : ''}" data-v="${_tEsc(o)}">${o ? _tEsc(o) : 'Todos'}${_tEqf[k] === o ? ' <i class="fas fa-check"></i>' : ''}</div>`).join('')}</div>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = (r.bottom + 6) + 'px';
  const inp = pop.querySelector('input'); inp.focus();
  inp.oninput = () => pop.querySelectorAll('.uf-op').forEach(d => d.style.display = !d.dataset.v || sem(d.dataset.v).includes(sem(inp.value)) ? '' : 'none');
  pop.querySelectorAll('.uf-op').forEach(d => d.onclick = () => { _tEqf[k] = d.dataset.v; fechar(); tempRenderConfig(true); });
  const fora = ev => { if (!pop.contains(ev.target) && !btn.contains(ev.target)) fechar(); };
  function fechar() { pop.remove(); document.removeEventListener('mousedown', fora); }
  setTimeout(() => document.addEventListener('mousedown', fora), 0);
}
function tempEqfLimpar() { Object.assign(_tEqf, { un: '', tipo: '', cat: '' }); tempRenderConfig(true); }
// ids de equipamentos com alguma leitura (qualquer mês); null = ainda carregando → lixeira oculta
// Só decide se o ícone da lixeira aparece (a exclusão confere tudo de novo no banco, tempExcluirEquip).
// Antes relia TODAS as leituras (~2,9 MB) a cada evento com o painel aberto; agora reaproveita
// por 10 min enquanto o conjunto de unidades não muda.
let _tSemDados = null, _tSemDadosVez = 0, _tSemDadosChave = '', _tSemDadosEm = 0, _tSemDadosLendo = '';
async function _tCarregarComDados() {
  const uns = [...new Set(Object.values(tempState.equipamentos).map(e => e.unidadeId).filter(Boolean))];
  const chave = uns.slice().sort().join(',');
  if (_tSemDados && chave === _tSemDadosChave && Date.now() - _tSemDadosEm < 10 * 60 * 1000) return;
  if (_tSemDadosLendo === chave) return;   // mesma leitura já em andamento
  _tSemDadosLendo = chave;
  const vez = ++_tSemDadosVez, s = new Set();
  try {
    await Promise.all(uns.map(async u => { const m = (await dbLerT(`${TEMP_RAIZ}/leituras/${u}`)) || {};
      Object.values(m).forEach(x => Object.values(x || {}).forEach(l => l?.equipId && s.add(l.equipId))); }));
  } catch (err) { if (vez === _tSemDadosVez) { _tSemDados = null; _tSemDadosLendo = ''; } return; }   // sem certeza → lixeira oculta
  if (vez !== _tSemDadosVez) return;
  _tSemDados = s; _tSemDadosChave = chave; _tSemDadosEm = Date.now(); _tSemDadosLendo = '';
  if (document.getElementById('cpanel-temperatura')?.classList.contains('active')) tempRenderConfig(true);
}
function tempRenderConfig(interno) {
  tempIniciar();
  if (!interno) _tCarregarComDados();
  const el = document.getElementById('cpanel-temperatura-body'); if (!el) return;
  if (!_tCan('configurarTemperatura')) { el.innerHTML = '<p class="temp-fx">Sem permissão.</p>'; return; }
  const unids = _tTodasUnidades();
  const eqs = Object.values(tempState.equipamentos).filter(e => _tEqfPassa(e)).sort((a, b) => _tNomeUnidade(a.unidadeId).localeCompare(_tNomeUnidade(b.unidadeId)) || String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true }));
  el.innerHTML = (window.tempBackup ? tempBackup.cardHtml() : '') + `
  <div class="temp-cfg-card"><h4><i class="fas fa-list"></i> Equipamentos <small>${eqs.length}</small><span class="uf-pops temp-eqf">${_tEqfPills()}</span><span class="temp-sp"></span><button class="temp-btn" onclick="tempVerAcessos()"><i class="fas fa-user-shield"></i>Ver acessos</button><button class="temp-btn pri" onclick="tempAbrirEquip()"><i class="fas fa-plus"></i>Novo equipamento</button></h4>
    <div class="temp-tw"><table><thead><tr><th>Unidade</th><th>Código</th><th>Tipo</th><th>Legenda</th><th>Faixa</th><th>Vínculo</th><th>Status</th><th></th></tr></thead><tbody>
    ${eqs.map(e => { return `<tr class="${e.ativo === false ? 'temp-arq' : ''}"><td>${_tEsc(_tNomeUnidade(e.unidadeId))}</td><td><b>${_tEsc(e.codigo)}</b></td><td>${_tEsc(e.tipo || '')}</td><td>${_tEsc(e.legenda || '')}</td>
      <td>${_tFmt(e.min)} ~ ${_tFmt(e.max)}</td><td>${_tTagVinculo(e)}</td><td><span class="temp-pill ${e.ativo === false ? 'off' : 'ok'}">${e.ativo === false ? 'Arquivado' : 'Ativo'}</span>${e.obrigatorio === false ? ' <span class="temp-pill tr"><i class="fas fa-truck"></i> Transporte</span>' : ''}</td>
      <td class="temp-act"><i class="fas fa-pen" title="Editar" onclick="tempAbrirEquip('${e.id}')"></i><i class="fas ${e.ativo === false ? 'fa-box-open' : 'fa-box-archive'}" title="${e.ativo === false ? 'Reativar' : 'Arquivar'}" onclick="tempArquivarEquip('${e.id}')"></i>${_tSemDados && !_tSemDados.has(e.id) ? `<i class="fas fa-trash" title="Excluir (sem leituras)" onclick="tempExcluirEquip('${e.id}')"></i>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="miss">Nenhum equipamento.</td></tr>'}
    </tbody></table></div></div>`;
}
// ── janela "Ver acessos": quem vê cada unidade (índice recalculado sozinho ao salvar grupos/usuários) ──
function tempVerAcessos() {
  document.getElementById('temp-acs')?.remove();
  const total = _tTodasUnidades().length, lista = _tListaAcessos();
  const ini = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const linha = a => {
    const todas = a.unidades.length && a.unidades.length >= total;
    const uns = todas ? '<span class="temp-acs-all"><i class="fas fa-globe"></i> Todas as unidades</span>'
      : a.unidades.length ? a.unidades.map(id => `<span class="temp-tag">${_tEsc(_tNomeUnidade(id))}</span>`).join('') : '<span class="temp-acs-rh"><i class="fas fa-house-user"></i> Só a unidade do perfil</span>';
    const busca = (a.nome + ' ' + a.login + ' ' + a.grupo).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return `<div class="temp-acs-it" data-q="${_tEsc(busca)}"><span class="temp-acs-av">${_tEsc(ini(a.nome))}</span>
      <div class="temp-acs-who"><b>${_tEsc(a.nome)}</b><small>@${_tEsc(a.login)} · ${_tEsc(a.grupo || 'sem grupo')}</small></div>
      <div class="temp-acs-un">${uns}</div>
      <div class="temp-acs-mn" title="Mnemônicos"><i class="fas fa-temperature-half"></i> ${a.equips == null ? 'todos' : a.equips}</div></div>`;
  };
  const ov = document.createElement('div'); ov.id = 'temp-acs'; ov.className = 'temp-ov open';
  ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.innerHTML = `<div class="temp-modal temp-acs-m"><div class="temp-mh"><i class="fas fa-user-shield"></i><div><b>Quem vê cada unidade</b><small>Permissão "Ver todas unidades" do grupo · sem ela, só a unidade do perfil (RH). Atualiza sozinho.</small></div><span class="temp-sp"></span><button class="temp-x" onclick="document.getElementById('temp-acs').remove()">&times;</button></div>
    <div class="temp-acs-bar"><label class="temp-busca"><i class="fas fa-magnifying-glass"></i><input type="search" placeholder="Buscar usuário, login ou grupo…" oninput="tempAcsFiltrar(this.value)" autocomplete="off"></label><span class="temp-fx" id="temp-acs-n">${lista.length} usuário(s)</span></div>
    <div class="temp-acs-l">${lista.map(linha).join('') || '<p class="temp-fx" style="padding:20px">Nenhum usuário vinculado ao portal.</p>'}</div></div>`;
  document.body.appendChild(ov);
  setTimeout(() => ov.querySelector('input')?.focus(), 30);
}
function tempAcsFiltrar(q) {
  q = String(q).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); let n = 0;
  document.querySelectorAll('#temp-acs .temp-acs-it').forEach(el => { const ok = !q || el.dataset.q.includes(q); el.hidden = !ok; if (ok) n++; });
  const c = document.getElementById('temp-acs-n'); if (c) c.textContent = `${n} usuário(s)`;
}
function tempAbrirEquip(id) {
  if (!_tCan('configurarTemperatura')) return;
  _tCfgEdit = id && tempState.equipamentos[id] ? id : null;
  const unids = _tTodasUnidades();
  const ed = _tCfgEdit ? tempState.equipamentos[_tCfgEdit] : {};
  const unForm = ed.unidadeId || tempState.unidadeId || unids[0]?.id || '';
  let ov = document.getElementById('temp-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
  ov.onclick = (e) => { if (e.target === ov) tempFecharEquip(); };
  ov.innerHTML = `<div class="temp-modal temp-eqm">
    <div class="temp-eqm-h"><span class="temp-eqm-ic"><i class="fas ${_tCfgEdit ? 'fa-pen' : 'fa-temperature-half'}"></i></span>
      <div><h3>${_tCfgEdit ? 'Editar equipamento' : 'Novo equipamento'}</h3><small>${_tCfgEdit ? _tEsc(ed.codigo + ' · ' + _tNomeUnidade(ed.unidadeId)) : 'Cadastre um ponto de controle de temperatura'}</small></div>
      <button class="temp-x" onclick="tempFecharEquip()">&times;</button></div>
    <div class="temp-mb temp-cfg-form2">
      <div class="temp-cfg-sec"><span class="temp-cfg-st"><i class="fas fa-tag"></i> Identificação</span>
        <div class="temp-cfg-row">
          <label>Unidade<select id="temp-c-un">${unids.map(u => `<option value="${u.id}" ${u.id === unForm ? 'selected' : ''}>${_tEsc(u.nome || u.sigla)}</option>`).join('')}</select></label>
          <label>Código<input id="temp-c-cod" maxlength="30" value="${_tEsc(ed.codigo || '')}" placeholder="GEL-01"></label>
          <label>Tipo<input id="temp-c-tipo" maxlength="40" value="${_tEsc(ed.tipo || '')}" placeholder="Geladeira" list="temp-tipos"></label>
          <datalist id="temp-tipos">${['Geladeira', 'Freezer', 'Congelador', 'Ambiente', 'Estufa', 'Banho-maria', 'Caixa de transporte'].map(t => `<option value="${t}">`).join('')}</datalist>
          <label class="temp-cfg-grow">Legenda<input id="temp-c-leg" maxlength="80" value="${_tEsc(ed.legenda || '')}" placeholder="Vacinas sala 2"></label>
        </div></div>
      <div class="temp-cfg-sec"><span class="temp-cfg-st"><i class="fas fa-temperature-half"></i> Faixa aceitável</span>
        <div class="temp-cfg-row">
          <label class="temp-cfg-num"><span><i class="fas fa-arrow-down temp-ic-cy"></i> Mín</span><div class="temp-in-un"><input id="temp-c-min" inputmode="decimal" value="${ed.min ?? ''}" placeholder="2,0"><em>ºC</em></div></label>
          <label class="temp-cfg-num"><span><i class="fas fa-arrow-up temp-ic-red"></i> Máx</span><div class="temp-in-un"><input id="temp-c-max" inputmode="decimal" value="${ed.max ?? ''}" placeholder="8,0"><em>ºC</em></div></label>
          <label class="temp-sw-card" title="Caixa de transporte: preenchida sob rotina, sem pendência nem aviso">
            <input type="checkbox" id="temp-c-transp" ${ed.obrigatorio === false ? 'checked' : ''}><span class="temp-sw"></span>
            <span class="temp-sw-tx"><b><i class="fas fa-truck"></i> Transporte</b><small>Sob rotina — sem pendência nem aviso</small></span></label>
        </div></div>
      <div class="temp-cfg-sec"><span class="temp-cfg-st"><i class="fas fa-triangle-exclamation"></i> Limite crítico (desvio padrão)</span>
        <div class="temp-cfg-row">
          <label class="temp-cfg-num"><span>Atual (DP)</span><div class="temp-in-un"><input id="temp-c-dpa" inputmode="decimal" value="${Number(_tDp(ed, T_K_ATUAL)).toFixed(1).replace('.', ',')}" placeholder="2,0"><em>DP</em></div></label>
          <label class="temp-cfg-num"><span>Mín/Máx (DP)</span><div class="temp-in-un"><input id="temp-c-dpe" inputmode="decimal" value="${Number(_tDp(ed, T_K_EXTREMO)).toFixed(1).replace('.', ',')}" placeholder="3,0"><em>DP</em></div></label>
          <div class="temp-dp-prev" id="temp-c-dpprev"></div>
        </div></div>
      <div class="temp-cfg-sec"><span class="temp-cfg-st"><i class="fas fa-link"></i> Vínculo</span>
        <div class="temp-cfg-row">
          <input type="hidden" id="temp-c-ativo" value="${ed.ativoId ? 'a:' + _tEsc(ed.ativoId) : ed.ambienteId ? 'm:' + _tEsc(ed.ambienteId) : ''}">
          <button type="button" class="temp-vinc-btn" id="temp-c-vinc" onclick="tempAbrirVinculo(this)">${_tVincBtnHtml(ed.ativoId ? 'a:' + ed.ativoId : ed.ambienteId ? 'm:' + ed.ambienteId : '')}</button>
</div>
        </div>
    </div>
    <div class="temp-mf"><span class="temp-msg"><i class="fas fa-circle-info"></i> Faixa usada para destacar leituras fora do limite.</span><div class="temp-sp"></div>
      <button class="temp-btn" onclick="tempFecharEquip()">Cancelar</button>
      <button class="temp-btn pri temp-btn-lg" onclick="tempSalvarEquip()"><i class="fas fa-check"></i>${_tCfgEdit ? 'Salvar alterações' : 'Adicionar equipamento'}</button></div></div>`;
  ov.classList.add('open');
  // DP: só dígitos + 1 casa decimal; ao sair do campo completa com ",0"
  ['temp-c-dpa', 'temp-c-dpe'].forEach(i => {
    const inp = document.getElementById(i); if (!inp) return;
    inp.addEventListener('input', () => {
      const m = inp.value.replace('.', ',').replace(/[^\d,]/g, '').match(/^(\d*)(,?)(\d?)/);
      const v = m[1] + m[2] + m[3]; if (v !== inp.value) inp.value = v;
    });
    inp.addEventListener('blur', () => {
      const v = inp.value.replace(/,$/, ''); if (!v) return;
      inp.value = /,/.test(v) ? (v.startsWith(',') ? '0' + v : v) : v + ',0'; _tDpPrev();
    });
  });
  ['temp-c-min', 'temp-c-max', 'temp-c-dpa', 'temp-c-dpe'].forEach(i => document.getElementById(i)?.addEventListener('input', _tDpPrev));
  _tDpPrev();
  setTimeout(() => document.getElementById(_tCfgEdit ? 'temp-c-leg' : 'temp-c-cod')?.focus(), 30);
}
// desvio: número > 0 com no máximo 1 casa decimal
function _tDpLer(id) { const t = (document.getElementById(id)?.value || '').trim(); if (!/^\d+([.,]\d)?$/.test(t)) return null; const v = _tNum(t); return v > 0 ? v : null; }
function _tDpPrev() {
  const el = document.getElementById('temp-c-dpprev'); if (!el) return;
  const g = (id) => _tNum(document.getElementById(id)?.value || ''), mn = g('temp-c-min'), mx = g('temp-c-max');
  const ka = _tDpLer('temp-c-dpa'), ke = _tDpLer('temp-c-dpe');
  if (mn == null || mx == null || mn >= mx) { el.innerHTML = '<span class="temp-fx">Informe a faixa para ver os limites.</span>'; return; }
  const dp = (mx - mn) / 2, f = (k) => { const l = _tLimCritK(mn, mx, k); return l ? `<span class="temp-dp-lim">&lt; ${_tFmt(l[0])} ºC</span><span class="temp-dp-ou">ou</span><span class="temp-dp-lim">&gt; ${_tFmt(l[1])} ºC</span>` : '<span class="temp-ic-red">valor inválido (ex.: 2,5)</span>'; };
  el.innerHTML = `<div class="temp-dp-l"><span><i class="fas fa-temperature-half"></i> Atual</span>${f(ka)}</div>
    <div class="temp-dp-l"><span><i class="fas fa-arrows-up-down"></i> Mín/Máx</span>${f(ke)}</div>
    <small class="temp-dp-ft">1 DP = ${_tFmt(dp)} ºC · média ${_tFmt((mn + mx) / 2)} ºC</small>`;
}
function tempFecharEquip() { document.getElementById('temp-vinc-pop')?.remove(); document.getElementById('temp-ov')?.classList.remove('open'); _tCfgEdit = null; }
// ── popover de vínculo (ativo ou sala) com busca e filtros ──
function _tVincOpcoes() {
  const out = [];
  const ats = (typeof state !== 'undefined' ? state.ativos : []) || [];
  ats.filter(a => a && a.id).forEach(a => {
    const st = typeof _orgSetorDoAtivo === 'function' ? _orgSetorDoAtivo(a) : null;
    out.push({ v: 'a:' + a.id, tipo: 'ativo', nome: a.nome || '', cod: a.codigo || '', cat: a.categoria || '', setorId: st?.id || '', setor: st?.nome || a.setor || '', un: st?.unidadeId || '' });
  });
  const og = typeof orgState !== 'undefined' ? orgState : {};
  Object.values(og.ambientes || {}).filter(a => a && a.ativo !== false).forEach(a => {
    const st = a.setorId && og.setores?.[a.setorId];
    out.push({ v: 'm:' + a.id, tipo: 'ambiente', nome: a.nome || '', cod: '', cat: 'Sala / ambiente', setorId: st?.id || '', setor: st?.nome || '', un: a.unidadeId || st?.unidadeId || '' });
  });
  return out;
}
function _tVincBtnHtml(v) {
  const o = v && _tVincOpcoes().find(x => x.v === v);
  if (!o) return '<span class="temp-vinc-ic none"><i class="fas fa-link-slash"></i></span><span class="temp-vinc-tx"><b>Sem vínculo</b><small>Clique para escolher um ativo ou sala</small></span><i class="fas fa-chevron-down temp-vinc-car"></i>';
  return `<span class="temp-vinc-ic ${o.tipo}"><i class="fas ${o.tipo === 'ativo' ? 'fa-box' : 'fa-door-open'}"></i></span><span class="temp-vinc-tx"><b>${_tEsc((o.cod ? o.cod + ' · ' : '') + o.nome)}</b><small>${_tEsc([o.tipo === 'ativo' ? 'Ativo' : 'Sala', o.tipo === 'ativo' ? o.cat : '', o.setor].filter(Boolean).join(' · '))}</small></span><i class="fas fa-chevron-down temp-vinc-car"></i>`;
}
function tempAbrirVinculo(btn) {
  if (document.getElementById('temp-vinc-pop')) { document.getElementById('temp-vinc-pop').remove(); return; }
  const opcs = _tVincOpcoes();
  const unOrg = _tOrgDaUnidadeRh(document.getElementById('temp-c-un').value) || '';
  const f = { q: '', tipo: '', un: unOrg, setor: '', cat: '' };
  const pop = document.createElement('div'); pop.id = 'temp-vinc-pop'; pop.className = 'temp-vinc-pop';
  const uns = Object.values((typeof orgState !== 'undefined' && orgState.unidades) || {}).filter(u => u && u.ativo !== false).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { numeric: true }));
  const cats = [...new Set(opcs.map(o => o.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  pop.innerHTML = `<div class="temp-vp-h"><label class="temp-busca"><i class="fas fa-magnifying-glass"></i><input type="search" id="temp-vp-q" placeholder="Buscar por nome, código, setor…" autocomplete="off"></label>
    <div class="temp-vp-chips" id="temp-vp-tipo"><button type="button" data-t="" class="on"><i class="fas fa-layer-group"></i> Todos</button><button type="button" data-t="ativo"><i class="fas fa-box"></i> Ativos</button><button type="button" data-t="ambiente"><i class="fas fa-door-open"></i> Salas</button></div>
    <div class="temp-vp-fs">
      <label title="Unidade"><i class="fas fa-building"></i><select id="temp-vp-un"><option value="">Todas as unidades</option>${uns.map(u => `<option value="${_tEsc(u.id)}" ${u.id === unOrg ? 'selected' : ''}>${_tEsc(u.nome)}</option>`).join('')}</select></label>
      <label title="Setor"><i class="fas fa-sitemap"></i><select id="temp-vp-setor"></select></label>
      <label title="Categoria"><i class="fas fa-shapes"></i><select id="temp-vp-cat"><option value="">Todas as categorias</option>${cats.map(c => `<option>${_tEsc(c)}</option>`).join('')}</select></label>
    </div></div>
    <div class="temp-vp-l" id="temp-vp-l"></div>
    <div class="temp-vp-f"><span class="temp-fx" id="temp-vp-n"></span><div class="temp-sp"></div><button type="button" class="temp-btn" data-v=""><i class="fas fa-link-slash"></i>Sem vínculo</button></div>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(), w = Math.min(580, window.innerWidth - 16);
  pop.style.width = w + 'px';
  pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
  if (window.innerHeight - r.bottom > 400 || r.top < 400) pop.style.top = (r.bottom + 6) + 'px';
  else pop.style.bottom = (window.innerHeight - r.top + 6) + 'px';
  const atual = document.getElementById('temp-c-ativo').value;
  const desenhar = () => {
    const nq = _tNormNome(f.q);
    const base = opcs.filter(o => (!f.tipo || o.tipo === f.tipo) && (!f.un || o.un === f.un));
    const setores = [...new Map(base.filter(o => o.setor).map(o => [o.setorId || o.setor, o.setor])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    if (f.setor && !setores.some(([k]) => k === f.setor)) f.setor = '';
    pop.querySelector('#temp-vp-setor').innerHTML = '<option value="">Todos os setores</option>' + setores.map(([k, n]) => `<option value="${_tEsc(k)}" ${k === f.setor ? 'selected' : ''}>${_tEsc(n)}</option>`).join('');
    const vis = base.filter(o => (!f.setor || (o.setorId || o.setor) === f.setor) && (!f.cat || o.cat === f.cat) && (!nq || _tNormNome([o.nome, o.cod, o.setor, o.cat].join(' ')).includes(nq)))
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || String(a.cod || a.nome).localeCompare(String(b.cod || b.nome), 'pt-BR', { numeric: true }));
    pop.querySelector('#temp-vp-l').innerHTML = vis.slice(0, 300).map(o => `<button type="button" class="temp-vp-it ${o.v === atual ? 'on' : ''}" data-v="${_tEsc(o.v)}"><span class="temp-vinc-ic ${o.tipo}"><i class="fas ${o.tipo === 'ativo' ? 'fa-box' : 'fa-door-open'}"></i></span>
      <span class="temp-vinc-tx"><b>${o.cod ? `<code>${_tEsc(o.cod)}</code> ` : ''}${_tEsc(o.nome)}</b><small>${_tEsc([o.setor, o.cat].filter(Boolean).join(' · ') || '—')}</small></span>${o.v === atual ? '<i class="fas fa-circle-check temp-ic-cy"></i>' : ''}</button>`).join('')
      || '<div class="temp-eq-vazio"><i class="fas fa-magnifying-glass"></i>Nada encontrado com esses filtros</div>';
    pop.querySelector('#temp-vp-n').textContent = vis.length > 300 ? `300 de ${vis.length} — refine a busca` : `${vis.length} resultado(s)`;
  };
  pop.querySelector('#temp-vp-q').oninput = (e) => { f.q = e.target.value; desenhar(); };
  pop.querySelector('#temp-vp-tipo').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; f.tipo = b.dataset.t; pop.querySelectorAll('#temp-vp-tipo button').forEach(x => x.classList.toggle('on', x === b)); desenhar(); };
  pop.querySelector('#temp-vp-un').onchange = (e) => { f.un = e.target.value; desenhar(); };
  pop.querySelector('#temp-vp-setor').onchange = (e) => { f.setor = e.target.value; desenhar(); };
  pop.querySelector('#temp-vp-cat').onchange = (e) => { f.cat = e.target.value; desenhar(); };
  const fora = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target)) fechar(); };
  const esc = (e) => { if (e.key === 'Escape') fechar(); };
  function fechar() { pop.remove(); document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', fechar, true); }
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    document.getElementById('temp-c-ativo').value = b.dataset.v;
    btn.innerHTML = _tVincBtnHtml(b.dataset.v);
    fechar();
  });
  setTimeout(() => { document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc); }, 0);
  pop.querySelector('#temp-vp-l').addEventListener('scroll', (e) => e.stopPropagation(), true);
  desenhar();
  pop.querySelector('#temp-vp-q').focus();
}
async function tempSalvarEquip() {
  const g = (id) => document.getElementById(id).value.trim();
  const unidadeId = g('temp-c-un'), codigo = g('temp-c-cod').toUpperCase(), min = _tNum(g('temp-c-min')), max = _tNum(g('temp-c-max'));
  if (!unidadeId || !codigo) { _tToast('Informe unidade e código.', 'error'); return; }
  if (min == null || max == null || min >= max) { _tToast('Faixa inválida: mín deve ser menor que máx.', 'error'); return; }
  const dpAtual = _tDpLer('temp-c-dpa'), dpExtremo = _tDpLer('temp-c-dpe');
  if (!dpAtual || !dpExtremo) { _tToast('Desvio padrão inválido: use número maior que zero com até 1 casa decimal (ex.: 2,5).', 'error'); return; }
  const id = _tCfgEdit || ('tq_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
  if (Object.values(tempState.equipamentos).some(e => e.id !== id && e.unidadeId === unidadeId && String(e.codigo).toUpperCase() === codigo)) { _tToast('Já existe esse código na unidade.', 'error'); return; }
  const ant = tempState.equipamentos[id] || {};
  if (ant.unidadeId && ant.unidadeId !== unidadeId) {   // leituras ficam guardadas por unidade: mudar esconderia o histórico
    let tem; try { tem = await _tEquipTemLeituras(id, [ant.unidadeId]); } catch (err) { _tToast(_T_ERRO_LER, 'error'); return; }
    if (tem) { _tToast(`${ant.codigo} tem leituras em ${_tNomeUnidade(ant.unidadeId)}. Arquive e cadastre um novo na outra unidade.`, 'error'); return; }
  }
  const reg = { id, unidadeId, codigo, tipo: g('temp-c-tipo'), legenda: g('temp-c-leg'), min, max, obrigatorio: !document.getElementById('temp-c-transp').checked,
    ativoId: g('temp-c-ativo').startsWith('a:') ? g('temp-c-ativo').slice(2) : null,
    ambienteId: g('temp-c-ativo').startsWith('m:') ? g('temp-c-ativo').slice(2) : null,
    dpAtual: dpAtual === T_DP_PADRAO.atual ? null : dpAtual, dpExtremo: dpExtremo === T_DP_PADRAO.extremo ? null : dpExtremo,   // null = padrão
    ...(ant.legado ? { legado: ant.legado } : {}),
    ativo: ant.ativo !== false, criadoEm: ant.criadoEm || dbServerTs(), atualizadoEm: dbServerTs(), atualizadoPor: _tLogin() };
  const ok = await dbUpdateT({ [`${TEMP_RAIZ}/equipamentos/${id}`]: reg });
  _tToast(ok ? 'Equipamento salvo.' : 'Erro ao salvar.', ok ? 'success' : 'error');
  if (ok) { tempFecharEquip(); tempRenderConfig(); }
}
async function _tEquipTemLeituras(id, unidades) {
  for (const u of unidades) {
    const meses = (await dbLerT(`${TEMP_RAIZ}/leituras/${u}`)) || {};
    if (Object.values(meses).some(m => Object.values(m || {}).some(l => l?.equipId === id))) return true;
  }
  return false;
}
async function tempExcluirEquip(id) {   // só equipamento sem nenhuma leitura; com dados, arquivar
  const e = tempState.equipamentos[id]; if (!e) return;
  let tem;   // confere todas as unidades visíveis (o equipamento pode ter mudado de unidade no passado)
  try { tem = await _tEquipTemLeituras(id, [...new Set([e.unidadeId, ..._tUnidadesVisiveis().map(u => u.id)])]); } catch (err) { _tToast(_T_ERRO_LER, 'error'); return; }
  if (tem) { _tToast(`${e.codigo} tem leituras registradas — use Arquivar.`, 'info'); return; }
  if (!await uiConfirmar({ tipo: 'perigo', titulo: 'Excluir equipamento?', mensagem: `${e.codigo} — ${e.legenda || e.tipo || ''}. Não tem leituras. Não dá para desfazer.`, confirmar: 'Excluir' })) return;
  const ok = await dbUpdateT({ [`${TEMP_RAIZ}/equipamentos/${id}`]: null });
  _tToast(ok ? 'Equipamento excluído.' : 'Erro ao excluir.', ok ? 'success' : 'error');
}
async function tempArquivarEquip(id) {
  const e = tempState.equipamentos[id]; if (!e) return;
  const ok = await dbUpdateT({ [`${TEMP_RAIZ}/equipamentos/${id}/ativo`]: e.ativo === false });
  _tToast(ok ? (e.ativo === false ? 'Equipamento reativado.' : 'Equipamento arquivado (leituras mantidas).') : 'Erro.', ok ? 'success' : 'error');
}
// ── índice de acesso (setores visíveis → unidades do RH) ───────
// Mesmo critério de authGetVisibleSetores(), aplicado a cada usuário do Manutenção ligado a um login do portal.
function tempCalcularAcessos() {
  const out = {};
  if (typeof authState === 'undefined' || typeof _authGrupoSetorIds !== 'function') return out;
  (authState.users || []).filter(u => u && u.dadosLogin && u.ativo !== false).forEach(u => {
    const g = (authState.groups || []).find(x => x.id === u.grupoId);
    // "Ver todas unidades" (Configurações do grupo): todas; desmarcado → só a unidade do perfil (RH)
    const unidades = {};
    if (u.isAdmin || g?.permissoes?.config?.verTodasUnidades === true) _tTodasUnidades().forEach(x => { unidades[x.id] = true; });
    const lista = _tListaMnemonicos(u);
    const equips = lista ? Object.fromEntries(lista.map(id => [id, true])) : null;
    // permissões da Temperatura vindas do grupo do Manutenção (admin do Manutenção = todas)
    const pt = g?.permissoes?.temperatura || {};
    const perms = {};
    Object.entries(_T_PERM_MANUT).forEach(([k, chave]) => { if (u.isAdmin || pt[chave] === true) perms[_T_PERM[k]] = true; });
    out[u.dadosLogin] = { unidades, equips, perms, nome: u.nomeCompleto || u.username || '', grupo: g?.nome || '' };
  });
  return out;
}
function _tSigAcesso(x) { return Object.keys(x?.unidades || {}).sort().join(',') + '|' + (x?.equips ? Object.keys(x.equips).filter(k => k !== '_nenhum').sort().join(',') : '*') + '|' + Object.keys(x?.perms || {}).sort().join(','); }
function _tListaAcessos() {
  const calc = tempCalcularAcessos();
  return Object.entries(calc).map(([login, a]) => {
    return { login, nome: a.nome, grupo: a.grupo, unidades: Object.keys(a.unidades), equips: a.equips ? Object.keys(a.equips).length : null, desatualizado: _tSigAcesso(a) !== _tSigAcesso(tempState.acessos?.[login]) };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
async function tempGravarAcessos(silencioso) {
  if (!tempPodeConfigurar()) { if (!silencioso) _tToast('Sem permissão para configurar a Temperatura.', 'error'); return; }
  const calc = tempCalcularAcessos();
  let atual;
  try { atual = (await dbLerT(`${TEMP_RAIZ}/acesso`)) || {}; } catch (err) { if (!silencioso) _tToast(_T_ERRO_LER, 'error'); return; }
  const up = {};
  Object.entries(calc).forEach(([login, a]) => {
    if (_tSigAcesso(a) !== _tSigAcesso(atual[login]) || !atual[login])
      up[`${TEMP_RAIZ}/acesso/${login}`] = { unidades: Object.keys(a.unidades).length ? a.unidades : null,
        // lista vazia por interseção (grupo × usuário sem nada em comum) = nenhum mnemônico
        equips: a.equips ? (Object.keys(a.equips).length ? a.equips : { _nenhum: true }) : null,
        perms: Object.keys(a.perms || {}).length ? a.perms : null, em: dbServerTs() };
  });
  Object.keys(atual).forEach(login => { if (!calc[login]) up[`${TEMP_RAIZ}/acesso/${login}`] = null; });   // usuário saiu do Manutenção
  if (!Object.keys(up).length) { if (!silencioso) _tToast('Acessos já estão em dia.', 'info'); return; }
  // um por login: um registro recusado pelas regras não impede a atualização dos outros
  const res = await Promise.all(Object.entries(up).map(async ([k, v]) => ({ login: k.split('/').pop(), ok: await dbUpdateT({ [k]: v }) })));
  const falhas = res.filter(x => !x.ok).map(x => x.login);
  if (falhas.length) _tToast(`Erro ao gravar o acesso de: ${falhas.join(', ')}.`, 'error');
  else if (!silencioso) _tToast(`Acessos atualizados (${res.length}).`, 'success');
}

// Boot: carrega as permissões do grupo do portal, reaplica o menu e abre pelo sino (#temperatura)
setTimeout(function _tBoot() {
  if (typeof currentSession === 'undefined' || !currentSession || typeof rootDb === 'undefined' || !_tPerfil()) { setTimeout(_tBoot, 1500); return; }
  const g = _tPerfil().grupo;
  rootDb.ref(`grupos/${g}/perms`).on('value', snap => {
    tempState.perms = snap.val() || {};
    if (typeof applyPermissions === 'function') applyPermissions();
    if (!tempPodeVer()) {
      // aberto em #temperatura: permissões (grupo/índice/sessão) podem chegar depois — espera até 10s antes de voltar ao Início
      if (window.__bootTemp && !_tBoot.espera) {
        const t0 = Date.now();
        _tBoot.espera = setInterval(() => {
          if (!window.__bootTemp) { clearInterval(_tBoot.espera); return; }
          if (tempPodeVer()) { clearInterval(_tBoot.espera); _tBoot.abrir(); return; }
          if (Date.now() - t0 > 10000) {
            clearInterval(_tBoot.espera);
            window.__bootTemp = false;
            document.documentElement.classList.remove('boot-temp');
            history.replaceState(null, '', location.pathname + location.search);
            if (typeof switchTab === 'function') switchTab('inicio');
          }
        }, 300);
      }
      return;
    }
    _tBoot.abrir();
  }, e => console.warn('[temperatura] perms do grupo:', e && e.code));
  _tBoot.abrir = function () {
    tempIniciar();
    if (!tempState.unidadeId) tempState.unidadeId = (_tUnidadesVisiveis().find(u => u.id === _tMinhaUnidadeId()) || _tUnidadesVisiveis()[0])?.id || null;
    _tOuvirLeituras();
    const h = location.hash.match(/^#temperatura(?:\/([\w-]+))?$/);
    if (h && typeof switchTab === 'function' && !_tAbaAtiva()) {
      if (h[1] && _tUnidadesVisiveis().some(u => u.id === h[1])) tempState.unidadeId = h[1];
      history.replaceState(null, '', location.pathname + location.search);   // não reabre ao recarregar
      switchTab('temperatura');
    }
    if (_tAbaAtiva() || !window.__bootTemp) { window.__bootTemp = false; document.documentElement.classList.remove('boot-temp'); }
  };
}, 800);

// ── mnemônicos visíveis: seletor usado em Grupos e Usuários (Configurações) ──
function tempResumoMnemonicos(ids) {
  if (!Array.isArray(ids) || !ids.length) return 'Temperatura: todos';
  return `Temperatura: ${ids.length} mnemônico${ids.length !== 1 ? 's' : ''}`;
}
// opts: { titulo, sub, okTxt?, disponiveis: [equip], selecionados: [id] | null (= todos), onSalvar(lista | []) }
function _tPickerMnemonicos(opts) {
  tempIniciar();
  const disp = opts.disponiveis.slice().sort((a, b) => _tNomeUnidade(a.unidadeId).localeCompare(_tNomeUnidade(b.unidadeId), 'pt-BR', { numeric: true }) || String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true }));
  const sel = new Set(opts.selecionados && opts.selecionados.length ? opts.selecionados : disp.map(e => e.id));
  let ov = document.getElementById('temp-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'temp-ov'; ov.className = 'temp-ov'; document.body.appendChild(ov); }
  ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('open'); };
  let q = '';
  const desenhar = () => {
    const nq = _tNormNome(q);
    const vis = disp.filter(e => !nq || _tNormNome([e.codigo, e.tipo, e.legenda, _tNomeUnidade(e.unidadeId)].join(' ')).includes(nq));
    const porUn = {}; vis.forEach(e => (porUn[e.unidadeId] = porUn[e.unidadeId] || []).push(e));
    ov.querySelector('#temp-pk-lista').innerHTML = Object.entries(porUn).map(([u, eqs]) => {
      const todos = eqs.every(e => sel.has(e.id));
      return `<div class="temp-pk-un"><label class="temp-pk-unh"><input type="checkbox" ${todos ? 'checked' : ''} data-un="${_tEsc(u)}"> <b>${_tEsc(_tNomeUnidade(u))}</b> <small class="temp-fx">${eqs.filter(e => sel.has(e.id)).length}/${eqs.length}</small></label>
        <div class="temp-pk-grid">${eqs.map(e => `<label class="temp-pk-it ${sel.has(e.id) ? 'on' : ''}"><input type="checkbox" ${sel.has(e.id) ? 'checked' : ''} data-eq="${_tEsc(e.id)}">
          <span><b>${_tEsc(e.codigo)}</b>${e.obrigatorio === false ? ' <i class="fas fa-truck temp-ic-cy" title="Caixa"></i>' : ''}<small>${_tEsc(e.legenda || e.tipo || '')}</small></span></label>`).join('')}</div></div>`;
    }).join('') || '<div class="temp-eq-vazio"><i class="fas fa-magnifying-glass"></i>Nada encontrado</div>';
    ov.querySelector('#temp-pk-cont').textContent = `${sel.size} de ${disp.length} selecionado(s)`;
  };
  ov.innerHTML = `<div class="temp-modal" style="width:min(94vw,760px)"><div class="temp-mh"><h3><i class="fas fa-temperature-half temp-ic-cy"></i> ${_tEsc(opts.titulo)}</h3><button class="temp-x" data-fechar>&times;</button>
    <div class="temp-mh-row temp-fx">${_tEsc(opts.sub || '')}</div>
    <div class="temp-mh-row" style="gap:10px"><label class="temp-busca" style="flex:1"><i class="fas fa-magnifying-glass"></i><input type="search" id="temp-pk-q" placeholder="Buscar mnemônico, legenda ou unidade…" autocomplete="off"></label>
      <button class="temp-btn" id="temp-pk-todos"><i class="fas fa-check-double"></i>Todos</button><button class="temp-btn" id="temp-pk-nenhum"><i class="fas fa-xmark"></i>Nenhum</button></div></div>
    <div class="temp-mb" id="temp-pk-lista"></div>
    <div class="temp-mf"><span class="temp-msg" id="temp-pk-cont"></span><div class="temp-sp"></div><button class="temp-btn" data-fechar>Cancelar</button><button class="temp-btn pri" id="temp-pk-ok"><i class="fas fa-check"></i>${_tEsc(opts.okTxt || 'Aplicar')}</button></div></div>`;
  ov.querySelectorAll('[data-fechar]').forEach(b => { b.onclick = () => ov.classList.remove('open'); });
  ov.querySelector('#temp-pk-q').oninput = (e) => { q = e.target.value; desenhar(); };
  ov.querySelector('#temp-pk-todos').onclick = () => { disp.forEach(e => sel.add(e.id)); desenhar(); };
  ov.querySelector('#temp-pk-nenhum').onclick = () => { sel.clear(); desenhar(); };
  ov.querySelector('#temp-pk-lista').onchange = (ev) => {
    const t = ev.target;
    if (t.dataset.eq) { if (t.checked) sel.add(t.dataset.eq); else sel.delete(t.dataset.eq); }
    if (t.dataset.un) disp.filter(e => e.unidadeId === t.dataset.un).forEach(e => { if (t.checked) sel.add(e.id); else sel.delete(e.id); });
    desenhar();
  };
  ov.querySelector('#temp-pk-ok').onclick = () => {
    if (!sel.size) { _tToast('Marque ao menos um mnemônico (ou "Todos").', 'error'); return; }
    // todos marcados = sem restrição (inclui equipamentos cadastrados depois)
    opts.onSalvar(sel.size === disp.length ? [] : [...sel]);
    ov.classList.remove('open');
  };
  desenhar();
  ov.classList.add('open');
}
function _tTodosEquipsAtivos() { return Object.values(tempState.equipamentos || {}).filter(e => e && e.ativo !== false); }
function tempAbrirMnemonicosGrupo(gid) {
  if (!tempPodeConfigurar()) { _tToast('Precisa da permissão Configurar da Temperatura.', 'error'); return; }
  const g = authState.groups.find(x => x.id === gid); if (!g) return;
  if (!_tTodosEquipsAtivos().length) { _tToast('Nenhum equipamento cadastrado na Temperatura.', 'info'); return; }
  _tPickerMnemonicos({ titulo: `Mnemônicos de Temperatura — ${g.nome}`, sub: 'Equipamentos que os membros do grupo veem e lançam (dentro das unidades dos setores visíveis). Todos marcados = sem restrição.',
    disponiveis: _tTodosEquipsAtivos(), selecionados: g.tempEquipIds,
    onSalvar(lista) { g.tempEquipIds = lista; _saveAuth(); if (typeof renderGroupsTable === 'function') renderGroupsTable(); _tToast('Mnemônicos do grupo salvos.', 'success'); } });
}
function tempAbrirMnemonicosUsuario() {
  const gid = document.getElementById('user-edit-grupo')?.value;
  const g = authState.groups.find(x => x.id === gid);
  const base = _tTodosEquipsAtivos().filter(e => !g?.tempEquipIds?.length || g.tempEquipIds.includes(e.id));
  if (!base.length) { _tToast('O grupo não tem mnemônicos liberados.', 'error'); return; }
  _tPickerMnemonicos({ titulo: 'Mnemônicos de Temperatura do usuário', sub: 'Restringe dentro dos liberados ao grupo. Todos marcados = todos os do grupo. Vale ao salvar o usuário.',
    disponiveis: base, selecionados: (window._userEditTempEquips || []).filter(id => base.some(e => e.id === id)),
    onSalvar(lista) { window._userEditTempEquips = lista; tempAtualizarBotaoUsuario(); } });
}
function tempAtualizarBotaoUsuario() {
  const f = document.getElementById('user-edit-temp-field'); if (f) f.style.display = tempPodeConfigurar() ? '' : 'none';
  const l = document.getElementById('user-edit-temp-label'); if (!l) return;
  const n = (window._userEditTempEquips || []).length;
  l.textContent = n ? `${n} mnemônico${n !== 1 ? 's' : ''}` : 'Todos do grupo';
}
