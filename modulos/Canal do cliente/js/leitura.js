/* Leitura do export xlsx do sistema de atendimento (uma linha = um atendimento).
   Regras iguais ao scripts/consolidar.py. Cada atendimento vira:
   [data "aaaa-mm-dd", hora, atendente, fila, canal, status, avaliação, tempo em min, motivo]  (chave = protocolo) */
(function(){
"use strict";
const L = window.LAMIC, p2 = L.p2;

// "0 d, 8 hrs e 7 m" -> 487
L.mins = s => { const m = /^\s*(\d+)\s*d,\s*(\d+)\s*hrs?\s*e\s*(\d+)\s*m/.exec(String(s ?? "")); return m ? (+m[1])*1440 + (+m[2])*60 + (+m[3]) : null; };

// "dd/mm/aaaa hh:mm" (ou data do Excel) -> {d:"aaaa-mm-dd", h:hora}
L.data = s => {
  if(s instanceof Date && !isNaN(s)) return {d:`${s.getFullYear()}-${p2(s.getMonth()+1)}-${p2(s.getDate())}`, h:s.getHours()};
  if(typeof s === "number" && window.XLSX){ const o = XLSX.SSF.parse_date_code(s); if(o && o.y) return {d:`${o.y}-${p2(o.m)}-${p2(o.d)}`, h:o.H}; }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{1,2})$/.exec(String(s ?? "").trim());
  if(!m) return null;
  const dd=+m[1], mm=+m[2], yy=+m[3], hh=+m[4], mi=+m[5];
  const t = new Date(yy, mm-1, dd); if(t.getMonth()!==mm-1 || hh>23 || mi>59) return null;
  return {d:`${yy}-${p2(mm)}-${p2(dd)}`, h:hh};
};

// Atendente: vazio = sem atendente (cliente fechado); "TI"/"LABORATÓRIO" = "Sistema / TI"; resto em Nome Próprio
L.nome = u => {
  if(u==null || String(u).trim()==="") return null;
  u = String(u).trim(); const U = u.toUpperCase();
  if(U==="TI" || U.includes("LABORAT")) return "Sistema / TI";
  return u.split(/\s+/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");
};

// Fila (opção do menu): vazia = "Não escolheu opção"; tira emojis e ponto final
L.fila = f => {
  if(f==null || String(f).trim()==="") return "Não escolheu opção";
  return String(f).replace(/[^\p{L}\p{N}_\sÀ-ÿ,+./-]/gu,"").trim().replace(/\.+$/,"").trim();
};

L.canal = c => { c = String(c ?? ""); const l = c.toLowerCase(); return l.includes("instagram") ? "Instagram" : l.includes("whatsapp") ? "WhatsApp" : (c || "Outro"); };

// Avaliação 1 a 5 (número ou texto só com dígitos); senão, sem nota
L.aval = a => {
  if(typeof a === "number" && isFinite(a)) return Math.trunc(a);
  if(typeof a === "string" && /^\d+$/.test(a.trim())) return parseInt(a.trim(),10);
  return null;
};
const vazio = v => v==null || v==="" || v===0 || v===false;

// Lê o arquivo. Protocolo repetido dentro do arquivo: vale a última linha.
L.lerXlsx = async file => {
  if(!window.XLSX) throw new Error("A biblioteca de leitura de planilhas não carregou.");
  const wb = XLSX.read(await file.arrayBuffer(), {type:"array", cellDates:true});
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:null, blankrows:false});
  const cab = (rows[0]||[]).map(c => c==null ? "" : String(c).trim());
  const ix = {}; cab.forEach((c,i) => { if(!(c in ix)) ix[c] = i; });
  if(!("Protocolo" in ix) || !("Data Abertura" in ix))
    throw new Error('Não parece o export de atendimentos: faltam as colunas "Protocolo" e/ou "Data Abertura".');
  const regs = {}; let ign = 0, linhas = 0;
  for(let i=1;i<rows.length;i++){
    const r = rows[i]; if(!r) continue; linhas++;
    const g = k => (k in ix && ix[k] < r.length) ? r[ix[k]] : null;
    if(r.length <= ix["Protocolo"] || vazio(r[ix["Protocolo"]])){ ign++; continue; }
    const ab = L.data(g("Data Abertura")); if(!ab){ ign++; continue; }
    const p = String(g("Protocolo")).trim();
    const mo = g("Motivo de conclusão");
    regs[p] = [ab.d, ab.h, L.nome(g("Usuário")), L.fila(g("Fila")), L.canal(g("Conexão")), String(g("Status") ?? "").trim(),
               L.aval(g("Avaliação")), L.mins(g("Tempo Atendimento")), vazio(mo) ? null : String(mo).trim()];
  }
  return {nome:file.name, regs, ign, linhas};
};
})();
