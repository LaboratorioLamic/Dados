/* Armazenamento do setor Canal do Cliente (CC): carrega os atendimentos e entrega ao relatório
   (window.LAMIC_DADOS_P) no formato do dados_atendimento.json. Também registra os dados em L.dadosSetores.cc,
   que é de onde a tela Meta lê. Os outros setores têm dados próprios, em outra pasta do banco, e não passam por aqui.
   - Com o Firebase configurado (js/firebase-config.js): os dados vêm da pasta do setor no Realtime Database
     (L.nuvem.dadosDe("cc"), js/nuvem.js) e cada envio grava direto lá. Quem não tem o setor CC não carrega nada dele.
   - Modo de teste (Firebase sem configuração): parte do arquivo dados/dados_atendimento.json (se não existir, começa
     vazio) e junta com o que foi adicionado neste navegador (IndexedDB). */
(function(){
"use strict";
const L = window.LAMIC;
const ARQ_DADOS = "dados/dados_atendimento.json";
const VAZIO = () => ({dic:{atendente:[],fila:[],canal:[],status:[],motivo:[]}, linhas:[], mensagens:[]});

let resolverLocal = null;
if(!window.LAMIC_DADOS_P) window.LAMIC_DADOS_P = new Promise(r => resolverLocal = r);
const entregar = d => (window.LAMIC_RES || resolverLocal)(d);

/* IndexedDB: banco "lamic-sistema", chave "estado" */
const IDB = {
  db:null,
  abrir(){ return new Promise((ok,err) => { const q = indexedDB.open("lamic-sistema",1);
    q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => ok(this.db = q.result); q.onerror = () => err(q.error); }); },
  async get(k){ const db = this.db || await this.abrir(); return new Promise((ok,err) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => err(q.error); }); },
  async set(k,v){ const db = this.db || await this.abrir(); return new Promise((ok,err) => { const t = db.transaction("kv","readwrite"); t.objectStore("kv").put(v,k); t.oncomplete = () => ok(); t.onerror = () => err(t.error); }); }
};
L.IDB = IDB;
// estado = o que foi adicionado neste navegador
//   linhas: protocolo -> atendimento | removidos: protocolos do arquivo de dados que saíram | mensagens: mês -> números do WhatsApp
L.novoEstado = () => ({linhas:{}, removidos:{}, mensagens:{}, metas:{}, arquivos:[], alterado:0, publicado:0});
L.estado = L.novoEstado(); L.semBanco = false;
L.salvar = async () => { L.estado.alterado = Date.now(); if(L.semBanco) throw new Error("Este navegador não permite guardar dados (modo anônimo?)."); await IDB.set("estado", L.estado); };

async function carregarBase(){
  try { const r = await fetch(ARQ_DADOS, {cache:"no-store"}); if(!r.ok) throw new Error(r.status); return await r.json(); }
  catch(e){ console.warn("[LAMIC] sem " + ARQ_DADOS + ", começando vazio", e); return VAZIO(); }
}
// dados compactados (com dicionários) -> Map(protocolo -> atendimento)
function regsBase(B){
  const D = B.dic, m = new Map(), at = (k,i) => i==null || i<0 ? null : D[k][i];
  (B.linhas||[]).forEach((l,n) => {
    const p = l[9] != null ? String(l[9]) : "base-" + n;
    m.set(p, [l[0], l[1], at("atendente",l[2]), at("fila",l[3]), at("canal",l[4]), at("status",l[5]), l[6], l[7], at("motivo",l[8])]);
  });
  return m;
}
// Map -> formato compactado do dados_atendimento.json (o mesmo do consolidar.py, mais o protocolo no fim)
function compactar(mapa){
  const dic = {atendente:[],fila:[],canal:[],status:[],motivo:[]}, pos = {};
  for(const k in dic) pos[k] = new Map();
  const idx = (k,v) => { if(v==null) return -1; let i = pos[k].get(v); if(i==null){ i = dic[k].length; dic[k].push(v); pos[k].set(v,i); } return i; };
  const arr = [...mapa.entries()].sort((a,b) => a[1][0] < b[1][0] ? -1 : a[1][0] > b[1][0] ? 1 : a[1][1] - b[1][1]);
  const linhas = arr.map(([p,r]) => [r[0], r[1], idx("atendente",r[2]), idx("fila",r[3]), idx("canal",r[4]), idx("status",r[5]), r[6], r[7], idx("motivo",r[8]), p]);
  return {campos:L.CAMPOS, dic, linhas};
}
L.regsBase = regsBase; L.compactar = compactar;
// Firebase: junta os meses gravados (um bloco por mês) no mesmo formato dos dados de partida.
// Só lê a pasta do CC se a pessoa tiver o setor CC; quem é só de outro setor recebe o conjunto vazio.
const SETOR = "cc";
async function carregarNuvem(){
  const d = L.temGrupo(SETOR) ? await L.nuvem.dadosDe(SETOR).carregar() : {}, regs = new Map(), info = {};
  Object.keys(d.meses || {}).sort().forEach(k => { const m = d.meses[k];
    try { regsBase(JSON.parse(m.json)).forEach((r,p) => regs.set(p, r)); } catch(e){ console.error("[LAMIC] mês com defeito no banco:", k, e); }
    info[k] = {n:m.n, ini:m.ini, fim:m.fim, atualizado_em:m.atualizado_em, por:m.por}; });
  const CW = ["enviadas","entregues","recebidas","marketing","servico","gratuitas","pagas","pagMkt","pagSrv","usd","usdMkt","usdSrv","cotacao"];
  const mensagens = Object.values(d.mensagens || {}).map(m => { const o = Object.assign({}, m); CW.forEach(c => { if(o[c] === undefined) o[c] = null; }); return o; }).sort((a,b) => a.mes < b.mes ? -1 : 1);
  const envios = Object.values(d.envios || {}).sort((a,b) => (a.em||"") < (b.em||"") ? 1 : -1);
  const datas = Object.values(info).map(i => i.atualizado_em || "").sort();
  L.MESES_NUVEM = info; L.ENVIOS = envios;
  return {base:{mensagens, metas:d.metas || {}, fontes:{}, gerado_em:(datas.pop() || new Date().toISOString()).slice(0,10)}, regs};
}
function juntar(){
  const B = L.BASE, E = L.estado;
  const mapa = new Map(L.BASE_REGS);
  for(const p in E.removidos) mapa.delete(p);
  for(const p in E.linhas) mapa.set(p, E.linhas[p]);
  const out = compactar(mapa);
  const msg = new Map((B.mensagens||[]).map(m => [m.mes, m]));
  for(const k in E.mensagens) msg.set(k, E.mensagens[k]);
  out.mensagens = [...msg.values()].sort((a,b) => a.mes < b.mes ? -1 : 1);
  out.metas = Object.assign({}, L.METAS_PADRAO, B.metas||{}, E.metas||{});
  out.gerado_em = new Date().toISOString().slice(0,10);
  out.fontes = Object.assign({}, B.fontes||{});
  (E.arquivos||[]).forEach(a => out.fontes[a.nome] = a.protocolos);
  L.DADOS = out; L.MAPA = mapa;
  L.dadosSetores[SETOR] = {mapa, metas:out.metas};   // é daqui que a tela Meta do setor lê
  return out;
}
// Tempo real (tela Meta): busca de novo os dados do Firebase sem recarregar a página
L.recarregarDados = async () => { if(!L.modoNuvem) return; const c = await carregarNuvem(); L.BASE = c.base; L.BASE_REGS = c.regs; juntar(); };
const domPronto = () => document.readyState !== "loading" ? Promise.resolve() : new Promise(r => document.addEventListener("DOMContentLoaded", r, {once:true}));

async function iniciar(){
  await domPronto();
  const sessao = await L.sessaoPronta;           // só carrega depois do login (js/login.js)
  L.modoNuvem = !sessao.local;
  if(L.modoNuvem){
    const c = await carregarNuvem(); L.BASE = c.base; L.BASE_REGS = c.regs;
    juntar(); window.LAMIC_METAS = L.DADOS.metas; entregar(L.DADOS);
    if(L.montarUI) L.montarUI();
    return;
  }
  L.BASE = await carregarBase(); L.BASE_REGS = regsBase(L.BASE);
  try { const e = await IDB.get("estado"); if(e) L.estado = Object.assign(L.novoEstado(), e); }
  catch(err){ L.semBanco = true; console.warn("[LAMIC] IndexedDB indisponível", err); }
  juntar();
  window.LAMIC_METAS = L.DADOS.metas;
  entregar(L.DADOS);
  if(L.montarUI) L.montarUI();
}
iniciar().catch(err => { console.error("[LAMIC]", err);
  if(L.modoNuvem){ L.erroCarga = (L.nuvem.msgErro ? L.nuvem.msgErro(err) : String(err)); } L.BASE = L.BASE || VAZIO(); L.BASE_REGS = L.BASE_REGS || regsBase(L.BASE); juntar(); window.LAMIC_METAS = L.DADOS.metas; entregar(L.DADOS); });
})();
