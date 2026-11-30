// ═══════════════════════════════════════════════════════════════
// vigencia.js — Vigência dos preços: data em que o valor passa a valer
// ═══════════════════════════════════════════════════════════════
//
// A data nasce na ficha ou no rascunho (rascVig/{usuario}/{exame}), segue em cada item da proposta (it.vig)
// e, aprovada com data futura, vira agendados/{alvo}/{exame} = { mn, alvoNome, de, para, vig, proposta, por, porId, em }.
// Um agendamento por exame e tabela: o novo substitui o anterior. No dia, o valor é sobreposto na leitura
// (sobreporAgendados) e o primeiro usuário com permissão grava de vez (efetivarAgendados).

const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeLocal = () => isoLocal(new Date());
const diasFrente = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoLocal(d); };
const proxMes = () => { const d = new Date(); return isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 1)); };
const vigFutura = v => !!v && v > hojeLocal();
const itFuturo = it => vigFutura(it?.vig);
const diaMes = v => v.slice(0, 4) === hojeLocal().slice(0, 4) ? dataBR(v).slice(0, 5) : dataBR(v);

// ── Visual ────────────────────────────────────────────────────
const chipVig = (txt, tit = '') => `<span class="vig-chip" title="${esc(tit)}"><i class="fa-solid fa-calendar-day"></i>${txt}</span>`;
// Data de um item de proposta ou rascunho, ao lado do exame
// decidida: proposta já aprovada/rejeitada (data passada não é aviso)
const tagVig = (v, decidida = false) => !v ? '' : decidida && !vigFutura(v) ? ' ' + chipVig(diaMes(v), `Vigência a partir de ${dataBR(v)}`) : vigFutura(v) ? ' ' + chipVig(diaMes(v), `Passa a valer em ${dataBR(v)}`)
  : ` <span class="vig-chip venc" title="A data ${dataBR(v)} já passou: vale ao aprovar"><i class="fa-solid fa-calendar-day"></i>${diaMes(v)}</span>`;
// Valor aprovado e agendado
const agendado = (alvo, k) => ESTADO.agendados?.[alvo]?.[k] || null;
function chipAgendado(alvo, k) {
  const a = agendado(alvo, k);
  return a && vigFutura(a.vig) ? chipVig(`${a.para != null ? fmt(a.para) : 'sai'} em ${diaMes(a.vig)}`, `Aprovado por ${a.por || '—'}: passa a valer em ${dataBR(a.vig)}`) : '';
}
const temAgendado = k => Object.keys(ESTADO.agendados || {}).some(a => chipAgendado(a, k));
// v: '' (ao aprovar) | data | undefined (como enviado, só com a opção enviado)
function htmlVig(v, fn, enviado = false) {
  const b = (val, rot, on, tit) => `<button type="button" class="${on ? 'on' : ''}" title="${tit}" onclick="${fn}(${val})">${rot}</button>`, pm = proxMes(), livre = !!v && v !== pm;
  return `<div class="pp-arred vig-sel"><span><i class="fa-solid fa-calendar-day"></i>Vigência</span><div class="seg">
    ${enviado ? b('undefined', 'Como enviado', v === undefined, 'Mantém a data de cada exame') : ''}
    ${b("''", 'Ao aprovar', v === '', 'Vale assim que for aprovado')}
    ${b(`'${pm}'`, diaMes(pm), v === pm, 'Dia 1º do próximo mês')}</div>
    <input type="date" class="${livre ? 'on' : ''}" min="${diasFrente(1)}" value="${livre ? esc(v) : ''}" title="Escolher data" onchange="if(this.value&&this.value<'2020')return;if(this.value&&this.value<='${hojeLocal()}'){toast('Escolha uma data futura','erro');this.value='';return}${fn}(this.value||'')"></div>`;
}

// ── Data no rascunho (por exame, com exceção por tabela) ──────────────────────────────
let VIG_RASC = {}, _vigUsuario = null, _vigCarga = null;
async function carregarVigRasc() {
  const u = usuarioAtual();
  if (!u) return;
  if (_vigUsuario !== u.id) {
    _vigUsuario = u.id;
    _vigCarga = DB.ler(`rascVig/${u.id}`).then(x => { VIG_RASC = x || {}; }, e => { _vigUsuario = null; throw e; });
  }
  await _vigCarga;
}
// Chaves: {exame} = data geral da ficha (Particular e tabelas) · {alvo}|{exame} = exceção (data ou 'agora' = ao aprovar).
// Data já vencida no rascunho = ao aprovar. Laboratórios e conveniados só usam a própria data.
const vigGeral = k => vigFutura(VIG_RASC[k]) ? VIG_RASC[k] : '';
const vigExc = (k, alvo) => { const x = VIG_RASC[`${alvo}|${k}`]; return !x ? '' : vigFutura(x) ? x : 'agora'; };
const vigEfetiva = (exc, geral) => exc === 'agora' ? '' : exc || geral || '';
const vigRasc = (k, alvo) => vigEfetiva(vigExc(k, alvo), ehLab(alvo) || ehConv(alvo) ? '' : vigGeral(k));
// Exceção a gravar para o alvo ficar com a data v ('' = ao aprovar); igual à geral: sem exceção
const excPara = (k, alvo, v) => (v || '') === (ehLab(alvo) || ehConv(alvo) ? '' : vigGeral(k)) ? '' : v || 'agora';
// Botão de data de um valor: calendário escolhe, raio = ao aprovar (quando a geral tem data), x volta à geral
function htmlVigBt(exc, geral, fn, a, b = '') {
  const c = val => `${fn}('${esc(a)}',${val}${b ? `,'${esc(b)}'` : ''})`;
  const cal = `<label class="vig-bt" title="Data de vigência só deste valor"><i class="fa-regular fa-calendar"></i><input type="date" min="${diasFrente(1)}" value="${exc && exc !== 'agora' ? esc(exc) : ''}" onclick="try{this.showPicker()}catch(e){}" onchange="if(!this.value||this.value<'2020')return;if(this.value<='${hojeLocal()}')return toast('Escolha uma data futura','erro');${c('this.value')}"></label>`;
  return `<span class="vig-it">${exc === 'agora' ? chipVig('ao aprovar', 'Só este valor vale ao aprovar') : exc ? chipVig(diaMes(exc), `Só este valor: vale em ${dataBR(exc)}`) : geral ? `<span class="vig-herda" title="Segue a vigência geral: ${dataBR(geral)}">${diaMes(geral)}</span>` : ''}${cal}${geral && !exc ? `<button type="button" class="vig-bt" title="Só este valor vale ao aprovar" onclick="${c("'agora'")}"><i class="fa-solid fa-bolt"></i></button>` : ''}${exc ? `<button type="button" class="vig-bt" title="Voltar à vigência geral" onclick="${c("''")}"><i class="fa-solid fa-xmark"></i></button>` : ''}</span>`;
}
async function gravarVigRasc(mapa) {
  const u = usuarioAtual(), upd = {};
  Object.entries(mapa).forEach(([k, v]) => {
    if ((VIG_RASC[k] || '') === (v || '')) return;
    if (v) VIG_RASC[k] = v; else delete VIG_RASC[k];
    upd[k] = v || null;
  });
  if (Object.keys(upd).length) await DB.mesclar(`rascVig/${u.id}`, upd);
}
// Exame sem nada em nenhum rascunho: a data não vale mais (chamar com todos os rascunhos carregados)
const limparVigRasc = () => gravarVigRasc(Object.fromEntries(Object.keys(VIG_RASC).filter(x => { const i = x.indexOf('|'), a = x.slice(0, Math.max(i, 0));
  // exceção de rascunho ainda não carregado fica como está
  return i < 0 ? !emRascExame(x) : !!_rascCarregado[a] && !(x.slice(i + 1) in rasc(a)); }).map(k => [k, ''])));

// ── Aprovação ─────────────────────────────────────────────────
// Data escolhida por quem aprova para a proposta ou o lote inteiro (undefined = como enviado)
let _vigAprov, _vigAprovId = null;
const vigDecisao = id => { if (_vigAprovId !== id) { _vigAprovId = id; _vigAprov = undefined; } return _vigAprov; };
const vigItem = (it, id) => _vigAprovId === id && _vigAprov !== undefined ? _vigAprov || null : it.vig || null;
const comVig = (itens, id) => Object.fromEntries(Object.entries(itens || {}).map(([k, it]) => [k, { ...it, vig: vigItem(it, id) }]));
function definirVigAprov(v) {
  _vigAprov = v;
  const el = document.getElementById('vig-aprov');
  if (el) el.innerHTML = htmlVigAprov();
}
let _vigAprovItens = [];   // [{ alvo, k, it }] do que está aberto
function htmlVigAprov() {
  const ls = _vigAprovItens.map(x => ({ ...x, v: vigItem(x.it, _vigAprovId) })), venc = ls.filter(x => x.v && !vigFutura(x.v)).length, fut = ls.filter(x => vigFutura(x.v)).length;
  const troca = ls.filter(x => chipAgendado(x.alvo, x.k)), sub = troca.filter(x => vigFutura(x.v)).length, fica = troca.length - sub;
  const a = (c, ic, t) => `<div class="alert ${c}" style="margin-top:8px"><i class="fa-solid ${ic}"></i><div>${t}</div></div>`;
  return htmlVig(_vigAprov, 'definirVigAprov', true)
    + (fut ? `<div class="hint" style="margin-top:6px"><i class="fa-solid fa-circle-info"></i> ${fut} preço(s) com data futura: ao aprovar ficam agendados e o atual segue valendo até lá.</div>` : '')
    + (venc ? a('a', 'fa-triangle-exclamation', `${venc} preço(s) com data que já passou: passam a valer ao aprovar.`) : '')
    + (sub ? a('a', 'fa-calendar-day', `${sub} preço(s) já têm valor agendado: este agendamento substitui o anterior.`) : '')
    + (fica ? a('x', 'fa-calendar-day', `${fica} preço(s) têm valor agendado para depois: continua agendado (cancele no sino, aba Agendados).`) : '');
}
const txtPublicados = (n, ag) => ag >= n && n ? `${n} preço(s) agendados` : ag ? `${n - ag} preço(s) publicados · ${ag} agendados` : `${n} preço(s) publicados`;

// ── No dia ────────────────────────────────────────────────────
const agendadosLista = () => Object.entries(ESTADO.agendados || {}).flatMap(([alvo, o]) => Object.entries(o || {}).map(([k, a]) => ({ ...a, alvo, k })));
const caminhoPreco = (alvo, k) => alvo === 'particular' ? `${CAMINHOS.exames}/${k}/precoPraticado` : ehLab(alvo) ? `${CAMINHOS.laboratorios}/${alvo.slice(4)}/precos/${k}`
  : ehConv(alvo) ? `${CAMINHOS.conveniados}/${alvo.slice(5)}/precos/${k}` : `${CAMINHOS.tabelas}/${alvo}/precos/${k}`;
// Leitura: valor vencido já aparece valendo, mesmo antes de alguém gravar
function sobreporAgendados() {
  agendadosLista().forEach(a => {
    if (vigFutura(a.vig) || !ESTADO.exames[a.k]) return;
    if (a.alvo === 'particular') { if (a.para != null) { ESTADO.exames[a.k].precoPraticado = a.para; ESTADO.exames[a.k].uniPend = true; } return; }
    const dono = ehLab(a.alvo) ? ESTADO.laboratorios[a.alvo.slice(4)] : ehConv(a.alvo) ? ESTADO.conveniados[a.alvo.slice(5)] : ESTADO.tabelas[a.alvo];
    if (!dono) return;
    if (a.para == null) { if (dono.precos) delete dono.precos[a.k]; } else (dono.precos ||= {})[a.k] = a.para;
  });
}
// Gravação: tudo num update só e com chave de histórico fixa, então dois usuários ao mesmo tempo gravam o mesmo resultado
let _efetivando = false;
async function efetivarAgendados() {
  if (_efetivando || SIM.ativo || !usuarioAtual() || !(pode('tabelas', 'editar') || pode('tabelas', 'aprovar'))) return;
  const venc = agendadosLista().filter(a => !vigFutura(a.vig));
  if (!venc.length) return;
  _efetivando = true;
  try {
    for (const x of venc) {
      // confere no servidor: pode já ter sido efetivado, cancelado ou reagendado
      const a = await DB.ler(`agendados/${x.alvo}/${x.k}`);
      if (!a || vigFutura(a.vig)) continue;
      const agora = DB.agora(), upd = { [`agendados/${x.alvo}/${x.k}`]: null };
      if (ESTADO.exames[x.k] && ctxAlvo(x.alvo)) {
        const de = await DB.ler(caminhoPreco(x.alvo, x.k));
        upd[caminhoPreco(x.alvo, x.k)] = a.para ?? null;
        if (x.alvo === 'particular') {
          upd[`${CAMINHOS.exames}/${x.k}/uniPend`] = true;   // sem valor no UniLab também entra em "Atualizar no UniLab"
          upd[`${CAMINHOS.exames}/${x.k}/atualizadoEm`] = agora;
          upd[`${CAMINHOS.exames}/${x.k}/atualizadoPor`] = a.por || '—';
        }
        upd[`historicoExames/${x.k}/vig_${a.proposta}_${a.vig}`] = {
          descricao: `${a.alvoNome}: ${de != null ? fmt(de) : 'fora da tabela'} → ${a.para != null ? fmt(a.para) : 'retirado da tabela'} (vigência de ${dataBR(a.vig)})`,
          proposta: a.proposta || null, usuario: a.por || '—', usuarioId: a.porId || null, em: agora };
      }
      await DB.mesclar('/', upd);
    }
  } catch (e) { console.warn('Vigência: não foi possível efetivar agora', e?.message); }
  finally { _efetivando = false; }
}
// Virada do dia com o sistema aberto
let _vigDia = hojeLocal();
setInterval(() => {
  if (!usuarioAtual()) return;
  if (_vigDia !== hojeLocal()) { _vigDia = hojeLocal(); sobreporAgendados(); _ouvintes.forEach(fn => fn('agendados')); }
  efetivarAgendados();
}, 60000);

// ── Sino: aba Agendados ───────────────────────────────────────
const agendadosFuturos = () => agendadosLista().filter(a => vigFutura(a.vig) && ESTADO.exames[a.k]).sort((a, b) => a.vig.localeCompare(b.vig) || String(a.mn).localeCompare(String(b.mn)));
function sinoPainelAgendados() {
  const ls = agendadosFuturos(), ap = pode('tabelas', 'aprovar');
  return `<div class="sino-l">${ls.slice(0, SINO_MAX).map(a => `<div class="sino-it" style="cursor:default">
      <span class="sino-ex" style="--c:#3b82f6"><i class="fa-solid fa-calendar-day"></i></span>
      <span class="sino-c"><span class="sino-t"><b class="mn">${esc(a.mn)}</b><em>${dataBR(a.vig)}</em></span>
        <span class="sino-s">${esc(a.alvoNome)} · ${esc(ESTADO.exames[a.k].descricao || '')}</span>
        <span class="sino-m"><span>${a.de != null ? fmt(a.de) : 'fora'} → <b>${a.para != null ? fmt(a.para) : 'retirar'}</b></span><span title="Aprovado por"><i class="fa-solid fa-user"></i>${esc(a.por || '—')}</span></span>
        ${ap ? `<span class="vig-ac"><input type="date" min="${diasFrente(1)}" value="${esc(a.vig)}" title="Reagendar" onchange="reagendar('${esc(a.alvo)}','${esc(a.k)}',this.value)"><button type="button" class="btn sm perigo-txt" onclick="cancelarAgendado('${esc(a.alvo)}','${esc(a.k)}')"><i class="fa-solid fa-ban"></i>Cancelar</button></span>` : ''}</span></div>`).join('')
    || '<div class="sino-vazio"><i class="fa-solid fa-calendar-check"></i><b>Nada agendado</b><span>Preços aprovados com data futura aparecem aqui.</span></div>'}</div>
    <div class="sino-f"><span>${ls.length > SINO_MAX ? `Mostrando ${SINO_MAX} de ${num(ls.length, 0)}` : 'No dia, o exame passa para Atualizar no UniLab'}</span></div>`;
}
function abrirAgendados() {
  _sinoAba = 'agenda';
  if (!_sinoAberto) alternarSino();
  else document.getElementById('sino-pan').innerHTML = sinoPainel();
}
const redesenharSinoAg = () => { atualizarSino(); };
const histAgenda = (a, k, txt) => ({ [`historicoExames/${k}/${DB.novaChave('historicoExames')}`]: { descricao: `${a.alvoNome}: ${txt}`, proposta: a.proposta || null, usuario: usuarioAtual().nome, usuarioId: usuarioAtual().id, em: DB.agora() } });
async function reagendar(alvo, k, v) {
  const a = agendado(alvo, k);
  if (!a || !pode('tabelas', 'aprovar')) return;
  if (v && v < '2020') return;   // ano ainda sendo digitado
  if (!vigFutura(v)) { toast('Escolha uma data futura', 'erro'); return redesenharSinoAg(); }
  if (v === a.vig) return;
  await DB.mesclar('/', { [`agendados/${alvo}/${k}/vig`]: v, ...histAgenda(a, k, `${a.para != null ? fmt(a.para) : 'retirada'} reagendado de ${dataBR(a.vig)} para ${dataBR(v)}`) });
  registrar('tabelas', `${a.alvoNome}: ${a.mn} reagendado para ${dataBR(v)}`);
  redesenharSinoAg();
  toast(`${a.mn}: vale em ${dataBR(v)}`);
}
async function cancelarAgendado(alvo, k) {
  const a = agendado(alvo, k);
  if (!a || !pode('tabelas', 'aprovar')) return;
  const ok = await confirmar({ titulo: 'Cancelar o agendamento?', perigo: true, botao: 'Cancelar agendamento', cancelar: 'Voltar',
    texto: `<b>${esc(a.mn)}</b> · ${esc(a.alvoNome)}: ${a.para != null ? fmt(a.para) : 'retirada'} em ${dataBR(a.vig)} não vai mais valer. O preço atual continua.` });
  if (ok !== true) return;
  await DB.mesclar('/', { [`agendados/${alvo}/${k}`]: null, ...histAgenda(a, k, `agendamento de ${a.para != null ? fmt(a.para) : 'retirada'} para ${dataBR(a.vig)} cancelado`) });
  registrar('tabelas', `${a.alvoNome}: agendamento de ${a.mn} cancelado`);
  redesenharSinoAg();
  toast('Agendamento cancelado');
}
