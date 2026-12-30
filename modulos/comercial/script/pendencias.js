// ═══════════════════════════════════════════════════════════════
// pendencias.js — Itens que impedem um preço confiável
// ═══════════════════════════════════════════════════════════════

const PEND_POR_PAG = 50;
let pendAba = 'custo', pendPag = 1;

// ── Repreçar ──────────────────────────────────────────────────
// Preços com margem abaixo do piso, na Particular e em todas as tabelas ativas (uma linha por preço), e exames
// vinculados a item que saiu da tabela do apoio (uma linha por exame). Só leitura, calculado do que já está em
// memória e guardado até um dado do cálculo mudar. O histórico do apoio só explica o custo de antes.
// Ficam fora: exame inativo, preço simbólico, tabela inativa, laboratórios apoiados e conveniados (só contados).
const rep = { filtro: '', tab: '', apoio: '', lote: '' };
const REP_DADOS = ['parametros', 'custosFixos', 'setores', 'exames', 'reagentes', 'insumosCQ', 'consumiveis', 'apoios', 'tabelas', 'particular', 'agendados'];
let _repGuardado = null, _repFora = null;
aoAtualizar(ch => { if (REP_DADOS.includes(ch)) _repGuardado = null; if (REP_DADOS.includes(ch) || ch === 'laboratorios' || ch === 'conveniados') _repFora = null; });
// Quem está vendo e em que dia: muda o que aparece sem mudar os dados
const repContexto = () => { const u = usuarioAtual(); return [hojeISO(), u?.id, !!u?.admin, JSON.stringify(u?.setores ?? null), pode('tabelas')].join('|'); };
const repMesmo = (g, chaves) => g && g.ctx === repContexto() && chaves.every((k, i) => ESTADO[k] === g.refs[i]);

const REP_FILTROS = {
  '':      { t: 'Todos',                   ic: 'fa-list',            dica: '',                                                                      f: () => true },
  baixo:   { t: 'Abaixo do piso',          ic: 'fa-circle-xmark',    dica: 'margem menor que o piso da tabela, com ou sem mudança de custo',        f: x => x.baixo },
  prej:    { t: 'Prejuízo',                ic: 'fa-arrow-trend-down', dica: 'o preço não cobre custo e imposto',                                     f: x => x.c.lucro < 0 },
  passou:  { t: 'Passou a ficar abaixo',   ic: 'fa-circle-down',     dica: 'com o custo de antes, o preço de hoje ficava acima do piso',            f: x => x.baixo && x.passou },
  estava:  { t: 'Já estava',               ic: 'fa-clock-rotate-left', dica: 'abaixo do piso também com o custo de antes, ou sem mudança de custo no histórico do apoio', f: x => x.baixo && !x.passou },
  origem:  { t: 'Custo sem origem',        ic: 'fa-link-slash',      dica: 'o item vinculado saiu da tabela do apoio (uma linha por exame)',        f: x => x.sem }
};

// Alterações de cada item no histórico do apoio, da mais recente: { chave: [{ …item, em }] }
const _histItens = new WeakMap();
function histItensApoio(apoioId) {
  const h = ESTADO.apoios?.[apoioId]?.historico;
  if (!h) return {};
  let m = _histItens.get(h);
  if (!m) {
    m = {};
    lista(h, (a, b) => (b.em || 0) - (a.em || 0)).forEach(l => Object.entries(l.itens || {}).forEach(([k, x]) => (m[k] ??= []).push({ ...x, em: l.em })));
    _histItens.set(h, m);
  }
  return m;
}
// Custo do teste antes da última mudança que já vale: { valor, em } | null quando o histórico não sabe
function custoAntesApoio({ apoioId, chave: k }) {
  const hs = histItensApoio(apoioId)[k] || [], p = ESTADO.apoios?.[apoioId]?.precos?.[k];
  // item que saiu: o custo de antes é o último que a tabela deu
  if (!p || p.inativo) {
    const futuro = p?.vigencia > hojeISO() && p.anterior, h = hs.find(x => x.de != null || x.para != null);
    const valor = p ? (futuro ? p.anterior.preco : p.preco) : h ? h.para ?? h.de : null;
    return valor != null ? { valor, em: p?.inativoEm || h?.em || null } : null;
  }
  const atual = precoApoio(apoioId, k).valor;
  let alvo = atual;
  for (const h of hs) {
    if (h.de == null || h.para == null || !precoDifere(h.de, h.para) || precoDifere(h.para, alvo) || h.vigPara > hojeISO()) continue;
    // o preço trocado nem tinha entrado em vigor: procura o que valia antes dele
    if (h.vigDe && h.vigDe > isoLocal(new Date(h.em || 0))) { alvo = h.de; continue; }
    return precoDifere(h.de, atual) ? { valor: h.de, em: h.em } : null;
  }
  return null;
}
const custoSemOrigem = e => { const v = e.vinculoApoio, p = v && ESTADO.apoios?.[v.apoioId]?.precos?.[v.chave]; return !!v && (!p || !!p.inativo); };

function reprecos() {
  if (repMesmo(_repGuardado, REP_DADOS)) return _repGuardado;
  const alvos = ['particular', ...(pode('tabelas') ? tabelasLista(false).map(t => t.id) : [])].map(ctxAlvo), linhas = [];
  examesVisiveis().forEach(e => {
    if (e.ativo === false) return;
    const sem = custoSemOrigem(e), antes = e.vinculoApoio ? custoAntesApoio(e.vinculoApoio) : null;
    // o mesmo exame e preço com o custo de antes
    const e0 = antes && { ...e, vinculoApoio: null, reagenteId: null, custoTeste: antes.valor };
    alvos.forEach(cx => {
      const preco = cx.salvo(e.id), origem = sem && !!cx.base;
      // preço simbólico não é avaliado (sem margem nem piso), mas o custo sem origem aparece assim mesmo
      const simb = precoSimbolico(preco);
      if ((simb || preco == null) && !origem) return;
      const c = calcular(e, simb ? null : preco, cx.tab), baixo = c.status === 'r';
      if (!baixo && !origem) return;
      const c0 = e0 && calcular(e0, simb ? null : preco, cx.tab);
      linhas.push({ e, cx, c, c0, preco, baixo, sem: origem, em: antes?.em, passou: baixo && !!c0 && c0.status !== 'r' });
    });
  });
  // maior prejuízo primeiro; sem margem (sem custo ou sem preço) no fim
  linhas.sort((a, b) => (a.c.margem ?? 9) - (b.c.margem ?? 9) || a.e.mn.localeCompare(b.e.mn));
  return _repGuardado = { ctx: repContexto(), refs: REP_DADOS.map(k => ESTADO[k]), linhas, alvos };
}

// Valores de laboratórios apoiados e conveniados abaixo do piso: só a quantidade (custo e piso calculados uma vez por tabela e exame)
function reprecosFora() {
  const chaves = [...REP_DADOS, 'laboratorios', 'conveniados'];
  if (!pode('tabelas')) return 0;
  if (repMesmo(_repFora, chaves)) return _repFora.n;
  const base = {}, imp = parametro('imposto');
  let n = 0;
  [...Object.keys(ESTADO.laboratorios).map(id => 'lab:' + id), ...Object.keys(ESTADO.conveniados).map(id => 'conv:' + id)].forEach(a => {
    const cx = ctxAlvo(a);
    if (cx.ent.ativo === false) return;
    const porExame = base[cx.tab?.id || ''] ??= {};
    Object.entries(cx.ent.precos || {}).forEach(([k, p]) => {
      const e = ESTADO.exames[k];
      if (!p || precoSimbolico(p) || !e || e.ativo === false || !exameVisivel(e)) return;
      const c = porExame[k] ??= calcular({ id: k, ...e }, null, cx.tab);
      if (!c.semCusto && (p - c.custo - p * imp) / p < c.min) n++;
    });
  });
  _repFora = { ctx: repContexto(), refs: chaves.map(k => ESTADO[k]), n };
  return n;
}

// Linhas de um lote do histórico do apoio: itens que mudaram de custo (ou saíram) nele e hoje estão na lista
function reprecosDoLote(apoioId, loteId) {
  const l = lotesHistApoio(apoioId).find(x => x.id === loteId || x.ids?.includes(loteId));
  if (!l) return [];
  const precos = ESTADO.apoios[apoioId]?.precos || {}, saiu = new Set(), mudou = new Set();
  (l.dia ? l.itens.map(x => [x.k, x]) : Object.entries(l.itens || {})).forEach(([k, x]) => {
    if (x.tipo === 'inativado') saiu.add(k);
    // só a vigência mudou, ou o preço novo ainda não vale: o custo de hoje não vem deste lote
    else if (x.de == null || (precoDifere(x.de, x.para) && !(x.vigPara > hojeISO())) || (x.tipo === 'reativado' && !precoDifere(x.de, x.para))) mudou.add(k);
  });
  // a primeira importação não lista os itens: vale para todos os que entraram nela
  if (l.primeira) Object.entries(precos).forEach(([k, p]) => { if ((p.desde || 0) <= l.em) mudou.add(k); });
  return reprecos().linhas.filter(x => { const v = x.e.vinculoApoio; return v?.apoioId === apoioId && (custoSemOrigem(x.e) ? saiu : mudou).has(v.chave); });
}
// Botão "N preços para revisar" (fim da importação e lotes do Histórico do apoio)
function botaoReprecar(apoioId, loteId) {
  const n = loteId && pode('pendencias') ? reprecosDoLote(apoioId, loteId).length : 0;
  return n ? `<button type="button" class="btn sm rep-btn" title="Abrir Pendências › Repreçar com os preços deste lote" onclick="event.preventDefault();event.stopPropagation();abrirReprecar({ apoio: '${esc(apoioId)}', lote: '${esc(loteId)}' })"><i class="fa-solid ${PENDENCIAS.min.icone}"></i>${num(n, 0)} ${n === 1 ? 'preço' : 'preços'} para revisar</button>` : '';
}
function abrirReprecar(f = {}) {
  Object.assign(rep, { filtro: '', tab: '', apoio: '', lote: '' }, f);
  pendAba = 'min'; pendPag = 1;
  irPara('pendencias');
}
function filtrarReprecar(f) { Object.assign(rep, f); pendPag = 1; renderPendencias(); }

// Linhas com os filtros de tabela e lote aplicados (os chips contam sobre elas)
function reprecosFiltrados() {
  const r = reprecos();
  if (rep.tab && !r.alvos.some(cx => cx.alvo === rep.tab)) rep.tab = '';
  if (rep.lote && !lotesHistApoio(rep.apoio).some(l => l.id === rep.lote || l.ids?.includes(rep.lote))) rep.apoio = rep.lote = '';
  return (rep.lote ? reprecosDoLote(rep.apoio, rep.lote) : r.linhas).filter(x => !rep.tab || x.cx.alvo === rep.tab);
}
const nomeLoteApoio = l => l.tipo === 'importacao' ? `Importação de ${dataHora(l.em)}` : `À mão em ${new Date(l.em || 0).toLocaleDateString('pt-BR')}`;
function popsReprecar() {
  if (!document.getElementById('pop-reptab')) return;
  const criar = (id, valor, cfg) => { delete POPS[id]; criarPop(id, { padrao: '', limpavel: true, ...cfg }); POPS[id].valor = valor; desenharBotaoPop(id); };
  const r = reprecos(), nTab = {};
  r.linhas.forEach(x => { nTab[x.cx.alvo] = (nTab[x.cx.alvo] || 0) + 1; });
  criar('pop-reptab', rep.tab, { rotulo: 'Tabela', icone: 'fa-table-list',
    opcoes: [{ valor: '', rotulo: 'Todas as tabelas', icone: 'fa-table-list', qtd: r.linhas.length }, ...r.alvos.map(cx => ({ valor: cx.alvo, rotulo: cx.nome, icone: cx.icone, cor: cx.cor, qtd: nTab[cx.alvo] || 0 }))],
    aoMudar: v => filtrarReprecar({ tab: v }) });
  // lotes com algo a revisar hoje, e o escolhido
  const lotes = Object.keys(ESTADO.apoios).filter(a => ESTADO.setores[a]).flatMap(a => lotesHistApoio(a).map(l => ({ a, l, n: reprecosDoLote(a, l.id).length, sel: a === rep.apoio && (l.id === rep.lote || !!l.ids?.includes(rep.lote)) }))).filter(x => x.n || x.sel);
  criar('pop-replote', rep.lote ? `${rep.apoio}|${lotes.find(x => x.sel)?.l.id}` : '', { rotulo: 'Lote do apoio', icone: 'fa-clock-rotate-left',
    opcoes: [{ valor: '', rotulo: 'Todos os lotes', icone: 'fa-clock-rotate-left' }, ...lotes.map(x => ({ valor: `${x.a}|${x.l.id}`, rotulo: nomeLoteApoio(x.l), desc: x.l.arquivo || '', grupo: ESTADO.setores[x.a].nome, icone: x.l.tipo === 'importacao' ? 'fa-file-import' : 'fa-hand', qtd: x.n }))],
    aoMudar: v => { const [apoio, lote] = v ? v.split('|') : ['', '']; filtrarReprecar({ apoio, lote }); } });
}

function htmlLinhaReprecar(x) {
  const { e, cx, c, c0 } = x, mudou = c0?.custo != null && precoDifere(c0.custo, c.custo);
  const custo = mudou ? `<span title="${esc(`${x.sem ? 'Item saiu da tabela' : 'Custo do teste mudou'}${x.em ? ` em ${dataHora(x.em)}` : ''} · antes: ${composicaoCusto(c0)}${c.semCusto ? '' : ` · agora: ${composicaoCusto(c)}`}`)}"><span class="muted">${fmt(c0.custo)}</span> → <b>${c.semCusto ? 'sem custo' : fmt(c.custo)}</b></span>` : celulaCusto(c);
  return `<tr class="row" onclick="abrirFicha('${e.id}')"><td class="mn">${esc(e.mn)}${iconesExame(e)}${x.sem ? ' <i class="fa-solid fa-link-slash flag" style="color:var(--amber)" title="Custo sem origem: o item vinculado saiu da tabela do apoio"></i>' : ''}</td><td class="desc" title="${esc(e.descricao)}">${esc(e.descricao)}</td>
    <td class="rep-tab"><i class="fa-solid ${esc(cx.icone)}" style="color:${esc(cx.cor)}"></i> ${esc(cx.nome)}</td><td class="num">${custo}</td><td class="num">${fmt(x.preco)}</td>
    <td class="num">${c.margem == null ? '—' : `<b style="color:${STATUS[c.status].cor}">${pct(c.margem)}</b>`}${c.lucro < 0 ? ' <i class="fa-solid fa-arrow-trend-down flag" style="color:var(--red)" title="Prejuízo: o preço não cobre custo e imposto"></i>' : ''}</td><td class="num muted">${pct(c.min)}</td><td class="num">${fmt(c.minimo)}</td>
    <td class="acts"><button title="Abrir ficha"><i class="fa-solid fa-chevron-right"></i></button></td></tr>`;
}

function mapaPendencias() {
  const m = {};
  Object.keys(PENDENCIAS).forEach(k => { m[k] = []; });
  m.min = reprecos().linhas;
  examesVisiveis().forEach(e => {
    const c = calcular(e);
    pendenciasExame(e, c).forEach(k => m[k].push({ e, c }));
  });
  return m;
}

function renderPendencias() {
  const m = mapaPendencias();
  // Repreçar só abre por escolha: vazia, continua nela em vez de pular para outra categoria
  if (pendAba !== 'min' && !m[pendAba]?.length) pendAba = Object.keys(PENDENCIAS).find(k => m[k].length) || pendAba;
  const reprecar = pendAba === 'min', noFiltro = reprecar ? reprecosFiltrados() : [];
  const itens = reprecar ? noFiltro.filter(REP_FILTROS[rep.filtro].f) : m[pendAba] || [];
  const n = Math.max(1, Math.ceil(itens.length / PEND_POR_PAG));
  if (pendPag > n) pendPag = n;
  const pag = itens.slice((pendPag - 1) * PEND_POR_PAG, pendPag * PEND_POR_PAG);
  const col = {
    custo: ['Setor', x => tagSetor(x.e.setorId)],
    setor: ['Origem', x => x.e.origem === 'apoio' ? 'Apoio' : 'Interno'],
    preco: ['Setor', x => tagSetor(x.e.setorId)],
    sist:  ['Praticado', x => fmt(x.e.precoPraticado)],
    div:   ['Sistema → Praticado', x => `${fmt(x.e.precoSistema)} → <b>${fmt(x.e.precoPraticado)}</b>`],
    hier:  ['Quebra', x => quebrasHierarquia(x.e.id).map(q => esc(textoQuebra(q))).join('<br>')]
  }[pendAba];
  const nFora = reprecar ? reprecosFora() : 0;
  const tabela = reprecar ? `<div class="toolbar rep-filtros"><div class="chips sem-pad">${Object.entries(REP_FILTROS).map(([k, f]) => `<button class="chip ${rep.filtro === k ? 'on' : ''}" title="${esc(f.dica)}" onclick="filtrarReprecar({ filtro: '${k}' })"><i class="fa-solid ${f.ic}"></i>${f.t} <b>${num(noFiltro.filter(f.f).length, 0)}</b></button>`).join('')}</div>
        <div id="pop-reptab"></div><div id="pop-replote"></div></div>
      <div class="tbl-wrap rep-lista"><table><thead><tr><th>MN</th><th>Descrição</th><th>Tabela</th><th class="num" title="Custo total: antes → agora, quando o histórico do apoio sabe">Custo</th><th class="num">Preço</th><th class="num">Margem</th><th class="num" title="Margem mínima da tabela para este custo">Piso</th><th class="num" title="Menor preço que atinge o piso">Preço mínimo</th><th></th></tr></thead>
      <tbody>${pag.map(htmlLinhaReprecar).join('') || `<tr><td colspan="9">${vazio('fa-circle-check', 'Nenhum preço com estes filtros')}</td></tr>`}</tbody></table></div>`
    : `<div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>MN</th><th>Descrição</th><th class="${pendAba === 'div' ? 'num' : ''}">${col[0]}</th><th></th></tr></thead>
      <tbody>${pag.map(x => `<tr class="row" onclick="abrirFicha('${x.e.id}')"><td class="mn">${esc(x.e.mn)}${iconesExame(x.e)}</td><td class="desc" title="${esc(x.e.descricao)}">${esc(x.e.descricao)}</td>
        <td class="${pendAba === 'div' ? 'num' : ''}">${col[1](x)}</td><td class="acts"><button title="Abrir ficha"><i class="fa-solid fa-chevron-right"></i></button></td></tr>`).join('')
        || `<tr><td colspan="4">${vazio('fa-circle-check', 'Nenhuma pendência nesta categoria')}</td></tr>`}</tbody></table></div>`;
  const total = new Set(Object.values(m).flat().map(x => x.e.id)).size;

  document.getElementById('s-pendencias').innerHTML = `
    <div class="h-row"><div><h2>Pendências</h2><p>${total} exame(s) com algo que impede um preço confiável</p></div></div>
    <div class="card">
      <div class="tabs">${Object.entries(PENDENCIAS).map(([k, p]) => `<button class="tab ${k === pendAba ? 'on' : ''}" onclick="pendAba='${k}';pendPag=1;renderPendencias()"><i class="fa-solid ${p.icone}"></i>${p.nome}<span class="n ${m[k].length ? '' : 'zero'}">${m[k].length}</span></button>`).join('')}</div>
      <div class="pend-desc"><i class="fa-solid fa-circle-info"></i>${PENDENCIAS[pendAba].desc}</div>
      ${tabela}
      <div class="foot">${paginacao(itens.length, pendPag, PEND_POR_PAG, 'paginaPendencias')}</div>
      ${nFora ? `<div class="hint rep-obs">Fora desta lista: ${num(nFora, 0)} valor(es) de laboratórios apoiados e conveniados abaixo do piso.</div>` : ''}
    </div>`;
  // a barra de categorias rola na horizontal: mantém a aberta à vista
  const abas = document.querySelector('#s-pendencias .tabs'), on = abas.querySelector('.tab.on');
  if (on) abas.scrollLeft = Math.max(0, on.getBoundingClientRect().right - abas.getBoundingClientRect().right + 18);
  if (reprecar) popsReprecar();
  desenharBadgePendencias();   // contador igual ao que a tela acabou de mostrar
}
function paginaPendencias(p) { pendPag = p; renderPendencias(); }

// Contador no menu: o mesmo total da aba Repreçar. Chamado a cada mudança no banco: espera 400 ms e junta as
// que vierem nesse intervalo. Conta com o dado do momento em que roda, e mudança posterior marca nova contagem.
let _badgePend = null;
function atualizarBadgePendencias() {
  if (!pode('pendencias')) return desenharBadgePendencias();   // sem acesso: tira o número já, sem calcular
  _badgePend ??= setTimeout(desenharBadgePendencias, 400);
}
function desenharBadgePendencias() {
  clearTimeout(_badgePend); _badgePend = null;
  const a = document.querySelector('#nav a[data-s="pendencias"]');
  if (!a) return;
  const n = pode('pendencias') ? reprecos().linhas.length : 0;
  a.querySelector('.badge')?.remove();
  if (n) a.insertAdjacentHTML('beforeend', `<span class="badge" title="Preços para revisar (Repreçar)">${n}</span>`);
}
