/* Navegação do Supervisão: botão hambúrguer, menu lateral e troca de telas.
   Telas (rotas no endereço, depois do #/):
     cc/dashboard  -> relatório do Canal do Cliente (#view-dash)
     cc/meta       -> placar do mês para o telão (#view-meta, js/meta.js)
     config        -> Configurações (#view-config, js/painel.js)
   O menu só mostra o que o nível (L.pode) e o setor (L.temGrupo) da pessoa permitem. */
(function(){
"use strict";
const L = window.LAMIC, $ = L.$;
const IC = {
  dashboard:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/></svg>',
  meta:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>',
  config:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
};
// Setores: nome, sigla, pasta do banco e se já estão prontos vêm de L.SETORES (js/util.js).
const SETOR_PRONTO = {}, SIGLA = {};
Object.keys(L.SETORES).forEach(g => { SETOR_PRONTO[g] = !!L.SETORES[g].pronto; SIGLA[g] = L.SETORES[g].sigla; });
const TITULO = {
  "cc/dashboard":["Relatório Canal do Cliente", null],
  "cc/meta":["Meta · Canal do Cliente", "Placar de atendimentos do mês"],
  "config":["Configurações", "Dados, metas e backup"]
};
let rotas = [], atual = null;
const SUB_DASH = "WhatsApp e Instagram · canal de atendimento ao cliente";
// título e subtítulo do topo; no dashboard o subtítulo vem do relatório (L.subDash = período dos dados)
function pintaTitulo(){ const t = TITULO[atual] || ["Supervisão", ""];
  $("#topTit").textContent = t[0]; $("#phSub").textContent = t[1] != null ? t[1] : (L.subDash || SUB_DASH); }
L.pintaTitulo = pintaTitulo;

function montarRotas(){
  rotas = [];
  Object.keys(L.GRUPOS).forEach(g => {
    if(!L.temGrupo(g)) return;
    if(L.pode("ver_dashboard")) rotas.push({id:g + "/dashboard", txt:"Dashboard " + SIGLA[g], ic:IC.dashboard, sec:L.GRUPOS[g]});
    if(L.pode("ver_meta")) rotas.push({id:g + "/meta", txt:"Meta " + SIGLA[g], ic:IC.meta, sec:L.GRUPOS[g]});
  });
  if(L.pode("ver_config")) rotas.push({id:"config", txt:"Configurações", ic:IC.config, sec:"Sistema"});
}
function pintarMenu(){
  let h = "", sec = null;
  rotas.forEach(r => { if(r.sec !== sec){ sec = r.sec; h += `<div class="nav-section-label">${L.esc(sec)}</div>`; }
    h += `<a class="nav-item${r.id === atual ? " active" : ""}" href="#/${r.id}" data-rota="${r.id}"${r.id === atual ? ' aria-current="page"' : ""}>${r.ic}<span class="ni-txt">${r.txt}</span><span class="ni-tip">${r.txt}</span></a>`; });
  $("#sideNav").innerHTML = h || '<div class="nav-section-label">Sem telas liberadas</div>';
}

/* ---------- abrir e fechar o menu ----------
   Tela larga: o menu fica sempre à vista; "aberto" = largura inteira, fechado = faixa de ícones (sb-collapsed).
   Tela estreita: o menu é uma gaveta que entra por cima da página (botão ☰ do topo). */
const MQ_LARGO = matchMedia("(min-width:900px)"), largo = () => MQ_LARGO.matches;
function menu(aberto, lembrar){
  document.body.classList.toggle("menu-aberto", aberto);
  $("#side").classList.toggle("sb-collapsed", !aberto && largo());
  $("#hamb").setAttribute("aria-expanded", String(aberto)); $("#sideToggle").setAttribute("aria-expanded", String(aberto));
  contaMenu(false);
  $("#sideVeu").hidden = !aberto || largo();
  if(lembrar && largo()){ try { localStorage.setItem("lamic-menu", aberto ? "1" : "0"); } catch(e){} }
  setTimeout(() => window.dispatchEvent(new Event("resize")), 260); // os gráficos se ajustam à nova largura
}
const menuLembrado = () => { try { return localStorage.getItem("lamic-menu") !== "0"; } catch(e){ return true; } };
// cartão da conta (base do menu): abre o menu "Sair do sistema" logo acima dele
function contaMenu(abrir){
  const m = $("#sbUserMenu"), c = $("#sbUser"); if(!m || !c) return;
  m.classList.toggle("hidden", !abrir); c.classList.toggle("open", abrir); c.setAttribute("aria-expanded", String(abrir));
  if(abrir){ const r = c.getBoundingClientRect();
    m.style.left = r.left + "px"; m.style.width = Math.max(r.width, 190) + "px"; m.style.bottom = (innerHeight - r.top + 8) + "px"; }
}

/* ---------- troca de tela ---------- */
function mostrar(id){
  if(!rotas.length){ atual = null; ver("breve"); $("#breveT").textContent = "Nenhuma tela liberada"; $("#breveP").textContent = "O seu nível ainda não tem telas liberadas. Fale com o administrador do sistema."; return; }
  if(!rotas.some(r => r.id === id)) id = rotas[0].id;
  atual = id; try { localStorage.setItem("lamic-rota", id); } catch(e){}
  const [g, tela] = id.split("/");
  pintaTitulo();
  $("#phStamp").hidden = id !== "cc/dashboard";
  document.body.dataset.tela = id.replace("/", "-");
  if(id === "config") ver("config");
  else if(!SETOR_PRONTO[g]){ ver("breve");
    $("#breveT").textContent = (tela === "meta" ? "Meta " : "Dashboard ") + SIGLA[g] + " · em preparação";
    $("#breveP").textContent = "O setor " + L.GRUPOS[g] + " já tem menu, permissões e uma pasta só dele no banco de dados, separada dos outros setores. Os números aparecem aqui assim que a fonte de dados deste setor for definida."; }
  else if(tela === "meta"){ ver("meta"); if(L.metaTela) L.metaTela.abrir(g); }
  else { ver("dash"); window.dispatchEvent(new Event("resize")); }
  if(tela !== "meta" && L.metaTela) L.metaTela.fechar();
  pintarMenu();
  if(!largo()) menu(false);
  window.scrollTo(0, 0);
}
function ver(qual){ ["dash","meta","breve","config"].forEach(v => { const e = $("#view-" + v); if(e) e.hidden = v !== qual; }); }
const daHash = () => { const m = /^#\/(.+)$/.exec(location.hash); return m ? m[1] : null; };
L.irPara = id => { if(location.hash === "#/" + id) mostrar(id); else location.hash = "#/" + id; };
L.rotaAtual = () => atual;

async function iniciar(){
  await L.sessaoPronta;
  montarRotas();
  $("#hamb").onclick = () => menu(!document.body.classList.contains("menu-aberto"), true);
  $("#sideToggle").onclick = () => menu(!document.body.classList.contains("menu-aberto"), true);
  $("#sideVeu").onclick = () => menu(false);
  $("#sbUser").onclick = e => { e.stopPropagation(); contaMenu($("#sbUserMenu").classList.contains("hidden")); };
  document.addEventListener("click", e => { if(!e.target.closest(".sidebar-account")) contaMenu(false); });
  document.addEventListener("keydown", e => { if(e.key !== "Escape") return; contaMenu(false); if(!largo()) menu(false); });
  MQ_LARGO.addEventListener("change", () => menu(largo() && menuLembrado()));
  window.addEventListener("resize", () => contaMenu(false));
  window.addEventListener("hashchange", () => { const r = daHash(); if(r) mostrar(r); });
  let lembrado = null;
  try { lembrado = localStorage.getItem("lamic-rota"); } catch(e){}
  menu(largo() && menuLembrado());
  mostrar(daHash() || lembrado || (rotas[0] && rotas[0].id));
  // Tempo real: quando alguém envia planilha, a tela Meta se atualiza sozinha; no dashboard aparece um aviso.
  // Cada setor escuta só a pasta dele, e só para quem tem o setor. Hoje só o CC tem dados (L.recarregarDados é do CC).
  if(L.nuvem.ativo && !L.sessao.local && L.temGrupo("cc") && SETOR_PRONTO.cc) L.nuvem.dadosDe("cc").aoMudar(async () => {
    try { if(L.recarregarDados) await L.recarregarDados(); } catch(e){ console.warn("[LAMIC] atualização em tempo real", e); return; }
    if(L.metaTela && atual === "cc/meta") L.metaTela.atualizar();
    if(atual === "cc/dashboard"){ const b = $("#sxBanner"); if(b){ b.hidden = false;
      b.querySelector(".wrap").innerHTML = '<span>Chegaram dados novos no relatório.</span><button type="button" id="sxAtualizar">Atualizar agora</button>';
      $("#sxAtualizar").onclick = () => location.reload(); } }
  });
}
iniciar().catch(e => console.error("[LAMIC app]", e));
})();
