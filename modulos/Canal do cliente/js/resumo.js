/* Quadros da aba Resumo: ATENDIMENTO, EQUIPE E QUALIDADE, NEGÓCIOS e TEMPLATES E META.
   Cada linha é um indicador com "i"; as sub-linhas (↳) abrem o indicador; à direita vem "quantidade / rodinha %"
   com uma barrinha, uma coluna por mês.
   Os quatro aparecem como sub-abas (uma por vez; a última aberta fica guardada neste navegador) e seguem
   o período dos filtros gerais do topo (js/relatorio.js).
   Este arquivo só APRESENTA: todos os números vêm prontos da função metricas() do js/relatorio.js
   e do painel do WhatsApp (Configurações). Nenhuma regra de contagem é refeita aqui. */
(function(){
"use strict";
const L = window.LAMIC;
const CORES = ["var(--s1)","var(--s3)","var(--s4)","var(--s2)","var(--s6)","var(--s5)","var(--s7)","var(--s8)"];
const NEUTRO = "var(--q-neutro)", BOM = "var(--good)", RUIM = "var(--bad)", AZUL = "var(--brand)";
const KA = "lamic-quadro-aba";
const abaSalva = () => { try { return localStorage.getItem(KA) || ""; } catch(e){ return ""; } };
// [id, título, etiqueta, chave do "i" do bloco (js/info.js)]
const QUADROS = [["atend","Atendimento","Canal do Cliente","quadroAtend"], ["equipe","Equipe e qualidade","pesquisas e tempo","quadroEquipe"],
  ["negocios","Negócios","opções e canais","quadroNegocios"], ["meta","Templates e Meta","painel do WhatsApp","quadroMeta"]];

// C.ksQ = {atend:[meses], equipe:[meses], negocios:[meses], meta:[meses]}
L.resumoQuadros = C => {
  const {ksQ, MM, dic, MSG, ml, mL, nm, nf, qr, esc, st, mesParcial, INF, metas} = C;
  const box = document.getElementById("quadros"); if(!box) return;
  const soma = (o) => Object.values(o || {}).reduce((a,b) => a + b, 0);

  /* ---- uma célula: quantidade / rodinha % + barrinha ---- */
  const vazio = '<span class="qd-v qd-na">—</span>';
  // só o número (linha principal): barrinha clara proporcional ao maior mês
  const num = (v, txt, max, cor) => v == null ? vazio :
    `<span class="qd-v"><b class="qd-n">${txt}</b><i class="qd-b"><i style="width:${Math.max(3, Math.min(100, max ? v / max * 100 : 0)).toFixed(1)}%;background:${cor || "var(--q-barra)"}"></i></i></span>`;
  // parte de um total (sub-linha): quantidade / rodinha com a % e barrinha colorida
  const parte = (q, total, cor, tip, qtxt) => { if(q == null || total == null) return vazio; const f = total ? q / total : 0;
    return `<span class="qd-v">${qr(qtxt || nf(q), nf(f * 100, f > 0 && f < 0.1 ? 1 : 0) + "%", f, cor, tip)}<i class="qd-b"><i style="width:${(Math.min(1, f) * 100).toFixed(1)}%;background:${cor}"></i></i></span>`; };
  const linha = (rot, info, celulas, nivel, extra) =>
    `<tr class="qd-l${nivel || 0}${extra ? " " + extra : ""}"><th scope="row"><span class="qd-rot">${nivel ? '<span class="qd-seta" aria-hidden="true">↳</span>' : ""}<span>${rot}</span>${info ? INF(info) : ""}</span></th>${celulas.map(c => `<td>${c}</td>`).join("")}</tr>`;

  // um quadro = painel de uma sub-aba: título com "i", etiqueta e a tabela (uma coluna por mês)
  const quadro = (id, titulo, tag, info, ks, linhas, on) => `<div class="quadro" role="tabpanel" id="qp-${id}" aria-labelledby="qa-${id}" data-q="${id}"${on ? "" : " hidden"}>`+
    `<div class="qd-cab"><span class="blk-t">${titulo}${INF(info)}</span><span class="qd-tag">${tag}</span></div>`+
    `<div class="qd-rol"><table class="qd-t" style="--qn:${ks.length}"><thead><tr><th scope="col"><span class="qd-sr">Indicador</span></th>${ks.map(k => `<th scope="col">${esc(ml(k))}${mesParcial(k) ? "*" : ""}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div></div>`;

  /* ---- linhas de cada quadro, para os meses ks ---- */
  const LINHAS = {
    atend(ks){
      const E = ks.map(k => MM.get(k)), W = ks.map(k => MSG.find(m => m.mes === k) || null), maxDe = f => Math.max(1, ...E.map(m => f(m) || 0));
      // 1) Conversas iniciadas (todas) e para onde cada uma foi: atendentes, BOT (Resultados), equipe não atendeu, cliente encerrou
      const ini = m => m.total, mxIni = maxDe(ini);
      const ats = [...new Set(E.flatMap(m => Object.keys(m.porAt).map(Number)))].sort((a,b) => E.reduce((s,m) => s + (m.porAt[b]?.vol || 0), 0) - E.reduce((s,m) => s + (m.porAt[a]?.vol || 0), 0));
      const A = [linha("Conversas iniciadas", "qIniciadas", E.map(m => num(ini(m), nf(ini(m)), mxIni)), 0, "qd-forte")];
      ats.forEach((u,i) => A.push(linha("atendidas por " + esc(nm(u)), "", E.map((m,j) => { const v = m.porAt[u]?.vol || 0;
        return parte(v, ini(m), CORES[i % CORES.length], `${nm(u)}: ${nf(v)} de ${nf(ini(m))} conversas iniciadas em ${mL(ks[j])}`); }), 1)));
      A.push(linha("BOT (Resultados)", "qBot", E.map((m,j) => parte(m.bot, ini(m), NEUTRO, `${nf(m.bot)} de ${nf(ini(m))} conversas de ${mL(ks[j])} o BOT resolveu sozinho`)), 1));
      A.push(linha("equipe não atendeu", "qNaoAtend", E.map((m,j) => parte(m.naoAtend, ini(m), RUIM, `${nf(m.naoAtend)} de ${nf(ini(m))} conversas de ${mL(ks[j])} ficaram mais de 2 h sem atendente e o sistema encerrou`)), 1));
      A.push(linha("cliente encerrou", "qCliEnc", E.map((m,j) => parte(m.cliEnc, ini(m), "var(--hl)", `${nf(m.cliEnc)} de ${nf(ini(m))} conversas de ${mL(ks[j])}: o cliente saiu antes de ser atendido`)), 1));
      // 2) Atendimentos da equipe (com atendente) e como terminaram
      A.push(linha("Atendimentos da equipe", "qEquipe", E.map(m => num(m.equipe, nf(m.equipe), maxDe(x => x.equipe))), 0, "qd-forte"));
      A.push(linha("concluídos", "", E.map((m,j) => parte(m.concl, m.equipe, BOM, `${nf(m.concl)} de ${nf(m.equipe)} atendimentos de ${mL(ks[j])} com motivo de conclusão`)), 1));
      A.push(linha("cliente parou de responder", "", E.map((m,j) => parte(m.parou, m.equipe, "var(--s6)", `${nf(m.parou)} de ${nf(m.equipe)} atendimentos de ${mL(ks[j])}: sem motivo e mais de 2 h, o sistema encerrou`)), 1));
      A.push(linha("encerrado pelo cliente", "", E.map((m,j) => parte(m.encCli, m.equipe, NEUTRO, `${nf(m.encCli)} de ${nf(m.equipe)} atendimentos de ${mL(ks[j])}: sem motivo e até 2 h`)), 1));
      A.push(linha("Tempo mediano de atendimento", "qTma", E.map(m => m.tma == null ? vazio : num(m.tma, nf(m.tma) + " min", maxDe(x => x.tma), Math.round(m.tma) <= st.metaTma ? BOM : RUIM)), 0));
      A.push(linha("Conversas em movimento", "qMovimento", E.map((m,j) => parte(m.aberto, m.total, AZUL, `${nf(m.aberto)} de ${nf(m.total)} atendimentos de ${mL(ks[j])} estavam em aberto no export`)), 0));
      const troc = w => w && w.enviadas != null ? (w.enviadas || 0) + (w.recebidas || 0) : null, mxT = Math.max(1, ...W.map(w => troc(w) || 0));
      A.push(linha("Mensagens trocadas", "qTrocadas", W.map(w => num(troc(w), nf(troc(w)), mxT)), 0));
      A.push(linha("enviadas pela empresa", "", W.map(w => w ? parte(w.enviadas, troc(w), "var(--s1)", "") : vazio), 1));
      A.push(linha("recebidas dos clientes", "", W.map(w => w && w.recebidas != null ? parte(w.recebidas, troc(w), "var(--s3)", "") : vazio), 1));
      return A;
    },
    equipe(ks){
      const E = ks.map(k => MM.get(k)), maxDe = f => Math.max(1, ...E.map(m => f(m) || 0));
      const mN = st.metaNotaG, mP = st.metaPesqG, mT = st.metaTma;
      // meta da avaliação: bolinha verde (bateu) ou X vermelho (não bateu) + a diferença para a meta
      const metaNota = (m, j) => { if(m.nota == null) return vazio;
        const d = m.nota - mN, ok = d >= -1e-9, cor = ok ? BOM : RUIM, f = Math.min(1, m.nota / mN);
        const tip = `${mL(ks[j])}: nota média ${nf(m.nota, 2)} em ${nf(m.nNotas)} avaliações · meta ${nf(mN, 2)} · ${ok ? "meta atingida" : "faltaram " + nf(-d, 2) + " pontos"}`;
        return `<span class="qd-v"><span class="qd-meta ${ok ? "ok" : "no"}" data-tip="${esc(tip)}"><i aria-hidden="true">${ok ? "" : "✕"}</i><span class="qd-sr">${ok ? "Meta atingida" : "Abaixo da meta"}</span>${ok ? "+" : "−"}${nf(Math.abs(d), 2)}</span><i class="qd-b"><i style="width:${(f * 100).toFixed(1)}%;background:${cor}"></i></i></span>`; };
      return [
        linha("Avaliação média", "qNota", E.map(m => m.nota == null ? vazio : num(m.nota - 1, nf(m.nota, 2), 4, m.nota >= mN ? BOM : RUIM)), 0, "qd-forte"),
        linha("Meta avaliação", "", E.map(metaNota), 1),
        linha("Pesquisas enviadas", "qPesqEnv", E.map(m => num(m.enviadas, nf(m.enviadas), maxDe(x => x.enviadas))), 0),
        linha("respondidas", "", E.map((m,j) => m.enviadas ? parte(m.respondidas, m.enviadas, m.taxa >= mP ? BOM : RUIM, `${nf(m.respondidas)} de ${nf(m.enviadas)} pesquisas respondidas em ${mL(ks[j])} · meta ${nf(mP)}%`) : vazio), 1),
        linha("não respondidas", "", E.map(m => m.enviadas ? parte(m.enviadas - m.respondidas, m.enviadas, NEUTRO, "") : vazio), 1),
        linha("Tempo mediano de atendimento", "qTma", E.map(m => m.tma == null ? vazio : num(m.tma, nf(m.tma) + " min", Math.max(mT, maxDe(x => x.tma)), Math.round(m.tma) <= mT ? BOM : RUIM)), 0)
      ];
    },
    negocios(ks){
      const E = ks.map(k => MM.get(k)), maxDe = f => Math.max(1, ...E.map(m => f(m) || 0));
      const filas = [...new Set(E.flatMap(m => Object.keys(m.fila).map(Number)))].sort((a,b) => E.reduce((s,m) => s + (m.fila[b] || 0), 0) - E.reduce((s,m) => s + (m.fila[a] || 0), 0));
      const topo = filas.slice(0, 8), resto = filas.slice(8);
      const Ng = [linha("Opções escolhidas pelos clientes", "qFila", E.map(m => num(m.total, nf(m.total), maxDe(x => x.total))), 0, "qd-forte")];
      topo.forEach((f,i) => Ng.push(linha(esc(dic.fila[f]), "", E.map(m => parte(m.fila[f] || 0, m.total, CORES[i % CORES.length], "")), 1)));
      if(resto.length) Ng.push(linha(`demais opções (${resto.length})`, "", E.map(m => parte(resto.reduce((s,f) => s + (m.fila[f] || 0), 0), m.total, NEUTRO, "")), 1));
      const canais = [...new Set(E.flatMap(m => Object.keys(m.canal).map(Number)))].sort((a,b) => E.reduce((s,m) => s + (m.canal[b] || 0), 0) - E.reduce((s,m) => s + (m.canal[a] || 0), 0));
      Ng.push(linha("Canais de atendimento", "qCanal", E.map(m => num(soma(m.canal), nf(soma(m.canal)), maxDe(x => soma(x.canal)))), 0));
      canais.forEach((c,i) => Ng.push(linha(esc(dic.canal[c] ?? "Sem canal"), "", E.map(m => parte(m.canal[c] || 0, soma(m.canal), ["var(--s3)","var(--s5)","var(--s1)","var(--s2)"][i % 4], "")), 1)));
      return Ng;
    },
    meta(ks){
      const E = ks.map(k => MM.get(k)), W = ks.map(k => MSG.find(m => m.mes === k) || null);
      const mxE = Math.max(1, ...W.map(w => (w && w.enviadas) || 0)), mMsg = +metas.msgAt || 10;
      const pa = (w,i) => w && w.enviadas != null && E[i].total ? w.enviadas / E[i].total : null;
      const brl = w => w && w.usd != null ? w.usd * (w.cotacao || st.cot) : null, mxG = Math.max(1, ...W.map(w => brl(w) || 0));
      return [
        linha("Mensagens enviadas", "qTplEnv", W.map(w => w ? num(w.enviadas, nf(w.enviadas), mxE) : vazio), 0, "qd-forte"),
        linha("entregues", "", W.map(w => w && w.entregues != null ? parte(w.entregues, w.enviadas, "var(--s1)", "") : vazio), 1),
        linha("Mensagens pagas", "qTplPagas", W.map(w => w && w.pagas != null ? parte(w.pagas, w.entregues ?? w.enviadas, "var(--hl)", "") : vazio), 0),
        linha("marketing", "", W.map(w => w && w.pagMkt != null && w.pagas ? parte(w.pagMkt, w.pagas, "var(--s1)", "") : vazio), 1),
        linha("serviço", "", W.map(w => w && w.pagSrv != null && w.pagas ? parte(w.pagSrv, w.pagas, "var(--s2)", "") : vazio), 1),
        linha("Mensagens gratuitas", "", W.map(w => w && w.gratuitas != null ? parte(w.gratuitas, w.entregues ?? w.enviadas, "var(--s3)", "") : vazio), 0),
        linha("Enviadas por atendimento", "qMsgAt", W.map((w,i) => pa(w,i) == null ? vazio : num(pa(w,i), nf(pa(w,i), 1), Math.max(mMsg, ...W.map((x,j) => pa(x,j) || 0)), pa(w,i) <= mMsg ? BOM : RUIM)), 0),
        linha("Gasto aproximado", "qGasto", W.map(w => brl(w) == null ? vazio : num(brl(w), "R$ " + nf(brl(w), 2), mxG, "var(--hl)")), 0)
      ];
    }
  };

  // 1ª sub-aba "Gráficos" = bloco "Comparação entre meses" (#evoFixo, do index.html, desenhado pelo js/relatorio.js).
  // O bloco é tirado da caixa antes de redesenhar e devolvido depois, para o gráfico não se perder.
  const evo = document.getElementById("evoFixo"); if(evo) evo.remove();
  const ABAS = [["graficos", "Gráficos", "comparação entre meses"], ...QUADROS];
  const aba = ABAS.some(q => q[0] === abaSalva()) ? abaSalva() : "graficos";
  box.innerHTML = `<div class="qd-abas" role="tablist" aria-label="Números do período">${ABAS.map(([id, titulo, tag]) =>
      `<button type="button" role="tab" id="qa-${id}" aria-controls="qp-${id}" data-qa="${id}" aria-selected="${id === aba}">${titulo}<small>${tag}</small></button>`).join("")}</div>`+
    `<div class="quadro qd-graf" role="tabpanel" id="qp-graficos" aria-labelledby="qa-graficos" data-q="graficos"${aba === "graficos" ? "" : " hidden"}></div>`+
    QUADROS.map(([id, titulo, tag, info]) => quadro(id, titulo, tag, info, ksQ[id], LINHAS[id](ksQ[id]), id === aba)).join("");
  if(evo){ evo.hidden = false; box.querySelector("#qp-graficos").appendChild(evo); }
  box.onclick = e => { const b = e.target.closest("[data-qa]"); if(!b) return; const id = b.dataset.qa;
    box.querySelectorAll("[data-qa]").forEach(x => x.setAttribute("aria-selected", x === b));
    box.querySelectorAll(".quadro").forEach(p => p.hidden = p.dataset.q !== id);
    try { localStorage.setItem(KA, id); } catch(err){}
    if(id === "graficos") window.dispatchEvent(new Event("resize")); };
};
})();
