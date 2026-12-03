/* Tela Meta: placar do mês para deixar aberto no telão do setor.
   Mostra o total de atendimentos do mês, o progresso até o alvo (Configurações > Metas) e o ranking de quem mais atendeu.
   Mesma contagem do relatório: total = todas as conversas do mês (cada protocolo uma vez); o ranking conta as conversas
   com o nome da atendente (concluídas, cliente parou de responder e encerradas pelo cliente), inclusive as que ela puxou da fila BOT.
   Atualiza sozinha quando entra planilha nova (js/app.js chama L.metaTela.atualizar).
   Vale para o setor que abriu a tela (L.metaTela.abrir("cc")): os atendimentos e as metas vêm de L.dadosSetores[setor],
   nunca de outro setor, e o mês escolhido é lembrado por setor. */
(function(){
"use strict";
const L = window.LAMIC, {$, esc, nf} = L;
let setor = "cc", relogio = null, aberta = false;
const mesDoSetor = {};                                   // mês escolhido em cada setor
const dados = () => L.dadosSetores[setor] || {mapa:new Map(), metas:{}};
const hojeK = () => { const d = new Date(); return d.getFullYear() + "-" + L.p2(d.getMonth() + 1); };
const nomeMes = k => { const t = L.mL(k).split("/"); return t[0].charAt(0).toUpperCase() + t[0].slice(1) + " de " + t[1]; };
const iniciais = n => String(n).trim().split(/\s+/).slice(0,2).map(p => p[0]).join("").toUpperCase();
const primeiro = n => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? p[0] + " " + p[p.length-1][0] + "." : p[0]; };

// contagem do mês: r = [data, hora, atendente, fila, canal, status, avaliação, tempo, motivo]
function contar(k){
  const o = {total:0, por:{}, dias:{}, ultimo:null, meses:new Set()};
  for(const r of dados().mapa.values()){
    const mk = r[0].slice(0,7); o.meses.add(mk); if(mk !== k) continue;
    o.total++; o.dias[r[0]] = (o.dias[r[0]] || 0) + 1; if(!o.ultimo || r[0] > o.ultimo) o.ultimo = r[0];
    if(r[2] != null) o.por[r[2]] = (o.por[r[2]] || 0) + 1;
  }
  o.rank = Object.entries(o.por).sort((a,b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  o.meses = [...o.meses].sort();
  return o;
}
function pintar(){
  const box = $("#view-meta"); if(!box || !aberta) return;
  const todos = contar("").meses;
  if(!todos.length){ box.innerHTML = '<div class="mt"><div class="mt-vazio"><h2>Ainda não há atendimentos</h2><p>Assim que a primeira planilha for enviada em Configurações, o placar aparece aqui.</p></div></div>'; return; }
  let mesSel = mesDoSetor[setor];
  if(!mesSel || !todos.includes(mesSel)) mesSel = mesDoSetor[setor] = todos.includes(hojeK()) ? hojeK() : todos[todos.length-1];
  const c = contar(mesSel), M = dados().metas || {};
  const alvo = +M.atendMes > 0 ? +M.atendMes : null, alvoInd = +M.atendInd > 0 ? +M.atendInd : null;
  const pct = alvo ? c.total / alvo * 100 : null, falta = alvo ? Math.max(0, alvo - c.total) : null;
  const noDia = c.ultimo ? c.dias[c.ultimo] : 0, nDias = Object.keys(c.dias).length;
  const topo = c.rank.slice(0,3), resto = c.rank.slice(3), maior = c.rank.length ? c.rank[0][1] : 1;
  const somaAt = c.rank.reduce((s,x) => s + x[1], 0);
  const degrau = (i, cls) => { const x = topo[i]; if(!x) return `<div class="mt-deg ${cls} vazio"></div>`;
    return `<div class="mt-deg ${cls}"><span class="mt-av">${esc(iniciais(x[0]))}</span><b class="mt-nome">${esc(primeiro(x[0]))}</b><span class="mt-q">${nf(x[1])}</span>`+
      (alvoInd ? `<span class="mt-pi">${nf(x[1] / alvoInd * 100, 0)}% do alvo</span>` : `<span class="mt-pi">${nf(somaAt ? x[1] / somaAt * 100 : 0, 1)}% da equipe</span>`)+
      `<span class="mt-blk">${i + 1}º</span></div>`; };
  const linha = (x, i) => { const p = alvoInd ? Math.min(100, x[1] / alvoInd * 100) : x[1] / maior * 100;
    return `<li><span class="mt-pos">${i + 4}º</span><span class="mt-ln">${esc(x[0])}</span><span class="mt-bar"><i style="width:${p.toFixed(1)}%"></i></span><b>${nf(x[1])}</b></li>`; };
  box.innerHTML = `<div class="mt">
  <header class="mt-top">
    <div><p class="mt-eyebrow">${esc(L.SETORES[setor].nome)} · placar do mês</p><h2>${esc(nomeMes(mesSel))}</h2></div>
    <div class="mt-ctrl">
      <span class="mt-vivo" title="Atualiza sozinho quando entra planilha nova"><i></i>${L.modoNuvem ? "Ao vivo" : "Modo de teste"}</span>
      <label class="mt-sel">Mês <select id="mtMes">${todos.slice().reverse().map(k => `<option value="${k}"${k === mesSel ? " selected" : ""}>${esc(L.mL(k))}</option>`).join("")}</select></label>
      <button type="button" class="mt-full" id="mtFull"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span>Tela cheia</span></button>
    </div>
  </header>
  <section class="mt-grade">
    <div class="mt-card mt-total">
      <p class="mt-k">Atendimentos no mês${L.info ? L.info("metaTotal") : ""}</p>
      <p class="mt-num">${nf(c.total)}</p>
      ${alvo ? `<div class="mt-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${alvo}" aria-valuenow="${c.total}"><i class="${pct >= 100 ? "ok" : ""}" style="width:${Math.min(100, pct).toFixed(1)}%"></i></div>
      <p class="mt-leg"><b>${nf(pct, 1)}%</b> do alvo de <b>${nf(alvo)}</b>${falta ? ` · faltam <b>${nf(falta)}</b>` : ' · <b class="mt-ok">alvo batido!</b>'}</p>`
      : `<p class="mt-leg">Sem alvo definido para o mês${L.pode("editar_metas") ? ' · defina em Configurações › Metas' : ""}</p>`}
      <div class="mt-mini">
        <div><span>No último dia (${c.ultimo ? L.dBR(c.ultimo).slice(0,5) : "—"})</span><b>${nf(noDia)}</b></div>
        <div><span>Média por dia</span><b>${nf(nDias ? c.total / nDias : 0)}</b></div>
        <div><span>Atendentes</span><b>${nf(c.rank.length)}</b></div>
      </div>
    </div>
    <div class="mt-card mt-rank">
      <p class="mt-k">Quem mais atendeu${L.info ? L.info("metaRanking") : ""}</p>
      ${c.rank.length ? `<div class="mt-podio">${degrau(1,"d2")}${degrau(0,"d1")}${degrau(2,"d3")}</div>${resto.length ? `<ol class="mt-lista">${resto.map(linha).join("")}</ol>` : ""}` : '<p class="mt-leg">Nenhum atendimento com atendente neste mês.</p>'}
    </div>
  </section>
  <p class="mt-pe">Dados até ${c.ultimo ? L.dBR(c.ultimo) : "—"} · total = todas as conversas do mês · ranking = conversas com o nome da atendente · atualizado às <span id="mtHora"></span></p>
</div>`;
  $("#mtHora").textContent = new Date().toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"});
  $("#mtMes").onchange = e => { mesDoSetor[setor] = e.target.value; pintar(); };
  $("#mtFull").onclick = () => { const el = $("#view-meta");
    if(document.fullscreenElement) document.exitFullscreen(); else if(el.requestFullscreen) el.requestFullscreen().catch(() => {}); };
}
document.addEventListener("fullscreenchange", () => { const b = $("#mtFull span"); if(b) b.textContent = document.fullscreenElement ? "Sair da tela cheia" : "Tela cheia"; });

L.metaTela = {
  async abrir(g){ if(g && L.SETORES[g]) setor = g; aberta = true; $("#view-meta").innerHTML = '<div class="mt"><div class="mt-vazio"><p>Carregando o placar…</p></div></div>';
    try { await window.LAMIC_DADOS_P; } catch(e){}
    pintar();
    // modo de teste (sem tempo real): confere de novo a cada minuto; com Firebase o aviso chega na hora
    clearInterval(relogio); relogio = setInterval(() => { if(aberta && new Date().getMinutes() % 5 === 0) pintar(); }, 60000); },
  fechar(){ aberta = false; clearInterval(relogio); },
  atualizar(){ if(aberta) pintar(); }
};
})();
