// ─── FIREBASE SYNC FUNCTIONS (from index.html lines 2057-2171) ───────────────

function setupRealtimeSync() {
    // Renders passam por scheduleRender(): snapshots em rajada colapsam num único
    // render por frame em vez de re-renderizar a tela inteira por evento.
    const _scheduleOportunidades = () => {
        const el = document.getElementById('agendaview-oportunidades');
        if (el && !el.classList.contains('hidden') && typeof renderOportunidades === 'function') {
            scheduleRender('renderOportunidades', renderOportunidades);
        }
    };

    db.ref('patients').on('value', snap => {
        _fbReceber('patients', snap);
        if (_appReady) {
            scheduleRender('renderPatients', renderPatients);
            scheduleRender('populateDashDropdowns', populateDashDropdowns);
            _scheduleOportunidades();
        }
    });
    db.ref('vaccines').on('value', snap => {
        _fbReceber('vaccines', snap);
        if (_appReady) {
            scheduleRender('renderVaccines', renderVaccines);
            scheduleRender('populateVaccineSelects', populateVaccineSelects);
            scheduleRender('updateExpiryBadge', updateExpiryBadge);
            scheduleRender('populateDashDropdowns', populateDashDropdowns);
            _scheduleOportunidades();
        }
    });
    db.ref('appointments').on('value', snap => {
        _fbReceber('appointments', snap);
        if (_appReady) {
            scheduleRender('renderCalendar', renderCalendar);
            scheduleRender('renderTable', renderTable);
            scheduleRender('renderPatients', renderPatients);
            if (typeof updateSemLoteBadge === 'function') updateSemLoteBadge();
            const _slPanel = document.getElementById('semlote-panel');
            if (_slPanel && !_slPanel.classList.contains('hidden')) renderSemLotePanel();
            if (document.getElementById('tab-dashboard').classList.contains('active')) {
                scheduleRender('renderDashboard', renderDashboard);
            }
            _scheduleOportunidades();
        }
    });
    db.ref('cancelReasons').on('value', snap => {
        _fbReceberMotivos(snap);
        if (_appReady) { if (document.getElementById('reasons-list')) renderCancelReasons(); else populateCancelReasons(); }
    });
    // Feriados vêm do portal (Administração › Feriados), nó raiz "feriados" — só leitura aqui
    rootDb.ref('feriados').on('value', snap => {
        holidays = montarFeriadosPortal(snap.val());
        if (_appReady) renderCalendar();
    });
    db.ref('bloqueiosAgenda').on('value', snap => {
        if (typeof receberBloqueiosAgenda !== 'function') return;
        if (_appReady) receberBloqueiosAgenda(snap.val());
        else bloqueiosAgenda = snap.val() || {};
    });
    db.ref('vaccineLots').on('value', snap => {
        _fbReceber('vaccineLots', snap);
        if (_appReady) { updateExpiryBadge(); refreshAlmoxIfActive(); }
    });
    db.ref('stockMovements').on('value', snap => {
        _fbReceber('stockMovements', snap);
        if (_appReady) refreshAlmoxIfActive();
    });
    // Rastreabilidade: só os registros recentes ao vivo (mesma consulta da leitura inicial → sai da memória).
    // Com o histórico completo carregado (carregarAuditCompleto), a consulta recente não o substitui.
    _auditQuery().on('value', snap => { if (!_auditCompleto) _auditAplicar(snap); });
    db.ref('patientContacts').on('value', snap => {
        _fbReceber('patientContacts', snap);
        if (_appReady) {
            updateContactsBadge();
            if (typeof renderKanban === 'function') scheduleRender('renderKanban', renderKanban);
            const modal = document.getElementById('modal-patient-history');
            if (modal && modal.classList.contains('active') && _prontuarioTab === 'contato') {
                renderContatoTab(modal.dataset.patientId);
            }
        }
    });
    // Unidades: cadastro do RH (rh_unidades, raiz do Dados) + unidades antigas do ImunoGest (só histórico)
    rootDb.ref('rh_unidades').on('value', snap => {
        unidadesRh = snap.val() || {};
        montarUnidades();
        if (_appReady) {
            if (typeof renderUnidadesList === 'function') renderUnidadesList();
            if (typeof populateUnidadeSelects === 'function') populateUnidadeSelects();
        }
    }, err => console.error('[FB] rh_unidades:', err));
    db.ref('unidades').on('value', snap => {
        _fbReceber('unidades', snap);
        montarUnidades();
        if (_appReady) {
            if (typeof renderUnidadesList === 'function') renderUnidadesList();
            if (typeof populateUnidadeSelects === 'function') populateUnidadeSelects();
        }
    });
    db.ref('appUsers').on('value', snap => {
        _fbReceber('appUsers', snap);
        if (_appReady) renderUsersList();
    });
    db.ref('appGroups').on('value', snap => {
        _fbReceber('appGroups', snap);
        if (_appReady) { renderGroupsList(); populateGroupSelect(); }
    });
    db.ref('cpniImunoMap').on('value', snap => {
        _fbReceber('cpniImunoMap', snap);
    });
    db.ref('appSettings').on('value', snap => {
        _fbReceber('appSettings', snap);
        if (_appReady) { renderGroupsList(); if (typeof updateSelfRegisterUI === 'function') updateSelfRegisterUI(); }
    });
    _fbSoltarInit();   // coleções já ouvidas: solta o listener da leitura inicial
}

// fixos/{MM-DD} repete todo ano · datas/{AAAA-MM-DD} só naquele ano → lista ['AAAA-MM-DD', ...]
function montarFeriadosPortal(raw) {
    const out = new Set();
    const fixos = (raw && raw.fixos) || {}, datas = (raw && raw.datas) || {};
    const ano = new Date().getFullYear();
    for (let y = ano - 3; y <= ano + 5; y++) Object.keys(fixos).forEach(md => out.add(`${y}-${md}`));
    Object.keys(datas).forEach(iso => out.add(iso));
    return [...out].sort();
}

// ─── Rastreabilidade (auditLog): recentes por padrão, completo sob demanda ───
// O auditLog cresce sem limite e era baixado inteiro a cada abertura (vinha junto com /vacinas).
// A chave é cronológica (Date.now()_aleatório, audit.js logAudit) e a memória já guardava só 1000.
// Fusão de usuários (users.js) e limpeza de órfãos (audit.js) carregam o completo antes de agir.
// Gravações continuam por entrada (auditLog/{id}): nada aqui regrava o nó.
const AUDIT_RECENTES = 1000;
let _auditCompleto = false, _auditCompletoP = null;
function _auditQuery() { return db.ref('auditLog').orderByKey().limitToLast(AUDIT_RECENTES); }
function _auditAplicar(snap) { auditLog = _fbToArr(snap.val()).sort((a, b) => new Date(b.ts) - new Date(a.ts)); }
function carregarAuditCompleto() {
    if (_auditCompletoP) return _auditCompletoP;
    _auditCompletoP = new Promise((ok, erro) => {
        let primeira = true;
        db.ref('auditLog').on('value', snap => {
            _auditCompleto = true;
            _auditAplicar(snap);
            if (primeira) { primeira = false; ok(); }
        }, e => { _auditCompletoP = null; if (primeira) { primeira = false; erro(e); } });
    });
    return _auditCompletoP;
}

// Leitura inicial: um listener por coleção (antes: /vacinas inteiro, auditLog completo incluído).
// Os listeners ficam ativos até setupRealtimeSync() ligar os mesmos caminhos, que então saem
// do cache local em vez de baixar de novo. Resolve só com TODAS as coleções lidas do servidor:
// _fbCols precisa da base completa (exclusão = base − local).
let _fbInitOff = null;
function _fbSoltarInit() { if (_fbInitOff) { setTimeout(_fbInitOff, 5000); _fbInitOff = null; } }
function initFromFirebase() {
    const chaves = [...Object.keys(_fbCols), 'cancelReasons'];
    const offs = [];
    const ouvir = (r) => new Promise((ok, erro) => {
        const h = r.on('value', s => ok(s), erro);
        offs.push(() => r.off('value', h));
    });
    _fbInitOff = () => offs.forEach(f => f());
    return Promise.all([...chaves.map(c => ouvir(db.ref(c))), ouvir(_auditQuery())]).then(snaps => {
        const snap = {};
        chaves.forEach((c, i) => { snap[c] = snaps[i]; });
        Object.keys(_fbCols).forEach(col => _fbReceber(col, snap[col]));
        _fbReceberMotivos(snap.cancelReasons);
        _auditAplicar(snaps[chaves.length]);
        montarUnidades();
        // holidays: carregado do portal pelo listener de rootDb.ref('feriados')
    });
}

// ─── MOTOR DE GRAVAÇÃO ───────────────────────────────────────────────────────
// Cada lista guarda a última versão vinda do servidor (`_fbBase`). Ao salvar, a
// lista da tela é comparada com ela e só os campos alterados são enviados, para
// que uma aba nunca regrave o que outra pessoa mudou.
const FB_MOTIVOS_PADRAO = ['Paciente desistiu','Contraindicação médica','Falta de estoque','Não compareceu','Aplicou em outro local'];
const FB_SETTINGS_PADRAO = { allowSelfRegister: false, defaultGroupId: null };
const _fbCols = {
    patients:        { ler: () => patients,        por: v => { patients = v; } },
    vaccines:        { ler: () => vaccines,        por: v => { vaccines = v; } },
    appointments:    { ler: () => appointments,    por: v => { appointments = v; } },
    vaccineLots:     { ler: () => vaccineLots,     por: v => { vaccineLots = v; } },
    stockMovements:  { ler: () => stockMovements,  por: v => { stockMovements = v; } },
    patientContacts: { ler: () => patientContacts, por: v => { patientContacts = v; } },
    appUsers:        { ler: () => appUsers,        por: v => { appUsers = v; } },
    appGroups:       { ler: () => appGroups,       por: v => { appGroups = v; } },
    unidades:        { ler: () => unidadesLegado,  por: v => { unidadesLegado = v; } },
    cpniImunoMap:    { mapa: true, ler: () => cpniImunoMap, por: v => { cpniImunoMap = v; } },
    appSettings:     { mapa: true, padrao: FB_SETTINGS_PADRAO, ler: () => appSettings, por: v => { appSettings = v; } }
};
const FB_COLS_DADOS = ['patients', 'vaccines', 'appointments', 'vaccineLots', 'stockMovements', 'patientContacts', 'cpniImunoMap'];
const _fbBase = {};            // { colecao: { id: registro } }
const _fbChaves = {};          // { colecao: { id: chave real no banco } }
let _fbMotivosBase = [];
const _fbPendCols = new Set(); // coleções alteradas aguardando o debounce
let _fbEmVoo = 0;

function _fbClone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

// Forma canônica: o RTDB não guarda nulos nem objetos vazios e pode devolver
// lista como objeto; nada disso conta como alteração.
function _fbCanon(v) {
    if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return undefined;
    if (typeof v !== 'object' || v instanceof Date) return JSON.stringify(v);
    const partes = [];
    Object.keys(v).sort().forEach(k => {
        const c = _fbCanon(v[k]);
        if (c !== undefined) partes.push(JSON.stringify(k) + ':' + c);
    });
    return partes.length ? '{' + partes.join(',') + '}' : undefined;
}
function _fbIgual(a, b) { return a === b || _fbCanon(a) === _fbCanon(b); }

// Lê o valor do servidor → { id: registro }. Registro sem `id` é resto de uma
// edição sobre algo já excluído por outra pessoa: não entra na lista.
function _fbIndexar(col, val) {
    const regs = {}, chaves = {};
    if (_fbCols[col].mapa) Object.assign(regs, _fbCols[col].padrao || {}, val || {});
    else Object.entries(val || {}).forEach(([k, r]) => {
        if (r == null || typeof r !== 'object' || r.id == null) return;
        regs[String(r.id)] = r;
        chaves[String(r.id)] = k;
    });
    return { regs, chaves };
}

function _fbLocal(col) {
    const v = _fbCols[col].ler();
    if (_fbCols[col].mapa) return v || {};
    const o = {};
    (v || []).forEach(r => { if (r != null && r.id != null) o[String(r.id)] = r; });
    return o;
}

// Diferença tela × servidor: novos, campos alterados e excluídos.
function _fbDiff(col) {
    const base = _fbBase[col] || {}, loc = _fbLocal(col);
    const d = { novos: {}, campos: {}, excluidos: [] };
    Object.keys(loc).forEach(id => {
        const l = loc[id], b = base[id];
        if (!(id in base)) { if (_fbCanon(l) !== undefined) d.novos[id] = l; return; }
        if (_fbCols[col].mapa) { if (!_fbIgual(l, b)) d.novos[id] = l; return; }
        let mud = null;
        new Set([...Object.keys(l), ...Object.keys(b)]).forEach(k => {
            if (!_fbIgual(l[k], b[k])) (mud = mud || {})[k] = l[k];
        });
        if (mud) d.campos[id] = mud;
    });
    Object.keys(base).forEach(id => { if (!(id in loc)) d.excluidos.push(id); });
    return d;
}

// Chegou versão nova do servidor. Alterações locais ainda não enviadas são
// reaplicadas por cima dela em vez de descartadas.
function _fbReceber(col, snap) {
    const pend = _fbBase[col] && (_fbPendCols.has(col) ||
        (_cpniImportRunning && FB_COLS_DADOS.includes(col)));
    const d = pend ? _fbDiff(col) : null;
    const { regs, chaves } = _fbIndexar(col, snap.val());
    _fbBase[col] = _fbClone(regs);
    _fbChaves[col] = chaves;
    if (d) {
        Object.assign(regs, d.novos);
        let perdidos = 0;
        Object.entries(d.campos).forEach(([id, mud]) => {
            if (regs[id]) Object.assign(regs[id], mud); else perdidos++;
        });
        d.excluidos.forEach(id => { delete regs[id]; });
        if (perdidos) showNotification('Um registro que você alterou foi excluído por outra pessoa. A alteração não foi gravada.', 'error');
    }
    _fbCols[col].por(_fbCols[col].mapa ? regs : Object.values(regs));
}

function _fbReceberMotivos(snap) {
    const antes = _fbMotivosBase, meus = cancelReasons;
    let novo = _normalizeSimpleArr(snap.val()).filter(x => x != null);
    if (!novo.length) novo = FB_MOTIVOS_PADRAO.slice();
    _fbMotivosBase = novo.slice();
    cancelReasons = _fbPendCols.has('cancelReasons') ? _fbMesclarLista(antes, meus, novo) : novo;
}

function _fbMesclarLista(base, meu, atual) {
    const r = atual.filter(x => meu.includes(x) || !base.includes(x));
    meu.forEach(x => { if (!base.includes(x) && !r.includes(x)) r.push(x); });
    return r;
}

// Formulário de edição: só vale o que a pessoa mudou na tela desde que abriu;
// o resto fica como está agora (inclusive campos que o formulário não mostra).
function fbMesclarForm(orig, novo, atual) {
    if (!atual) return novo;
    const c = v => (v === '' || v === false) ? undefined : _fbCanon(v);
    const r = { ...atual };
    Object.keys(novo).forEach(k => {
        if (!orig || orig.id != novo.id || c(novo[k]) !== c(orig[k])) r[k] = novo[k];
    });
    return r;
}

// Id numérico único: prefixo de tempo + parte aleatória (cabe em inteiro seguro).
let _fbUltId = 0;
function novoId() {
    let n = Date.now() * 1000 + Math.floor(Math.random() * 1000);
    if (n <= _fbUltId) n = _fbUltId + 1;
    _fbUltId = n;
    return n;
}

function _fbErro(err) {
    console.error('[FB] gravar:', err);
    showNotification('ATENÇÃO: a última alteração NÃO foi gravada (' + String(err && (err.code || err.message) || err).replace(/</g, '&lt;') + '). Confira e refaça.', 'error');
}

// Volta a tela ao que está no servidor.
function _fbDescartar(cols) {
    cols.forEach(c => {
        if (c === 'cancelReasons') { cancelReasons = _fbMotivosBase.slice(); return; }
        const regs = _fbClone(_fbBase[c] || {});
        _fbCols[c].por(_fbCols[c].mapa ? regs : Object.values(regs));
    });
    if (_appReady) {
        scheduleRender('renderCalendar', renderCalendar);
        scheduleRender('renderTable', renderTable);
        scheduleRender('renderPatients', renderPatients);
        scheduleRender('renderVaccines', renderVaccines);
    }
}

function _fbAcompanhar(promessa) {
    _fbEmVoo++;
    const aviso = setTimeout(() => showNotification('Sem confirmação do servidor: alteração ainda NÃO gravada. Não feche a página até a conexão voltar.', 'error'), 8000);
    return promessa.then(() => true, err => { _fbErro(err); return false; })
        .finally(() => { clearTimeout(aviso); _fbEmVoo--; });
}

// Envia as diferenças das coleções indicadas, numa gravação única (tudo ou nada).
function _fbGravar(cols) {
    cols.forEach(c => _fbPendCols.delete(c));
    const up = {}, editados = [], envios = [];
    try {
        for (const col of cols) {
            if (col === 'cancelReasons') continue;
            const d = _fbDiff(col), total = Object.keys(_fbBase[col] || {}).length;
            if (d.excluidos.length >= 50 && d.excluidos.length * 2 > total) throw new Error('exclusão em massa bloqueada em ' + col);
            const caminho = id => `${col}/${(_fbChaves[col] || {})[id] ?? id}`;
            Object.entries(d.novos).forEach(([id, r]) => { if (id) up[caminho(id)] = _fbClone(r); });
            Object.entries(d.campos).forEach(([id, mud]) => {
                Object.entries(mud).forEach(([k, v]) => { up[`${caminho(id)}/${k}`] = v === undefined ? null : _fbClone(v); });
                editados.push([col, id, caminho(id)]);
            });
            d.excluidos.forEach(id => { up[caminho(id)] = null; });
        }
        const base = _fbMotivosBase.slice(), meu = cancelReasons.slice();
        const motivosMudaram = cols.includes('cancelReasons') && !_fbIgual(meu, base);
        if (Object.keys(up).length) {
            envios.push(_fbAcompanhar(db.ref().update(up)).then(ok => {
                if (ok) editados.forEach(_fbLimparResto);
                return ok;
            }));
        }
        if (motivosMudaram) {
            envios.push(_fbAcompanhar(db.ref('cancelReasons').transaction(cur => {
                const atual = _normalizeSimpleArr(cur).filter(x => x != null);
                return _fbMesclarLista(base, meu, atual.length ? atual : base);
            })));
        }
    } catch (err) {
        _fbErro(err);
        _fbDescartar(cols);
        return Promise.resolve(false);
    }
    return Promise.all(envios).then(r => r.every(Boolean));
}

// Se o registro editado tinha sido excluído por outra pessoa, a edição deixou
// só alguns campos soltos no banco: remove esse resto e avisa.
function _fbLimparResto([col, id, caminho]) {
    if (!_fbBase[col] || id in _fbBase[col]) return;
    db.ref(caminho).transaction(c => (c && c.id == null ? null : undefined)).then(r => {
        if (r.committed) showNotification('O registro que você alterou foi excluído por outra pessoa. A alteração não foi gravada.', 'error');
    }).catch(err => console.error('[FB] limpar resto:', err));
}

function _fbSaveNow() {
    clearTimeout(_fbSaveTimer);
    _fbSaveTimer = null;
    return _fbGravar([...FB_COLS_DADOS, 'cancelReasons']);
}

function saveAll() {
    clearTimeout(_fbSaveTimer);
    [...FB_COLS_DADOS, 'cancelReasons'].forEach(c => _fbPendCols.add(c));
    _fbSaveTimer = setTimeout(_fbSaveNow, 300);
}

// Ao fechar: envia o que falta e pede confirmação enquanto o servidor não responder.
window.addEventListener('beforeunload', e => {
    if (_fbSaveTimer) _fbSaveNow();
    if (_fbEmVoo > 0) { e.preventDefault(); e.returnValue = ''; }
});
window.addEventListener('pagehide', () => { if (_fbSaveTimer) _fbSaveNow(); });

function saveUsersData() { return _fbGravar(['appUsers', 'appGroups']); }

// Unidades mudam pelo cadastro em Configurações, fora do ciclo de saveAll().
function saveUnidades() { return _fbGravar(['unidades']); }

function saveAppSettings() { return _fbGravar(['appSettings']); }
