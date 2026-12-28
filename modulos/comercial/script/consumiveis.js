// ═══════════════════════════════════════════════════════════════
// consumiveis.js — Consumíveis (Custos → Consumíveis) — COMERCIAL LAMIC
// ═══════════════════════════════════════════════════════════════
//
//   consumiveis/{id}                    nome, descrição e valor por unidade
//   exames/{chave}/consumiveis/{id}     quantidade usada no exame
//   custo no exame = valor do cadastro × quantidade (consumiveisExame, calc.js)
//
// O exame guarda só a quantidade: alterar o valor no cadastro recalcula todos os exames que usam.
// Os antigos "custos adicionais" (exames/{chave}/extras) continuam no custo até serem convertidos aqui.

let buscaCons = '';

const examesDoConsumivel = id => lista(ESTADO.exames, (a, b) => String(a.mn).localeCompare(String(b.mn))).filter(e => e.consumiveis?.[id] > 0);
// Consumíveis custam centavos ou frações: até 4 casas
const fmtUnit = v => v == null || isNaN(v) ? '—' : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const campoUnit = v => v == null || isNaN(v) ? '' : Number(v).toFixed(4).replace(/0{1,2}$/, '');
const arredUnit = v => Math.round(v * 10000) / 10000;

function htmlConsumiveis() {
  return `<div id="cons-legado">${htmlLegadoConsumiveis()}</div><div class="card">
    <div class="toolbar">
      <div class="search"><i class="fa-solid fa-magnifying-glass"></i><input id="q-cons" value="${esc(buscaCons)}" placeholder="Buscar consumível…" oninput="buscaCons=this.value;desenharConsumiveis()"></div>
      <span class="formula"><i class="fa-solid fa-calculator"></i>custo no exame = valor × quantidade usada</span>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Consumível</th><th class="num">Valor por unidade</th><th class="num">Exames</th><th>Atualizado</th><th></th></tr></thead>
      <tbody id="cons-body"></tbody></table></div></div>`;
}

function desenharConsumiveis() {
  const el = document.getElementById('cons-body');
  if (!el) return;
  const editar = pode('custos', 'editar'), usos = {};
  Object.values(ESTADO.exames || {}).forEach(e => Object.entries(e.consumiveis || {}).forEach(([id, q]) => { if (q > 0) usos[id] = (usos[id] || 0) + 1; }));
  const cs = lista(ESTADO.consumiveis, porNome).filter(c => contem(c.nome + ' ' + (c.descricao || ''), buscaCons));
  el.innerHTML = cs.map(c => `<tr>
      <td><div class="ucell"><span class="po-ic" style="--c:var(--cyan)"><i class="fa-solid fa-box-open"></i></span><div>${esc(c.nome)}${c.descricao ? `<div class="s">${esc(c.descricao)}</div>` : ''}</div></div></td>
      <td class="num"><div class="price-in"><span>R$</span><input type="number" step="any" min="0" value="${campoUnit(c.valor)}" ${editar ? '' : 'disabled'} onfocus="this.select()" onchange="salvarValorConsumivel('${c.id}', this)"></div></td>
      <td class="num">${usos[c.id] || 0}</td>
      <td class="muted" style="font-size:12px">${dataHora(c.atualizadoEm)}</td>
      <td class="acts"><button title="${editar ? 'Editar' : 'Ver'}" onclick="abrirConsumivel('${c.id}')"><i class="fa-solid ${editar ? 'fa-pen' : 'fa-eye'}"></i></button>${pode('custos', 'excluir') ? `<button title="Excluir" onclick="excluirConsumivel('${c.id}')"><i class="fa-solid fa-trash"></i></button>` : ''}</td></tr>`).join('')
    || `<tr><td colspan="5">${vazio('fa-box-open', Object.keys(ESTADO.consumiveis || {}).length ? 'Nenhum consumível encontrado'
      : '<b>Nenhum consumível cadastrado</b><br>Cadastre aqui e depois adicione aos exames pela ficha do exame (Custos → Consumíveis).')}</td></tr>`;
}

async function salvarValorConsumivel(id, input) {
  const c = ESTADO.consumiveis[id], v = numBR(input.value);
  if (!c) return toast('Consumível excluído por outro usuário', 'erro');
  if (!(v >= 0)) { input.value = campoUnit(c.valor); return toast('Valor inválido', 'erro'); }
  const valor = arredUnit(v), antes = c.valor;
  if (valor === antes) return;
  await DB.mesclar(`${CAMINHOS.consumiveis}/${id}`, { valor, atualizadoEm: DB.agora(), atualizadoPor: usuarioAtual().nome });
  registrar('consumiveis', `Consumível ${c.nome}: ${fmtUnit(antes)} → ${fmtUnit(valor)}`, { antes: { valor: antes }, depois: { valor } });
  toast(`${c.nome} atualizado · ${examesDoConsumivel(id).length} exame(s) recalculados`);
}

// ── Cadastro ──────────────────────────────────────────────────
let _csEd = null;
function abrirConsumivel(id) {
  const c = id ? ESTADO.consumiveis[id] : null, editar = pode('custos', id ? 'editar' : 'criar'), exs = id ? examesDoConsumivel(id) : [];
  if (id && !c) return toast('Consumível excluído por outro usuário', 'erro');
  _csEd = { id: id || null };
  _fxPausa = null;
  abrirGaveta({
    sobre: id ? 'Consumível' : 'Novo consumível', titulo: c ? c.nome : 'Cadastrar consumível',
    meta: c ? `<span class="tag"><i class="fa-solid fa-link"></i>${exs.length} exame(s)</span><span class="tag"><i class="fa-solid fa-clock"></i>${dataHora(c.atualizadoEm)}</span>` : '',
    corpo: `<div class="form-col">
      ${campo('cs-nome', 'Nome', c?.nome || '', { tipo: 'text', ph: 'Ex.: Tubo EDTA 4 mL', desab: !editar })}
      ${campo('cs-desc', 'Descrição', c?.descricao || '', { tipo: 'text', ph: 'Opcional: marca, fornecedor, embalagem…', desab: !editar })}
      ${campo('cs-valor', 'Valor por unidade', c ? campoUnit(c.valor) : '', { pre: 'R$', ph: '0,00', dica: 'aceita até 4 casas decimais. Ex.: caixa de R$ 35,00 com 100 unidades = 0,35', desab: !editar })}
      ${id ? `<div class="sec-t"><i class="fa-solid fa-flask-vial"></i>Exames que usam</div><div class="casc">${exs.slice(0, 40).map(e =>
        `<div class="casc-r"><div class="lft"><span class="mn">${esc(e.mn)}</span><div class="s">${esc(e.descricao || '')}</div></div><span class="v">${num(e.consumiveis[id], 3)} × ${fmtUnit(c.valor)} = ${fmt(e.consumiveis[id] * (c.valor || 0))}</span></div>`).join('')
        || '<div class="casc-r muted">Nenhum exame. Adicione pela ficha do exame (Custos → Consumíveis).</div>'}${exs.length > 40 ? `<div class="casc-r muted">+ ${exs.length - 40} exames</div>` : ''}</div>` : ''}
    </div>`,
    rodape: `<button class="btn" onclick="clicarForaGaveta()">${editar ? 'Cancelar' : 'Fechar'}</button>
      ${editar ? '<button class="btn pri" onclick="gravarConsumivel()"><i class="fa-solid fa-floppy-disk"></i>Salvar</button>' : ''}`
  });
}

async function gravarConsumivel() {
  const nome = valorCampo('cs-nome').trim(), v = numCampo('cs-valor'), edId = _csEd.id;
  if (!nome) return toast('Informe o nome', 'erro');
  if (!(v >= 0)) return toast('Informe um valor válido', 'erro');
  if (lista(ESTADO.consumiveis).some(c => c.id !== edId && normalizar(c.nome) === normalizar(nome))) return toast(`Já existe um consumível chamado ${nome}`, 'erro');
  const antes = edId ? ESTADO.consumiveis[edId] : null;
  if (edId && !antes) return toast('Consumível excluído por outro usuário', 'erro');
  const id = edId || DB.novaChave(CAMINHOS.consumiveis);
  const dados = { nome, descricao: valorCampo('cs-desc').trim() || null, valor: arredUnit(v), atualizadoEm: DB.agora(), atualizadoPor: usuarioAtual().nome };
  await DB.mesclar(`${CAMINHOS.consumiveis}/${id}`, dados);
  registrar('consumiveis', `Consumível ${nome} ${edId ? 'alterado' : 'cadastrado'}`, { antes, depois: { nome, valor: dados.valor } });
  // cadastrado a partir da ficha: já vale nela, sem esperar o dado voltar do banco
  if (_fxPausa) {
    ESTADO.consumiveis = { ...ESTADO.consumiveis, [id]: { ...dados, atualizadoEm: Date.now() } };
    voltarFichaReagente();
    _fx.consumiveis = { ..._fx.consumiveis, [id]: 1 };
    desenharCustoTeste(); atualizarFicha();
    return toast(`${nome} cadastrado e adicionado: salve a ficha para gravar no exame`);
  }
  fecharGaveta();
  toast(`${nome} salvo${edId ? ` · ${examesDoConsumivel(id).length} exame(s) recalculados` : ''}`);
}

async function excluirConsumivel(id) {
  const c = ESTADO.consumiveis[id], n = examesDoConsumivel(id).length;
  if (!c) return;
  if (n) return toast(`${c.nome} é usado em ${n} exame(s): retire antes na ficha do exame`, 'aviso');
  const ok = await confirmar({ titulo: `Excluir ${c.nome}?`, botao: 'Excluir', perigo: true });
  if (!ok) return;
  // outro usuário pode ter adicionado a um exame enquanto a confirmação estava aberta
  if (examesDoConsumivel(id).length) return toast(`${c.nome} acabou de ser usado em um exame: não foi excluído`, 'aviso');
  await DB.remover(`${CAMINHOS.consumiveis}/${id}`);
  registrar('consumiveis', `Consumível ${c.nome} excluído`, { antes: c });
  toast(`${c.nome} excluído`);
}

// ── Ficha do exame: Custo do teste → Consumíveis ──────────────
const mudancasConsumiveis = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])]
  .map(id => ({ id, de: a?.[id] || null, para: b?.[id] || null })).filter(m => m.de !== m.para);
const textoMudConsumiveis = (a, b) => 'Consumíveis: ' + mudancasConsumiveis(a, b).map(m => {
  const n = ESTADO.consumiveis[m.id]?.nome || 'consumível excluído';
  return m.para == null ? `${n} retirado` : m.de == null ? `${n} × ${num(m.para, 3)}` : `${n} ${num(m.de, 3)} → ${num(m.para, 3)}`;
}).join(', ');

function desenharConsumiveisFicha(el) {
  const editar = pode('exames', 'editar');
  el.innerHTML = `<div class="casc" id="fx-cons"></div>
    ${editar ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><div id="pop-fxcons" style="flex:1;min-width:220px"></div>
      ${pode('custos', 'criar') ? '<button type="button" class="btn sm" onclick="novoConsumivelFicha()"><i class="fa-solid fa-plus"></i>Novo consumível</button>' : ''}</div>` : ''}`;
  desenharLinhasConsumiveis();
  if (!editar) return;
  const st = criarPop('pop-fxcons', {
    rotulo: 'Adicionar consumíveis', titulo: 'Consumíveis do exame', icone: 'fa-box-open', busca: 'Buscar consumível…', multi: true, semInverter: true,
    opcoes: () => [{ valor: '', rotulo: Object.keys(ESTADO.consumiveis || {}).length ? 'Nenhum' : 'Nenhum cadastrado', icone: 'fa-ban', cor: 'var(--gray)' },
      ...lista(ESTADO.consumiveis, porNome).map(c => ({ valor: c.id, rotulo: c.nome, icone: 'fa-box-open', desc: `${c.descricao ? c.descricao + ' · ' : ''}${fmtUnit(c.valor)}` }))],
    // marcar inclui com quantidade 1; quem já estava mantém a quantidade
    aoMudar: ids => { _fx.consumiveis = Object.fromEntries(ids.map(id => [id, _fx.consumiveis?.[id] || 1])); desenharLinhasConsumiveis(); atualizarFicha(); desenharAbasCustoTeste(); }
  });
  st.inv = false;
  marcarPopConsumiveis();
}
function marcarPopConsumiveis() {
  const st = POPS['pop-fxcons'];
  if (!st || !document.getElementById('pop-fxcons')) return;
  st.valor = Object.keys(_fx.consumiveis || {});
  desenharBotaoPop('pop-fxcons');
}

function desenharLinhasConsumiveis() {
  const el = document.getElementById('fx-cons');
  if (!el) return;
  const editar = pode('exames', 'editar');
  const linhas = Object.entries(_fx.consumiveis || {}).map(([id, q]) => ({ id, q, c: ESTADO.consumiveis[id] })).sort((a, b) => porNome(a.c || {}, b.c || {}));
  const x = (acao, dica = 'Retirar do exame') => editar ? `<button class="pop-x" title="${dica}" onclick="${acao}"><i class="fa-solid fa-xmark"></i></button>` : '';
  el.innerHTML = linhas.map(({ id, q, c }) => `<div class="casc-r"><div class="lft"><i class="fa-solid fa-box-open"></i><div>${c ? esc(c.nome) : 'Consumível excluído do cadastro'}<div class="s">${c ? `${fmtUnit(c.valor)} por unidade` : 'não entra no custo'}</div></div></div>
      <div style="display:flex;align-items:center;gap:8px"><div class="price-in"><span>×</span><input type="number" step="any" min="0" style="width:52px" title="Quantidade usada no exame" value="${q}" ${editar && c ? '' : 'disabled'} onfocus="this.select()" oninput="qtdConsumivelFicha('${id}', this)" onchange="desenharLinhasConsumiveis()"></div>
        <span class="v" id="fx-cons-t-${id}" style="min-width:76px;justify-content:flex-end">${c ? fmt(q * (c.valor || 0)) : '—'}</span>${x(`retirarConsumivelFicha('${id}')`)}</div></div>`).join('')
    + _fx.extras.map((e, i) => `<div class="casc-r"><div class="lft"><i class="fa-solid fa-clock-rotate-left"></i><div>${esc(e.nome)}<div class="s">custo adicional antigo · converta em Custos → Consumíveis</div></div></div>
      <span class="v">${fmt(e.valor)} ${x(`_fx.extras.splice(${i},1);desenharLinhasConsumiveis();atualizarFicha();desenharAbasCustoTeste()`)}</span></div>`).join('')
    + (linhas.length || _fx.extras.length ? `<div class="casc-r tot"><div class="lft"><i class="fa-solid fa-equals"></i><div>Total em consumíveis</div></div><span class="v" id="fx-cons-tot"></span></div>`
      : '<div class="casc-r muted">Nenhum consumível neste exame</div>');
  totalConsumiveisFicha();
}
function totalConsumiveisFicha() {
  const t = document.getElementById('fx-cons-tot');
  if (t) t.textContent = fmt([...consumiveisExame(_fx), ...extrasExame(_fx)].reduce((s, x) => s + x.valor, 0));
}
// campo vazio ou zero: mantém a última quantidade válida (o campo volta a ela ao sair)
function qtdConsumivelFicha(id, input) {
  const q = Math.round(numBR(input.value) * 1000) / 1000;
  if (!(q > 0)) return;
  _fx.consumiveis = { ..._fx.consumiveis, [id]: q };
  document.getElementById(`fx-cons-t-${id}`).textContent = fmt(q * (ESTADO.consumiveis[id]?.valor || 0));
  totalConsumiveisFicha(); atualizarFicha();
}
function retirarConsumivelFicha(id) {
  const c = { ..._fx.consumiveis };
  delete c[id];
  _fx.consumiveis = c;
  desenharLinhasConsumiveis(); marcarPopConsumiveis(); desenharAbasCustoTeste(); atualizarFicha();
}
function novoConsumivelFicha() {
  const pausa = guardarFicha();
  abrirConsumivel();
  _fxPausa = pausa;
}

// ── Custos adicionais antigos → consumíveis ───────────────────
// Chave fixa por nome e valor: dois usuários convertendo ao mesmo tempo gravam o mesmo resultado, sem duplicar
const chaveLegado = (nome, valor) => `ad_${normalizar(nome).replace(/[^a-z0-9]+/g, '_').slice(0, 60)}_${Math.round(valor * 10000)}`;
// novos: { id: dados } dos consumíveis a criar (preenchido aqui). Devolve a id do consumível de mesmo nome e valor
function consumivelPara(nome, valor, novos) {
  const igual = c => normalizar(c.nome) === normalizar(nome);
  const achado = lista(ESTADO.consumiveis).find(c => igual(c) && Math.abs(c.valor - valor) < 0.00005);
  if (achado) return achado.id;
  const id = chaveLegado(nome, valor);
  if (!novos[id]) {
    const repetido = [...Object.values(ESTADO.consumiveis || {}), ...Object.values(novos)].some(igual);
    novos[id] = { nome: repetido ? `${nome} (${fmtUnit(valor)})` : nome, valor: arredUnit(valor) };
  }
  return id;
}
const comLegado = () => lista(ESTADO.exames).filter(e => extrasExame(e).length);

function htmlLegadoConsumiveis() {
  const n = comLegado().length;
  if (!n) return '';
  const pd = pode('custos', 'criar') && pode('exames', 'editar');
  return `<div class="alert a"><i class="fa-solid fa-clock-rotate-left"></i><div><b>${n} exame(s) com custos adicionais antigos.</b> Eles continuam somando no custo. Converta para virarem consumíveis, com quantidade 1 e o mesmo valor.
    ${pd ? '<div style="margin-top:8px"><button class="btn sm" onclick="converterLegado()"><i class="fa-solid fa-right-left"></i>Converter em consumíveis</button></div>' : ''}</div></div>`;
}

async function converterLegado() {
  const planejar = () => {
    const novos = {}, exs = comLegado().map(e => {
      const cons = { ...e.consumiveis };
      extrasExame(e).forEach(x => { const id = consumivelPara(x.nome, x.valor, novos); cons[id] = (cons[id] || 0) + 1; });
      return { e, cons };
    });
    return { novos, exs };
  };
  const p0 = planejar();
  if (!p0.exs.length) return toast('Nada para converter');
  const ok = await confirmar({ titulo: 'Converter em consumíveis?', icone: 'fa-right-left', botao: 'Converter',
    texto: `${p0.exs.length} exame(s) passam a usar consumíveis no lugar dos custos adicionais. O custo total de cada exame não muda.`
      + `<span class="fx-conf">${Object.values(p0.novos).slice(0, 12).map(c => `<span><b>${esc(c.nome)}</b><i>novo · ${fmtUnit(c.valor)}</i></span>`).join('')}${Object.keys(p0.novos).length > 12 ? `<span><i>+ ${Object.keys(p0.novos).length - 12}</i></span>` : ''}</span>` });
  if (ok !== true) return;
  // refaz com os dados de agora: outro usuário pode ter alterado enquanto a confirmação estava aberta
  const { novos, exs } = planejar(), u = usuarioAtual(), upd = {};
  if (!exs.length) return toast('Já convertido por outro usuário');
  Object.entries(novos).forEach(([id, c]) => { upd[`${CAMINHOS.consumiveis}/${id}`] = { ...c, atualizadoEm: DB.agora(), atualizadoPor: u.nome }; });
  exs.forEach(({ e, cons }) => {
    mudancasConsumiveis(e.consumiveis, cons).forEach(m => { upd[`${CAMINHOS.exames}/${e.id}/consumiveis/${m.id}`] = m.para; });
    upd[`${CAMINHOS.exames}/${e.id}/extras`] = null;
    upd[`historicoExames/${e.id}/${DB.novaChave('historicoExames')}`] = { descricao: 'Custos adicionais convertidos em consumíveis', usuario: u.nome, usuarioId: u.id, em: DB.agora() };
  });
  await DB.mesclar('/', upd);
  registrar('consumiveis', `Custos adicionais de ${exs.length} exame(s) convertidos em consumíveis`, { antes: Object.fromEntries(exs.map(({ e }) => [e.id, extrasExame(e)])) });
  toast(`${exs.length} exame(s) convertidos`);
}
