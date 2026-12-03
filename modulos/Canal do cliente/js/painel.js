/* Tela Configurações.
   - Abas de DADOS, que são de um setor: Planilhas (envio, meses, prévia e histórico), WhatsApp (Meta), Metas e Backup.
     Hoje elas existem para o Canal do Cliente (data-setor="cc" no index.html) e gravam só na pasta do CC (ND()).
     Quem tem mais de um setor escolhe qual está configurando no seletor "Dados do setor"; quem não tem o setor não vê as abas dele.
   - Área Gerais: Backup. Usuários e permissões ficam no Portal do Colaborador (grupos, permissões canal_*).
   A marcação (HTML) está no index.html, em <div id="sx">. Cada aba só aparece se o nível da pessoa tiver a função (L.pode). */
(function(){
"use strict";
const L = window.LAMIC, {$, esc, nf, mL, dBR, p2} = L;
let pendentes = [], workFinal = null;
const NUVEM = () => !!L.modoNuvem;
const ND = () => L.nuvem.dadosDe("cc");                 // leitura e gravação na pasta do Canal do Cliente

/* ---------- área das configurações: Gerais (backup) ou Dados (planilhas, WhatsApp, metas) ---------- */
const AREAS = {
  dados:{titulo:"Dados", info:"cfgDados", sub:"O que alimenta o relatório de cada setor: planilhas, números do WhatsApp e metas. Escolha o setor abaixo.", txt:"Planilhas, WhatsApp e metas de um setor."},
  gerais:{titulo:"Gerais", info:"cfgGerais", sub:"Cópia de segurança. Usuários e permissões são os do Portal do Colaborador.", txt:"Backup."}
};
let areaSel = "dados";
function pintarArea(){
  const A = AREAS[areaSel];
  $("#sxTt").textContent = A.titulo; $("#sxTp").textContent = A.sub; $("#sxAreaTxt").textContent = A.txt;
  // o "i" ao lado do título explica a área aberta
  const i = $("#sxT .info-i"); if(i){ i.dataset.ik = A.info; i.setAttribute("aria-label", "O que é: " + A.titulo); }
  document.querySelectorAll("#sxAreaSeg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.a === areaSel)));
  // só aparece para escolher quando a pessoa tem abas nas duas áreas
  $("#sxArea").hidden = !(areaTem("dados") && areaTem("gerais"));
}
function trocarArea(a){
  if(!AREAS[a] || a === areaSel) return;
  areaSel = a; try { sessionStorage.setItem("lamic-sx-area", a); } catch(e){}
  pintarArea(); pintarSetor(); pintarAbas(); mostrarAba(primeiraAba());
}

/* ---------- setor que está sendo configurado (só na área Dados) ---------- */
let setorSel = null;
const meusSetores = () => Object.keys(L.SETORES).filter(g => L.temGrupo(g));
function pintarSetor(){
  const meus = meusSetores(), box = $("#sxSetor"); if(!box) return;
  box.hidden = meus.length < 2 || areaSel !== "dados";   // um setor só: a barra de setor não aparece
  if(!meus.length) return;
  const S = L.SETORES[setorSel];
  // um setor só: mostra apenas de quem são os dados; mais de um: botões para trocar
  $("#sxSetorSeg").innerHTML = meus.length > 1 ? meus.map(g => `<button type="button" data-g="${g}" aria-pressed="${g === setorSel}">${esc(L.SETORES[g].nome)}</button>`).join("") : `<b class="sx-setor-um">${esc(S.nome)}</b>`;
  $("#sxSetorTxt").textContent = S.pronto ? "As abas de dados abaixo são só deste setor." : "Este setor ainda não tem fonte de dados.";
}
function trocarSetor(g){
  if(!L.SETORES[g] || !L.temGrupo(g)) return;
  setorSel = g; try { sessionStorage.setItem("lamic-sx-setor", g); } catch(e){}
  pintarSetor(); pintarAbas(); mostrarAba(primeiraAba());
}
const abas = () => [...document.querySelectorAll(".sx-tabs button")];
function pintarAbas(){ abas().forEach(b => { b.hidden = !abaLiberada(b); }); }

// abrir(4) vindo de fora (aviso amarelo, depois de salvar): vai para a área onde a aba está
function abrir(aba){ if(L.irPara) L.irPara("config");
  const b = aba && document.querySelector(`.sx-tabs button[data-sx="${aba}"]`);
  if(b && b.dataset.area && b.dataset.area !== areaSel && podeAba(b)) trocarArea(b.dataset.area);
  mostrarAba(aba || primeiraAba()); }
// aba de dados: só no setor escolhido (data-setor="cc") ou, se o setor ainda não está pronto, a aba "@breve"
const doSetor = b => { const s = b.dataset.setor; if(!s) return true; if(!setorSel) return false;
  return s === "@breve" ? !L.SETORES[setorSel].pronto : (s === setorSel && L.SETORES[setorSel].pronto); };
// a pessoa pode usar a aba? (nível, setor e, nas abas que só existem com Firebase, o modo) — sem olhar a área aberta
const podeAba = b => { if(!doSetor(b)) return false;
  if(b.dataset.grupo && !L.temGrupo(b.dataset.grupo)) return false;
  if(b.dataset.nuvem && !NUVEM()) return false;
  const p = b.dataset.perm || ""; return p === "@admin" ? (L.sessao && L.sessao.perfil === "admin" && NUVEM()) : p.split(" ").some(f => L.pode(f)); };
const areaTem = a => abas().some(b => b.dataset.area === a && podeAba(b));
const abaLiberada = b => b.dataset.area === areaSel && podeAba(b);
// primeira aba liberada; 0 = nenhuma (aí nenhum painel é mostrado, em vez de abrir uma aba que a pessoa não pode ver)
function primeiraAba(){ const b = [...document.querySelectorAll(".sx-tabs button")].find(x => !x.hidden); return b ? +b.dataset.sx : 0; }
L.abrirConfig = abrir;
L.sxFalha = err => falha(err); L.sxAba = n => mostrarAba(n);
function mostrarAba(n){
  const alvo = document.querySelector(`.sx-tabs button[data-sx="${n}"]`); if(!alvo || alvo.hidden) n = primeiraAba();
  document.querySelectorAll(".sx-tabs button").forEach(b => b.setAttribute("aria-selected", String(+b.dataset.sx === +n)));
  document.querySelectorAll(".sx-p").forEach(p => p.hidden = +p.dataset.sxp !== +n);
  $("#sxSemAba").hidden = !!+n;
  try { sessionStorage.setItem("lamic-sx-aba", String(n)); } catch(e){}
}
// Depois de salvar, recarrega a página (o relatório recalcula tudo) e reabre o painel na mesma aba
function recarregar(aba){ try { sessionStorage.setItem("lamic-sx-reabrir", String(aba)); } catch(e){} location.reload(); }
function falha(err){ alert("Não foi possível salvar: " + (L.nuvem && L.nuvem.msgErro ? L.nuvem.msgErro(err) : (err && err.message || err))); }
// modo de teste: grava no navegador; com Firebase: a ação "nuvem" grava direto no banco
async function salvarERecarregar(aba, nuvem){ try { if(NUVEM()){ if(nuvem) await nuvem(); } else await L.salvar(); recarregar(aba); } catch(err){ falha(err); } }
// Map(protocolo -> atendimento) -> {"aaaa-mm": bloco compactado} só dos meses pedidos
function blocosMes(mapa, meses){
  const por = {}; meses.forEach(k => por[k] = new Map());
  for(const [p,r] of mapa){ const k = r[0].slice(0,7); if(por[k]) por[k].set(p, r); }
  const out = {}; meses.forEach(k => out[k] = por[k].size ? L.compactar(por[k]) : null); return out;
}

/* ---------- 1. Planilha do mês ---------- */
/* Listas "Meses no relatório" e "Planilhas enviadas": filtro de data (De – até), 5 linhas por página e recolher/mostrar.
   O filtro e a página de cada lista ficam em LST; a marcação (filtro, tabela e rodapé) está no index.html. */
const POR_PAG = 5, LST = {meses:{pag:0, de:"", ate:""}, envios:{pag:0, de:"", ate:""}, wpp:{pag:0, de:"", ate:""}};   // wpp = "Meses registrados" da aba WhatsApp
const ID_LST = {meses:"Meses", envios:"Envios", wpp:"Wm"}, PINTA_LST = {meses:() => tabelaMeses(), envios:() => tabelaEnvios(), wpp:() => listaW()};
// De – até da lista, já em ordem (se a pessoa inverter as datas, vale do menor para o maior)
const faixa = q => { let {de, ate} = LST[q]; if(de && ate && de > ate) [de, ate] = [ate, de]; return [de, ate]; };
// as 5 linhas da página atual (a página é ajustada quando o filtro deixa menos páginas)
function pagina(q, lista){ const S = LST[q], pags = Math.max(1, Math.ceil(lista.length / POR_PAG));
  S.pag = Math.min(Math.max(0, S.pag), pags - 1); S.pags = pags; return lista.slice(S.pag * POR_PAG, (S.pag + 1) * POR_PAG); }
// embaixo da tabela: botões de página (quando há mais de 5) e, com filtro ligado, quantos o filtro deixou passar
function rodape(q, n, total, um, varios){ const S = LST[q], id = ID_LST[q], filtrado = !!(S.de || S.ate);
  $("#sx" + id + "F").hidden = !total;
  $("#sx" + id + "P").innerHTML = (n > POR_PAG ? `<button type="button" class="sx-b2" data-pg="-1" ${S.pag ? "" : "disabled"}>‹ Anterior</button><span class="sx-sub">Página ${nf(S.pag + 1)} de ${nf(S.pags)}</span><button type="button" class="sx-b2" data-pg="1" ${S.pag < S.pags - 1 ? "" : "disabled"}>Próxima ›</button>` : "") +
    (filtrado && total ? `<span class="sx-sub">Filtro: ${nf(n)} de ${nf(total)} ${total === 1 ? um : varios}</span>` : ""); }
const diaLocal = iso => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const listasFechadas = () => { try { return JSON.parse(localStorage.getItem("lamic-sx-listas") || "{}"); } catch(e){ return {}; } };
function ligarListas(){
  Object.keys(LST).forEach(q => { const id = ID_LST[q], f = $("#sx" + id + "F"), S = LST[q];
    f.addEventListener("change", e => { const k = e.target.dataset.f; if(k !== "de" && k !== "ate") return; S[k] = e.target.value; S.pag = 0; PINTA_LST[q](); });
    f.addEventListener("click", e => { if(e.target.dataset.f !== "limpar") return; S.de = S.ate = ""; S.pag = 0; f.querySelectorAll("input").forEach(i => i.value = ""); PINTA_LST[q](); });
    $("#sx" + id + "P").addEventListener("click", e => { const b = e.target.closest("button[data-pg]"); if(!b) return; S.pag += +b.dataset.pg; PINTA_LST[q](); }); });
  // recolher/mostrar: lembra neste navegador como a pessoa deixou
  document.querySelectorAll("details.sx-lista").forEach(d => { if(listasFechadas()[d.dataset.lista]) d.open = false;
    d.addEventListener("toggle", () => { const f = listasFechadas(); f[d.dataset.lista] = !d.open; try { localStorage.setItem("lamic-sx-listas", JSON.stringify(f)); } catch(e){} }); });
}
function tabelaMeses(){
  const porMes = {};
  for(const [p,r] of L.MAPA){ const k = r[0].slice(0,7); const o = porMes[k] || (porMes[k] = {n:0, bot:0, ini:r[0], fim:r[0]});
    o.n++; if(L.classeLinha(r) === "bot") o.bot++;   // n = todas as conversas; bot = BOT (Resultados)
    if(r[0] < o.ini) o.ini = r[0]; if(r[0] > o.fim) o.fim = r[0]; }
  const msg = new Set(L.DADOS.mensagens.map(m => m.mes));
  const todos = Object.keys(porMes).sort().reverse();
  if(!todos.length){ $("#sxMeses").innerHTML = '<p class="sx-sub" style="padding:10px 12px">Nenhum mês ainda. Adicione a primeira planilha acima.</p>'; rodape("meses", 0, 0, "mês", "meses"); return; }
  const [de, ate] = faixa("meses"), filtrados = todos.filter(k => (!de || k >= de) && (!ate || k <= ate));
  const ks = pagina("meses", filtrados); rodape("meses", filtrados.length, todos.length, "mês", "meses");
  if(!ks.length){ $("#sxMeses").innerHTML = '<p class="sx-sub" style="padding:10px 12px">Nenhum mês nesse período.</p>'; return; }
  $("#sxMeses").innerHTML = `<table><thead><tr><th>Mês</th><th>Atendimentos</th><th>BOT (Resultados)</th><th>Período</th><th>WhatsApp</th>${NUVEM() ? "<th>Atualizado</th>" : ""}<th></th></tr></thead><tbody>${
    ks.map(k => { const o = porMes[k], inc = o.ini.slice(8) !== "01" || +o.fim.slice(8) !== L.fimDoMes(k);
      return `<tr><td>${mL(k)}</td><td>${nf(o.n)}</td><td>${nf(o.bot)}</td><td>${dBR(o.ini)} a ${dBR(o.fim)}${inc ? ' <span class="sx-av">incompleto</span>' : ""}</td><td>${msg.has(k) ? '<span class="sx-okt">✓</span>' : '<span class="sx-av">falta</span>'}</td>${NUVEM() ? `<td class="sx-quem">${(m => m ? `${m.atualizado_em ? new Date(m.atualizado_em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}) : ""}${m.por ? "<br>" + esc(m.por) : ""}` : "")((L.MESES_NUVEM||{})[k])}</td>` : ""}<td><button type="button" data-ver-mes="${k}">Ver linhas</button>${L.pode("apagar_mes") ? ` <button type="button" data-rm-mes="${k}">Apagar mês</button>` : ""}</td></tr>`; }).join("")
  }</tbody></table>`;
}
/* Prévia: as linhas de um mês como ficaram no relatório (já lidas e tratadas), com busca e páginas */
const PREV_TAM = 50; let prevMes = null, prevPag = 0, prevBusca = "";
function previa(){
  const el = $("#sxPrevia"); if(!prevMes){ el.hidden = true; return; }
  const q = prevBusca.trim().toLowerCase();
  let rs = []; for(const [p,r] of L.MAPA) if(r[0].startsWith(prevMes)) rs.push([p,r]);
  rs.sort((a,b) => a[1][0] < b[1][0] ? -1 : a[1][0] > b[1][0] ? 1 : a[1][1] - b[1][1]);
  const total = rs.length;
  if(q) rs = rs.filter(([p,r]) => (p + " " + (r[2]||"sem atendente") + " " + r[3] + " " + L.CLASSES[L.classeLinha(r)] + " " + r[4] + " " + r[5] + " " + (r[8]||"")).toLowerCase().includes(q));
  const pags = Math.max(1, Math.ceil(rs.length / PREV_TAM)); prevPag = Math.min(prevPag, pags - 1);
  const fat = rs.slice(prevPag * PREV_TAM, (prevPag + 1) * PREV_TAM);
  el.hidden = false;
  el.innerHTML = `<div class="sx-prev-top"><h3>Prévia de ${mL(prevMes)}</h3><span class="sx-sub">${nf(rs.length)}${q ? " de " + nf(total) : ""} linhas · como o sistema leu a planilha</span>
      <input type="search" id="sxPrevBusca" placeholder="Buscar protocolo, atendente, fila, status…" value="${esc(prevBusca)}" aria-label="Buscar na prévia"><button type="button" class="sx-b2" id="sxPrevX">Fechar prévia</button></div>
    <div class="sx-tbl"><table><thead><tr><th>Data</th><th>Hora</th><th>Protocolo</th><th>Atendente</th><th>Fila</th><th>Classificação</th><th>Canal</th><th>Status</th><th>Nota</th><th>Tempo (min)</th><th>Motivo</th></tr></thead><tbody>${
      fat.map(([p,r]) => { const cl = L.classeLinha(r); return `<tr${cl === "bot" ? ' class="sx-bot"' : ""}><td>${dBR(r[0])}</td><td>${p2(r[1])}h</td><td>${esc(p)}</td><td>${r[2] ? esc(r[2]) : '<span class="flat">sem atendente</span>'}</td><td>${esc(r[3])}</td><td><span class="sx-cl sx-cl-${cl}">${esc(L.CLASSES[cl])}</span></td><td>${esc(r[4])}</td><td>${esc(r[5])}</td><td>${r[6] ?? "—"}</td><td>${r[7] ?? "—"}</td><td>${esc(r[8] || "—")}</td></tr>`; }).join("") || '<tr><td colspan="11">Nenhuma linha encontrada.</td></tr>'}</tbody></table></div>
    <div class="sx-acts"><button type="button" class="sx-b2" id="sxPrevA" ${prevPag ? "" : "disabled"}>‹ Anterior</button><span class="sx-sub">Página ${nf(prevPag + 1)} de ${nf(pags)}</span><button type="button" class="sx-b2" id="sxPrevP" ${prevPag < pags - 1 ? "" : "disabled"}>Próxima ›</button><span class="sx-sub">Linhas em cinza = BOT (Resultados): o BOT resolveu sozinho. Classificação = como o sistema leu cada conversa (ⓘ de Meses no relatório).</span></div>`;
  $("#sxPrevX").onclick = () => { prevMes = null; previa(); };
  $("#sxPrevA").onclick = () => { prevPag--; previa(); };
  $("#sxPrevP").onclick = () => { prevPag++; previa(); };
  const b = $("#sxPrevBusca"); b.oninput = () => { prevBusca = b.value; prevPag = 0; previa(); const n = $("#sxPrevBusca"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
}
// Histórico das planilhas enviadas (Firebase: todos os envios; modo de teste: os deste navegador)
function tabelaEnvios(){
  const todos = NUVEM() ? (L.ENVIOS || []) : (L.estado.arquivos || []).slice().reverse();
  const [de, ate] = faixa("envios"), filtrados = todos.filter(e => { const d = diaLocal(e.em); return (!de || (d && d >= de)) && (!ate || (d && d <= ate)); });
  const ev = pagina("envios", filtrados); rodape("envios", filtrados.length, todos.length, "envio", "envios");
  if(todos.length && !ev.length){ $("#sxEnvios").innerHTML = '<p class="sx-sub" style="padding:10px 12px">Nenhuma planilha enviada nesse período.</p>'; return; }
  $("#sxEnvios").innerHTML = ev.length ? `<table><thead><tr><th>Quando</th><th>Arquivo</th><th>Atendimentos</th><th>Período</th>${NUVEM() ? "<th>Enviado por</th>" : ""}</tr></thead><tbody>${ev.map(e => `<tr><td>${e.em ? new Date(e.em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}) : "—"}</td><td>${esc(e.nome)}</td><td>${nf(e.protocolos)}</td><td>${e.ini ? dBR(e.ini) + " a " + dBR(e.fim) : "—"}</td>${NUVEM() ? `<td>${esc(e.por || "")}</td>` : ""}</tr>`).join("")}</tbody></table>` : '<p class="sx-sub" style="padding:10px 12px">Nenhuma planilha enviada ainda.</p>';
}
function linhaDif(nome, a, b, casas, suf, maiorMelhor){
  const fa = a==null ? "—" : nf(a,casas) + suf, fb = b==null ? "—" : nf(b,casas) + suf;
  let d = "";
  if(a!=null && b!=null){ const f = Math.pow(10,casas), x = Math.round(b*f)/f - Math.round(a*f)/f, sd = suf === "%" ? " p.p." : suf;
    d = Math.abs(x) < 1e-9 ? '<span class="flat">sem mudança</span>' : `<span class="${(x > 0) === maiorMelhor ? "sx-okt" : "sx-av"}">${x > 0 ? "▲ +" : "▼ "}${nf(x,casas)}${sd}</span>`; }
  return `<tr><td>${nome}</td><td>${fa}</td><td>${fb}</td><td>${d}</td></tr>`;
}
function blocoMes(k, o){
  const cab = `<b>${mL(k)}</b>: ${nf(o.n)} atendimentos no arquivo (${dBR(o.ini)} a ${dBR(o.fim)})`;
  if(!o.antes) return `<li>${cab}. <span class="sx-okt">Mês novo</span>, nada é sobrescrito.</li>`;
  const nada = !o.novos && !o.alterados && !o.sai.length;
  const res = nada ? '<span class="flat">O arquivo é igual ao que já está no relatório: nada muda.</span>' :
    [o.novos && `${nf(o.novos)} novos`, o.alterados && `${nf(o.alterados)} atualizados (mudou status, nota, atendente ou tempo)`,
     o.sai.length && `<span class="sx-av">${nf(o.sai.length)} saem</span> (estavam no relatório nesses dias e não estão no arquivo)`, o.iguais && `${nf(o.iguais)} iguais`].filter(Boolean).join(" · ");
  return `<li>${cab}.<br><span class="sx-av">⚠ ${mL(k)} já tem dados: este arquivo vai SOBRESCREVER os dias de ${dBR(o.corte && o.corte === o.ini ? o.ini.slice(0,8) + p2(+o.ini.slice(8) + 1) : o.ini)} a ${dBR(o.fim)}.</span>${o.corte ? `<br>O arquivo foi cortado no limite de 5.000 linhas, então o dia ${dBR(o.corte)} veio incompleto: nesse dia ele só acrescenta, não apaga nada.` : ""}<br>${res}
    ${nada ? "" : `<div class="sx-tbl" style="margin-top:8px"><table><thead><tr><th>${mL(k)}</th><th>Antes</th><th>Depois</th><th>Mudança</th></tr></thead><tbody>
      ${linhaDif("Total de atendimentos", o.antes.total, o.depois.total, 0, "", true)}
      ${linhaDif("Atendimentos da equipe", o.antes.equipe, o.depois.equipe, 0, "", true)}
      ${linhaDif("Avaliação média", o.antes.nota, o.depois.nota, 2, "", true)}
      ${linhaDif("Pesquisas respondidas", o.antes.taxa, o.depois.taxa, 1, "%", true)}
      ${linhaDif("Tempo mediano", o.antes.tma, o.depois.tma, 0, " min", false)}
      ${linhaDif("Equipe não atendeu", o.antes.naoAtend, o.depois.naoAtend, 1, "%", false)}
      ${linhaDif("Cliente encerrou", o.antes.cliEnc, o.depois.cliEnc, 1, "%", false)}
    </tbody></table></div>`}</li>`;
}
function preview(){
  const el = $("#sxPrev");
  if(!pendentes.length){ el.innerHTML = ""; return; }
  const ok = pendentes.filter(a => !a.erro), soma = f => ok.reduce((s,a) => s + Object.values(a.an.porMes).reduce((t,o) => t + f(o), 0), 0);
  const nNov = soma(o => o.novos), nAlt = soma(o => o.alterados), nSai = soma(o => o.sai.length), sobres = ok.some(a => a.an.meses.some(k => a.an.porMes[k].antes));
  el.innerHTML = pendentes.map(a => `<div class="sx-file"><div class="nm">${esc(a.nome)}</div>${
      a.erro ? `<div class="sx-av">${esc(a.erro)}</div>` :
      `<div>${nf(a.an.n)} atendimentos de ${dBR(a.an.ini)} a ${dBR(a.an.fim)}</div>
       <ul>${a.an.meses.map(k => blocoMes(k, a.an.porMes[k])).join("")}</ul>
       ${a.an.avisos.map(t => `<div class="sx-av">⚠ ${t}</div>`).join("")}
       ${a.an.infos.length ? `<ul>${a.an.infos.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}`}</div>`).join("") +
    `<div class="sx-acts">${ok.length ? `<button type="button" class="sx-b" id="sxAdd">${!nNov && !nAlt && !nSai ? "Salvar (nada muda)" : `${sobres ? "Sobrescrever e salvar" : "Adicionar ao relatório"} (${[nNov && `${nf(nNov)} novos`, nAlt && `${nf(nAlt)} atualizados`, nSai && `${nf(nSai)} saem`].filter(Boolean).join(", ")})`}</button>` : ""}<button type="button" class="sx-b2" id="sxCanc">Cancelar</button></div>`;
  const add = $("#sxAdd");
  if(add) add.onclick = async () => {
    add.disabled = true; add.textContent = "Salvando…";
    try {
      const resumo = L.aplicarImportacao(ok);
      if(NUVEM()){
        const meses = [...new Set(ok.flatMap(a => a.an.meses))];
        await ND().salvarMeses(blocosMes(workFinal, meses), ok.map(a => ({nome:a.nome, protocolos:a.an.n, ini:a.an.ini, fim:a.an.fim, meses, em:new Date().toISOString()})));
      } else await L.salvar();
      try { sessionStorage.setItem("lamic-sx-ok", JSON.stringify(resumo)); } catch(e){}
      recarregar(1);
    } catch(err){ falha(err); add.disabled = false; }
  };
  $("#sxCanc").onclick = () => { pendentes = []; preview(); };
}
async function receber(files){
  $("#sxPrev").innerHTML = '<div class="sx-file">Lendo planilha…</div>';
  pendentes = []; const work = new Map(L.MAPA); workFinal = work;
  for(const f of [...files].sort((a,b) => a.name.localeCompare(b.name))){
    try { const a = await L.lerXlsx(f); a.an = L.analisar(a, work); pendentes.push(a); }
    catch(err){ pendentes.push({nome:f.name, erro:err.message || String(err)}); }
  }
  preview();
}

/* ---------- 2. WhatsApp (Meta) ---------- */
const CAMPOS_W = ["enviadas","entregues","recebidas","marketing","servico","gratuitas","pagas","pagMkt","pagSrv","usd","usdMkt","usdSrv","cotacao"];
// Aceita "27.542", "27542", "3,81", "3.81", "R$ 5,12"
function numBR(s){
  s = String(s ?? "").trim().replace(/\s|R\$|US\$|\$/g,""); if(!s) return null;
  if(s.includes(",") && s.includes(".")) s = s.replace(/\./g,"").replace(",",".");
  else if(s.includes(",")) s = s.replace(",",".");
  else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,"");
  const v = parseFloat(s); return isNaN(v) ? NaN : v;
}
const fmtCampo = (k,v) => v==null ? "" : (["usd","usdMkt","usdSrv","cotacao"].includes(k) ? String(v).replace(".",",") : String(v));
function preencherW(m){
  const f = $("#sxW"); f.mes.value = m.mes; f.inicio.value = m.inicio || ""; f.fim.value = m.fim || "";
  CAMPOS_W.forEach(k => f[k].value = fmtCampo(k, m[k]));
}
function listaW(){
  const todos = L.DADOS.mensagens.slice().reverse(), E = L.estado;
  const [de, ate] = faixa("wpp"), filtrados = todos.filter(m => (!de || m.mes >= de) && (!ate || m.mes <= ate));
  const ms = pagina("wpp", filtrados); rodape("wpp", filtrados.length, todos.length, "mês", "meses");
  if(todos.length && !ms.length){ $("#sxWlist").innerHTML = '<p class="sx-sub" style="padding:10px 12px">Nenhum mês registrado nesse período.</p>'; return; }
  $("#sxWlist").innerHTML = ms.length ? `<table><thead><tr><th>Mês</th><th>Período</th><th>Enviadas</th><th>Recebidas</th><th>Pagas</th><th>Custo US$</th><th>Cotação</th><th></th></tr></thead><tbody>${
    ms.map(m => `<tr><td>${mL(m.mes)}</td><td>${dBR(m.inicio)} a ${dBR(m.fim)}</td><td>${nf(m.enviadas)}</td><td>${nf(m.recebidas)}</td><td>${nf(m.pagas)}</td><td>${nf(m.usd,2)}</td><td>${nf(m.cotacao,2)}</td><td><button type="button" data-ed-w="${m.mes}">Editar</button>${NUVEM() ? ` <button type="button" data-rm-w="${m.mes}">Remover</button>` : m.mes in E.mensagens ? ` <button type="button" data-rm-w="${m.mes}">${(L.BASE.mensagens||[]).some(b => b.mes === m.mes) ? "Desfazer edição" : "Remover"}</button>` : ""}</td></tr>`).join("")}</tbody></table>`
    : '<p class="sx-sub" style="padding:10px 12px">Nenhum mês registrado.</p>';
}
function sugerirMesW(){
  const f = $("#sxW"); const tem = new Set(L.DADOS.mensagens.map(m => m.mes));
  const meses = [...new Set([...L.MAPA.values()].map(r => r[0].slice(0,7)))].sort();
  const falta = meses.filter(k => !tem.has(k)).pop() || meses[meses.length-1];
  if(!falta) return;
  const ex = L.DADOS.mensagens.find(m => m.mes === falta);
  if(ex) return preencherW(ex);
  f.mes.value = falta; f.inicio.value = falta + "-01"; f.fim.value = falta + "-" + p2(L.fimDoMes(falta));
  const ult = L.DADOS.mensagens[L.DADOS.mensagens.length-1]; if(ult && ult.cotacao) f.cotacao.value = fmtCampo("cotacao", ult.cotacao);
}

/* ---------- 3. Metas ---------- */
const METAS_OPC = ["atendMes","atendInd"]; // alvos da tela Meta (opcionais)
function preencherM(){ const f = $("#sxM"); for(const k in L.METAS_PADRAO) f[k].value = String(L.DADOS.metas[k]).replace(".",","); METAS_OPC.forEach(k => f[k].value = L.DADOS.metas[k] ? String(L.DADOS.metas[k]) : ""); }
// As metas ficam só no banco (no modo de teste, no navegador). O dashboard não guarda mais cópia delas no localStorage:
// os campos "Simular meta" de lá valem só na tela e voltam a estas metas ao recarregar.

/* ---------- modo de teste: aviso amarelo de que os dados estão só neste navegador ---------- */
function banner(){
  const b = $("#sxBanner"); if(!b) return; const E = L.estado;
  const pend = E.alterado > E.publicado && (Object.keys(E.linhas).length || Object.keys(E.removidos).length || Object.keys(E.mensagens).length || Object.keys(E.metas).length);
  b.hidden = !pend;
  if(pend) b.querySelector(".wrap").innerHTML = `<span>Modo de teste: há dados adicionados que estão só neste navegador. Para guardar, baixe o dados_atendimento.json.</span><button type="button" id="sxBanAbrir">Abrir Backup</button>`;
  const ba = $("#sxBanAbrir"); if(ba) ba.onclick = () => abrir(4);
}
async function marcarPublicado(){ L.estado.publicado = Date.now(); if(!L.semBanco) await L.IDB.set("estado", L.estado); banner(); }

/* ---------- Firebase: a aba Backup mostra só a cópia de segurança do banco ---------- */
function montarNuvem(){
  $("#sxPub").hidden = true; $("#sxDesf").hidden = true; $("#sxBkLocal").hidden = true; $("#sxBkNuvem").hidden = false;
  $("#sxJson2").onclick = () => L.baixar(`dados_atendimento_${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(L.DADOS), "application/json");
  $("#sxRest2").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if(!f) return;
    try {
      const b = JSON.parse(await f.text());
      if(!b || !Array.isArray(b.linhas) || !b.dic) throw new Error("Este arquivo não é um dados_atendimento.json do sistema.");
      const mapa = L.regsBase(b), meses = [...new Set([...mapa.values()].map(r => r[0].slice(0,7)))].sort();
      if(!confirm(`Restaurar este arquivo SUBSTITUI todos os dados do setor ${L.SETORES.cc.nome} no banco por: ${nf(mapa.size)} atendimentos (${meses.map(mL).join(", ") || "nenhum mês"}) e ${nf((b.mensagens||[]).length)} mês(es) do WhatsApp. Continuar?`)) return;
      await ND().substituirTudo(blocosMes(mapa, meses), b.mensagens || [], b.metas || null);
      recarregar(4);
    } catch(err){ falha(err); }
  };
  $("#sxInfo").textContent = `Banco: Firebase Realtime Database, pasta "${L.nuvem.raiz}/${ND().pasta}" (só o setor ${L.SETORES.cc.nome}). ${nf(L.MAPA.size)} atendimentos em ${nf(Object.keys(L.MESES_NUVEM||{}).length)} mês(es), ${nf(L.DADOS.mensagens.length)} mês(es) do WhatsApp.`;
}

L.montarUI = () => {
  const d = $("#sx"); if(!d) return;
  if(!L.pode("ver_config")) return;                       // quem não vê Configurações não monta nada
  // setor configurado: o último escolhido (se a pessoa ainda tem o setor) ou o primeiro dela
  { const meus = meusSetores(); let g = null; try { g = sessionStorage.getItem("lamic-sx-setor"); } catch(e){}
    setorSel = meus.includes(g) ? g : (meus[0] || null); }
  // área: a última escolhida; se a pessoa não tem abas nela, a outra. Padrão = Dados (rotina do mês)
  { let a = null; try { a = sessionStorage.getItem("lamic-sx-area"); } catch(e){}
    areaSel = AREAS[a] && areaTem(a) ? a : areaTem("dados") ? "dados" : "gerais"; }
  pintarArea(); pintarSetor(); pintarAbas();
  $("#sxAreaSeg").addEventListener("click", e => { const b = e.target.closest("button[data-a]"); if(b) trocarArea(b.dataset.a); });
  $("#sxSetorSeg").addEventListener("click", e => { const b = e.target.closest("button[data-g]"); if(b && b.dataset.g !== setorSel) trocarSetor(b.dataset.g); });
  document.querySelectorAll(".sx-tabs button").forEach(b => { b.onclick = () => mostrarAba(+b.dataset.sx); });
  const podeEnviar = L.pode("enviar_planilha");
  $("#sxDrop").hidden = !podeEnviar;

  // 1. Planilha
  const inp = $("#sxFile"), drop = $("#sxDrop");
  inp.onchange = () => { if(inp.files.length) receber(inp.files); inp.value = ""; };
  ["dragenter","dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave","drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => { if(e.dataTransfer.files.length) receber(e.dataTransfer.files); });
  ligarListas(); tabelaMeses(); tabelaEnvios();
  $("#sxMeses").addEventListener("click", e => {
    const ver = e.target.dataset && e.target.dataset.verMes;
    if(ver){ prevMes = ver; prevPag = 0; prevBusca = ""; previa(); $("#sxPrevia").scrollIntoView({behavior:"smooth", block:"start"}); return; }
    const k = e.target.dataset && e.target.dataset.rmMes; if(!k) return;
    if(!confirm(`Apagar todos os atendimentos de ${mL(k)} do relatório? Depois você pode subir a planilha desse mês de novo.`)) return;
    L.apagarMes(k); salvarERecarregar(1, () => ND().salvarMeses({[k]:null}, [{nome:"Mês apagado: " + mL(k), protocolos:0, meses:[k], em:new Date().toISOString()}]));
  });

  // 2. WhatsApp
  const fw = $("#sxW"); listaW(); sugerirMesW();
  fw.mes.onchange = () => { const ex = L.DADOS.mensagens.find(m => m.mes === fw.mes.value);
    if(ex) preencherW(ex); else if(fw.mes.value){ fw.inicio.value = fw.mes.value + "-01"; fw.fim.value = fw.mes.value + "-" + p2(L.fimDoMes(fw.mes.value)); } };
  fw.onsubmit = e => {
    e.preventDefault(); const msg = $("#sxWmsg");
    const m = {mes:fw.mes.value, inicio:fw.inicio.value, fim:fw.fim.value};
    for(const k of CAMPOS_W){ const v = numBR(fw[k].value); if(Number.isNaN(v)){ msg.className = "sx-msg sx-av"; msg.textContent = "Número inválido em: " + fw[k].closest("label").firstChild.textContent.trim(); fw[k].focus(); return; } m[k] = v; }
    if(!m.mes.startsWith(m.inicio.slice(0,7)) || m.fim < m.inicio){ msg.className = "sx-msg sx-av"; msg.textContent = "Confira o período: início e fim devem ser do mês escolhido."; return; }
    m.fonte = "Painel WhatsApp (Meta), digitado no sistema em " + new Date().toLocaleDateString("pt-BR");
    L.estado.mensagens[m.mes] = m;
    salvarERecarregar(2, () => ND().salvarMensagem(m.mes, m));
  };
  $("#sxWlist").addEventListener("click", e => {
    const ed = e.target.dataset && e.target.dataset.edW, rm = e.target.dataset && e.target.dataset.rmW;
    if(ed){ preencherW(L.DADOS.mensagens.find(m => m.mes === ed)); fw.scrollIntoView({behavior:"smooth", block:"start"}); }
    if(rm){ if(NUVEM() && !confirm(`Remover os números do WhatsApp de ${mL(rm)}?`)) return; delete L.estado.mensagens[rm]; salvarERecarregar(2, () => ND().removerMensagem(rm)); }
  });

  // 3. Metas
  const fm = $("#sxM"); preencherM();
  fm.onsubmit = e => {
    e.preventDefault(); const msg = $("#sxMmsg"); const m = {};
    for(const k in L.METAS_PADRAO){ const v = numBR(fm[k].value);
      if(!(v > 0) || (k === "nota" && v > 5) || (["taxa","semAt"].includes(k) && v > 100)){ msg.className = "sx-msg sx-av"; msg.textContent = "Valor inválido em: " + fm[k].closest("label").firstChild.textContent.trim(); return; }
      m[k] = v; }
    for(const k of METAS_OPC){ const v = numBR(fm[k].value); if(v != null && !(v > 0)){ msg.className = "sx-msg sx-av"; msg.textContent = "Valor inválido em: " + fm[k].closest("label").firstChild.textContent.trim(); return; } if(v > 0) m[k] = Math.round(v); }
    L.estado.metas = m; salvarERecarregar(3, () => ND().salvarMetas(m));
  };
  $("#sxMpad").onclick = () => { L.estado.metas = {}; salvarERecarregar(3, () => ND().salvarMetas(null)); };

  // 4. Backup (com Firebase: cópia do banco; modo de teste: dados deste navegador)
  if(NUVEM()) montarNuvem();
  $("#sxJson").onclick = async () => { L.baixar("dados_atendimento.json", JSON.stringify(L.DADOS), "application/json"); await marcarPublicado(); };
  $("#sxBk").onclick = () => L.baixar(`backup_lamic_${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(Object.assign({tipo:"lamic-backup", versao:1}, L.estado)), "application/json");
  $("#sxRest").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if(!f) return;
    try { const b = JSON.parse(await f.text());
      if(b.tipo !== "lamic-backup") throw new Error("Este arquivo não é um backup do sistema.");
      if(!confirm("Restaurar o backup substitui o que foi adicionado neste navegador. Continuar?")) return;
      L.estado = Object.assign(L.novoEstado(), b); delete L.estado.tipo; delete L.estado.versao;
      await L.salvar(); recarregar(4);
    } catch(err){ alert("Não foi possível restaurar: " + err.message); }
  };
  $("#sxZerar").onclick = () => {
    if(!confirm("Apagar deste navegador tudo que foi adicionado (planilhas, WhatsApp e metas)?")) return;
    L.estado = L.novoEstado(); salvarERecarregar(4);
  };
  const E = L.estado;
  if(!NUVEM()) $("#sxInfo").textContent = `Neste navegador: ${nf(Object.keys(E.linhas).length)} atendimentos adicionados em ${nf(E.arquivos.length)} envio(s), ${nf(Object.keys(E.mensagens).length)} mês(es) do WhatsApp. Dados de partida gerados em ${dBR(L.BASE.gerado_em)}.` + (L.semBanco ? " Atenção: este navegador não permite guardar dados." : "");
  if(!NUVEM()) banner();
  let re = null; try { re = sessionStorage.getItem("lamic-sx-reabrir"); sessionStorage.removeItem("lamic-sx-reabrir"); } catch(e){}
  let okMsg = null; try { okMsg = JSON.parse(sessionStorage.getItem("lamic-sx-ok")); sessionStorage.removeItem("lamic-sx-ok"); } catch(e){}
  if(okMsg && okMsg.length) $("#sxPrev").innerHTML = `<div class="sx-file"><div class="nm sx-okt">✓ Salvo. O relatório já foi recalculado.</div><ul>${okMsg.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>`;
  mostrarAba(+(sessionStorage.getItem("lamic-sx-aba") || primeiraAba()));
  if(re) abrir(+re);
};
})();
