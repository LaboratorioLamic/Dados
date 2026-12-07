// ─── BLOQUEIO DE DIAS E HORÁRIOS DA AGENDA ───────────────────────────────────
// Quem tem a permissão "bloquear_agenda" (ou é admin) pode fechar um dia inteiro
// ou horários específicos para novas marcações, sempre com justificativa.
// Marcações já existentes não são afetadas; só impedem novas.
// Firebase: vacinas/bloqueiosAgenda/{AAAA-MM-DD} = {
//     dia:   { motivo, por, em }            // dia inteiro fechado (opcional)
//     horas: { 'HH:MM': { motivo, por, em } } // horários fechados (opcional)
// }
const BLQ_INICIO_MIN = 7 * 60;   // mesma janela da validação do formulário (07:00–17:00)
const BLQ_FIM_MIN    = 17 * 60;
const BLQ_PASSO_MIN  = 30;
const MSG_DIA_BLOQUEADO = 'O dia está indisponível para marcação pois foi bloqueado pelo setor responsável. Em caso de dúvidas entrar em contato com o responsável';
const MSG_HORA_BLOQUEADA = 'O horário está indisponível para marcação pois foi bloqueado pelo setor responsável. Em caso de dúvidas entrar em contato com o responsável';

let bloqueiosAgenda = {};

function podeBloquearAgenda() {
    return isCurrentUserAdmin() || hasPerm('bloquear_agenda');
}

function _blqHHMM(min) { return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; }
function _blqMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function _blqEsc(txt) {
    return String(txt).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function gradeHorariosBloqueio() {
    const out = [];
    for (let m = BLQ_INICIO_MIN; m <= BLQ_FIM_MIN; m += BLQ_PASSO_MIN) out.push(_blqHHMM(m));
    return out;
}

function diaBloqueado(dateStr) {
    return (bloqueiosAgenda[dateStr] || {}).dia || null;
}
function horasBloqueadas(dateStr) {
    return (bloqueiosAgenda[dateStr] || {}).horas || {};
}

// Bloqueio do slot de 30 min que contém o horário (o horário é livre no formulário).
function horaBloqueada(dateStr, hora) {
    const min = _blqMin(hora);
    if (min === null) return null;
    const ini = min - ((min - BLQ_INICIO_MIN) % BLQ_PASSO_MIN + BLQ_PASSO_MIN) % BLQ_PASSO_MIN;
    return horasBloqueadas(dateStr)[_blqHHMM(ini)] || null;
}

// Mensagem de bloqueio para uma nova marcação em data/hora, ou null se liberado.
function bloqueioAgendaMsg(dateStr, hora) {
    if (!dateStr) return null;
    const dia = diaBloqueado(dateStr);
    if (dia) return MSG_DIA_BLOQUEADO + (dia.motivo ? ` (Justificativa: ${dia.motivo})` : '');
    const h = hora ? horaBloqueada(dateStr, hora) : null;
    if (h) return MSG_HORA_BLOQUEADA + (h.motivo ? ` (Justificativa: ${h.motivo})` : '');
    return null;
}

// Aviso imediato no formulário ao escolher data/hora bloqueada.
// Edição que mantém data e hora originais não avisa (igual ao salvar).
function checarBloqueioForm() {
    const data = document.getElementById('reg-data')?.value;
    const hora = document.getElementById('reg-hora')?.value;
    const id = document.getElementById('reg-id')?.value;
    const orig = id ? appointments.find(a => String(a.id) === String(id)) : null;
    if (orig && orig.data === data && (orig.hora || '') === (hora || '')) return;
    const msg = bloqueioAgendaMsg(data, hora);
    if (msg) showNotification(msg, 'error');
}

function _blqCarimbo(motivo) {
    return { motivo, por: (currentUser && currentUser.nome) || '', em: new Date().toISOString() };
}

function _blqSalvar(dateStr, logTxt) {
    const no = bloqueiosAgenda[dateStr];
    const vazio = !no || (!no.dia && !Object.keys(no.horas || {}).length);
    if (vazio) delete bloqueiosAgenda[dateStr];
    const ref = db.ref('bloqueiosAgenda/' + dateStr);
    (vazio ? ref.remove() : ref.set(no))
        .then(() => showNotification('Bloqueios da agenda atualizados.', 'success'))
        .catch(err => { console.error('[bloqueios]', err); showNotification('Erro ao salvar bloqueio da agenda.', 'error'); });
    if (typeof logAudit === 'function') logAudit('Editado', 'sistema', 'bloqueiosAgenda', `Agenda ${dateStr.split('-').reverse().join('/')}`, logTxt);
}

// ── Cabeçalho do modal do dia: chave do dia + botão de horários ──────────────
function renderBloqueioHeader(dateStr) {
    const box = document.getElementById('bloqueio-btn-container');
    if (!box) return;
    if (!podeBloquearAgenda()) { box.innerHTML = ''; return; }
    const off = !!diaBloqueado(dateStr);
    const nHoras = Object.keys(horasBloqueadas(dateStr)).length;
    box.innerHTML = `
        <button type="button" onclick="toggleDiaBloqueado()" title="${off ? 'Liberar o dia para marcações' : 'Bloquear o dia para marcações'}"
            class="relative h-8 w-14 shrink-0 rounded-full transition-all duration-300 shadow border-2 ${off ? 'bg-red-500 hover:bg-red-600 border-red-400/50' : 'bg-green-500 hover:bg-green-600 border-green-400/50'}">
            <span class="absolute top-0.5 h-6 w-6 bg-white rounded-full shadow-md transition-all duration-300 flex items-center justify-center" style="left:${off ? '2px' : '22px'}">
                <i class="fas ${off ? 'fa-calendar-times text-red-500' : 'fa-check text-green-500'} text-[10px]"></i>
            </span>
        </button>
        <button type="button" onclick="openHorariosBloqueio()" title="Horários disponíveis para marcação"
            class="relative h-8 w-8 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center transition-all">
            <i class="fas fa-hourglass-half text-white text-sm"></i>
            ${nHoras ? `<span class="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">${nHoras}</span>` : ''}
        </button>`;
}

// Cards de aviso (dia/horários bloqueados) que entram na lista do modal do dia.
function bloqueioCardsHtml(dateStr) {
    const dia = diaBloqueado(dateStr);
    let html = '';
    if (dia) {
        html += `<div class="border border-red-200 rounded-xl p-4 bg-red-50 relative overflow-hidden">
            <div class="absolute left-0 top-0 bottom-0 w-1.5 bg-red-400"></div>
            <div class="pl-2 flex items-start gap-3">
                <i class="fas fa-calendar-times text-red-500 mt-0.5"></i>
                <div>
                    <div class="font-black text-sm text-red-600 uppercase">Dia indisponível para marcação</div>
                    <div class="text-[10px] font-bold text-red-500 mt-0.5">${dia.motivo ? `Justificativa: ${_blqEsc(dia.motivo)}` : 'Bloqueado pelo setor responsável'}${dia.por ? ` · por ${_blqEsc(dia.por)}` : ''}</div>
                </div>
            </div>
        </div>`;
    }
    // Agrupa horários consecutivos com mesma justificativa em faixas (07:00–11:30)
    const horas = horasBloqueadas(dateStr);
    const faixas = [];
    Object.keys(horas).sort().forEach(hora => {
        const info = horas[hora] || {};
        const m = _blqMin(hora);
        const ult = faixas[faixas.length - 1];
        if (ult && ult.fim === m && ult.motivo === (info.motivo || '') && ult.por === (info.por || '')) ult.fim = m + BLQ_PASSO_MIN;
        else faixas.push({ ini: m, fim: m + BLQ_PASSO_MIN, motivo: info.motivo || '', por: info.por || '' });
    });
    if (!faixas.length) return html;
    html += `<div class="border border-red-200 rounded-xl p-3 bg-red-50 relative overflow-hidden">
        <div class="absolute left-0 top-0 bottom-0 w-1.5 bg-red-400"></div>
        <div class="pl-2">
            <div class="flex items-center gap-2 font-black text-xs text-red-600 uppercase mb-1.5"><i class="fas fa-hourglass-end"></i> Horários indisponíveis</div>
            ${faixas.map(f => `<div class="text-[11px] text-red-600 leading-snug">
                <span class="font-black">${_blqHHMM(f.ini)}–${_blqHHMM(f.fim)}</span>
                <span class="font-bold text-red-500">· ${f.motivo ? _blqEsc(f.motivo) : 'Bloqueado pelo setor responsável'}${f.por ? ` <span class="opacity-70">(${_blqEsc(f.por)})</span>` : ''}</span>
            </div>`).join('')}
        </div>
    </div>`;
    return html;
}

// ── Dia inteiro ──────────────────────────────────────────────────────────────
function toggleDiaBloqueado() {
    if (!podeBloquearAgenda()) { showNotification('Acesso negado: você não tem permissão para bloquear a agenda.', 'error'); return; }
    const dateStr = selectedDayDate;
    if (!dateStr) return;
    if (diaBloqueado(dateStr)) {
        delete bloqueiosAgenda[dateStr].dia;
        _blqSalvar(dateStr, 'Dia liberado para marcações');
        _blqRefresh(dateStr);
        return;
    }
    document.getElementById('bloqueio-dia-data').innerText = dateStr.split('-').reverse().join('/');
    document.getElementById('bloqueio-dia-motivo').value = '';
    const ativos = appointments.filter(a => a.data === dateStr && a.status !== 'Perdido').length;
    const aviso = document.getElementById('bloqueio-dia-aviso');
    aviso.classList.toggle('hidden', !ativos);
    aviso.innerText = ativos ? `Este dia já tem ${ativos} agendamento(s). Eles serão mantidos; o bloqueio só impede novas marcações.` : '';
    document.getElementById('modal-bloqueio-dia').classList.add('active');
    setTimeout(() => document.getElementById('bloqueio-dia-motivo').focus(), 50);
}

function confirmarBloqueioDia() {
    const dateStr = selectedDayDate;
    const campo = document.getElementById('bloqueio-dia-motivo');
    const motivo = campo.value.trim();
    if (!motivo) { showNotification('Informe a justificativa do bloqueio.', 'error'); campo.focus(); return; }
    if (!bloqueiosAgenda[dateStr]) bloqueiosAgenda[dateStr] = {};
    bloqueiosAgenda[dateStr].dia = _blqCarimbo(motivo);
    _blqSalvar(dateStr, `Dia bloqueado — ${motivo}`);
    document.getElementById('modal-bloqueio-dia').classList.remove('active');
    _blqRefresh(dateStr);
}

// ── Horários ─────────────────────────────────────────────────────────────────
function openHorariosBloqueio() {
    if (!podeBloquearAgenda()) return;
    const dateStr = selectedDayDate;
    document.getElementById('bloqueio-horas-data').innerText = dateStr.split('-').reverse().join('/');
    document.getElementById('bloqueio-horas-motivo').value = '';
    renderHorariosBloqueio(dateStr);
    document.getElementById('modal-bloqueio-horas').classList.add('active');
}

function closeHorariosBloqueio() {
    document.getElementById('modal-bloqueio-horas').classList.remove('active');
}

function renderHorariosBloqueio(dateStr) {
    const lista = document.getElementById('bloqueio-horas-list');
    if (!lista) return;
    const bloq = horasBloqueadas(dateStr);
    const doDia = appointments.filter(a => a.data === dateStr && a.status !== 'Perdido' && a.hora);
    const diaOff = !!diaBloqueado(dateStr);
    lista.innerHTML = (diaOff ? `<p class="text-[10px] font-black uppercase text-red-500 bg-red-50 border border-red-200 rounded-xl p-3">O dia inteiro está bloqueado. Os horários abaixo valem quando o dia for liberado.</p>` : '') +
    gradeHorariosBloqueio().map(hora => {
        const info = bloq[hora];
        const off = !!info;
        const ini = _blqMin(hora);
        const pacientes = new Set(doDia.filter(a => { const m = _blqMin(a.hora); return m >= ini && m < ini + BLQ_PASSO_MIN; }).map(a => String(a.patientId))).size;
        const rotulo = off ? (info.motivo ? `Indisponível · ${_blqEsc(info.motivo)}` : 'Indisponível') : pacientes ? `${pacientes} paciente(s) marcado(s)` : 'Disponível';
        return `
        <div class="flex items-center justify-between gap-3 border rounded-xl px-4 py-3 ${off ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}">
            <div class="flex flex-col min-w-0">
                <span class="font-black text-sm ${off ? 'text-red-500 line-through' : 'text-navy-900'}">${hora}</span>
                <span class="text-[9px] font-black uppercase tracking-widest truncate ${off ? 'text-red-400' : 'text-slate-400'}">${rotulo}</span>
            </div>
            <button type="button" onclick="toggleHoraBloqueada('${hora}')" title="${off ? 'Liberar horário' : 'Bloquear horário'}"
                class="relative h-8 w-14 shrink-0 rounded-full transition-all duration-300 shadow border-2 ${off ? 'bg-red-500 hover:bg-red-600 border-red-400/50' : 'bg-green-500 hover:bg-green-600 border-green-400/50'}">
                <span class="absolute top-0.5 h-6 w-6 bg-white rounded-full shadow-md transition-all duration-300 flex items-center justify-center" style="left:${off ? '2px' : '22px'}">
                    <i class="fas ${off ? 'fa-hourglass-end text-red-500' : 'fa-check text-green-500'} text-[10px]"></i>
                </span>
            </button>
        </div>`;
    }).join('');
}

function toggleHoraBloqueada(hora) {
    if (!podeBloquearAgenda()) return;
    const dateStr = selectedDayDate;
    if (horasBloqueadas(dateStr)[hora]) {
        delete bloqueiosAgenda[dateStr].horas[hora];
        _blqSalvar(dateStr, `Horário ${hora} liberado`);
    } else {
        const campo = document.getElementById('bloqueio-horas-motivo');
        const motivo = campo.value.trim();
        if (!motivo) { showNotification('Informe a justificativa antes de bloquear o horário.', 'error'); campo.focus(); return; }
        if (!bloqueiosAgenda[dateStr]) bloqueiosAgenda[dateStr] = {};
        if (!bloqueiosAgenda[dateStr].horas) bloqueiosAgenda[dateStr].horas = {};
        bloqueiosAgenda[dateStr].horas[hora] = _blqCarimbo(motivo);
        _blqSalvar(dateStr, `Horário ${hora} bloqueado — ${motivo}`);
    }
    _blqRefresh(dateStr);
}

function _blqRefresh(dateStr) {
    if (typeof renderCalendar === 'function') renderCalendar();
    const dm = document.getElementById('modal-day-details');
    if (dm && dm.classList.contains('active') && selectedDayDate === dateStr) {
        const [y, m, d] = dateStr.split('-').map(Number);
        openDayModal(dateStr, d, m - 1, y);
    }
    if (document.getElementById('modal-bloqueio-horas')?.classList.contains('active')) renderHorariosBloqueio(dateStr);
}

// Listener em tempo real (chamado pelo firebase.js)
function receberBloqueiosAgenda(val) {
    bloqueiosAgenda = val || {};
    if (selectedDayDate) _blqRefresh(selectedDayDate);
    else if (typeof renderCalendar === 'function') renderCalendar();
}
