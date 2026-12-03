/* Relatório do Canal do Cliente: cálculos (função metricas), cards, gráficos (Chart.js), tabelas, filtros de período e abas.
   Regras principais: LIM_TMA (tempo mediano ignora acima do limite do js/util.js), METAS, fila BOT fora, pesquisas = Pendente + Respondida. */
(async function(){
// Os dados chegam do js/armazenamento.js (Firebase; no modo de teste, o que foi adicionado neste navegador).
const DADOS = await (window.LAMIC_DADOS_P ||= new Promise(r=>window.LAMIC_RES=r));
document.documentElement.classList.remove("carregando");
// ícone "i" de informação (js/info.js)
const INF=(k,x)=>window.LAMIC&&window.LAMIC.info?window.LAMIC.info(k,x):"";
if(window.LAMIC&&window.LAMIC.erroCarga){document.querySelector('main').innerHTML='<div class="wrap vazio"><h2>Não foi possível carregar os dados</h2><p>'+String(window.LAMIC.erroCarga).replace(/</g,"&lt;")+'</p></div>';document.querySelectorAll('.nav,#phStamp').forEach(e=>e.style.display='none');return;}
if(!DADOS.linhas||!DADOS.linhas.length){document.querySelector('main').innerHTML='<div class="wrap vazio"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M8 15v-4m4 4V8m4 7v-6"/></svg><h2>Nenhum dado ainda</h2><p>'+(window.LAMIC&&window.LAMIC.sessao&&!window.LAMIC.pode("enviar_planilha")?'A administração ainda não enviou a primeira planilha. Assim que ela enviar, os números aparecem aqui.':'Abra o menu (botão no canto de cima, à esquerda), entre em <b>Configurações</b> e adicione a planilha de atendimentos do primeiro mês. Depois, um mês por vez.')+'</p></div>';document.querySelectorAll('.nav,#phStamp').forEach(e=>e.style.display='none');return;}
if(typeof Chart==="undefined"){document.querySelector("main").insertAdjacentHTML("afterbegin",'<div class="wrap" style="padding-block:20px;color:var(--bad)">A biblioteca de gráficos não carregou. Verifique a conexão com a internet.</div>');return;}

const MES=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const MESL=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const DIAS=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
// L.LIM_TMA (js/util.js) = a partir de quantos minutos um atendimento é chamado de "longo". Só informativo:
// os longos ENTRAM na conta do tempo (mediana). HL = "2 h", HLL = "2 horas"
const LIM_TMA=window.LAMIC.LIM_TMA, HL=window.LAMIC.limTma(), HLL=window.LAMIC.limTma(true), MEDIANA=window.LAMIC.mediana;
// METAS do setor (definidas em out/2026 a partir de jun-set/2026). Para mudar, edite aqui e gere de novo.
const METAS={nota:{v:4.75,maior:true,txt:"≥ 4,75"},taxa:{v:20,maior:true,txt:"≥ 20%"},tma:{v:90,maior:false,txt:"≤ 90 min"},
  msgAt:{v:10,maior:false,txt:"≤ 10"}};
// Metas salvas na tela Configurações (ou no arquivo de dados) substituem os valores acima.
Object.entries(window.LAMIC_METAS||{}).forEach(([k,v])=>{v=+v;if(METAS[k]&&v>0){METAS[k].v=v;const t=v.toLocaleString("pt-BR",{minimumFractionDigits:k==="nota"?2:0,maximumFractionDigits:2});METAS[k].txt=(METAS[k].maior?"≥ ":"≤ ")+t+(k==="taxa"||k==="semAt"?"%":k==="tma"?" min":"");}});
const dic=DADOS.dic, MSG=(DADOS.mensagens||[]).slice().sort((a,b)=>a.mes<b.mes?-1:1);
const BOT=dic.fila.indexOf("BOT"), RESP=dic.status.indexOf("Avaliação Respondida"), PEND=dic.status.indexOf("Avaliação Pendente");
const ehPesq=r=>r.s===RESP||r.s===PEND;
const ABERTO=new Set(["Aberto","Pendente"].map(s=>dic.status.indexOf(s)).filter(i=>i>=0));
// opção do menu (Negócios): "Acessar resultados" e a nova "BOT (Resultados)" entram no dicionário se ainda não existem
const filaIdx=n=>{let i=dic.fila.indexOf(n);if(i<0)i=dic.fila.push(n)-1;return i;};
const FRES=filaIdx("Acessar resultados"), FBOTR=filaIdx(window.LAMIC.FILA_BOT_RES), FNE=dic.fila.indexOf("Não escolheu opção");
const WPP=dic.canal.indexOf("WhatsApp"), IG=dic.canal.indexOf("Instagram");

/* Cada linha da planilha = 1 conversa. cl = classificação (js/util.js, L.classe):
   bot = BOT (Resultados) · g1 Concluído · g2 Cliente parou de responder · g3 Encerrado pelo cliente · g4 Equipe não atendeu · g5 Cliente encerrou.
   fo = opção do menu para Negócios: BOT sem usuário vira "BOT (Resultados)"; fila BOT com usuário (a atendente puxou) conta em "Acessar resultados". */
const R=DADOS.linhas.map(l=>{const [y,m,d]=l[0].split("-").map(Number);const dt=new Date(y,m-1,d);
  const cl=window.LAMIC.classe(l[2]!=null&&l[2]>=0,dic.fila[l[3]],l[8]!=null&&l[8]>=0,l[7]);
  return {ds:l[0],mk:l[0].slice(0,7),y,m,dt,wd:(dt.getDay()+6)%7,h:l[1],u:l[2],f:l[3],c:l[4],s:l[5],a:l[6],t:l[7],cl,bot:cl==="bot",
    fo:cl==="bot"?FBOTR:l[3]===BOT?FRES:l[3]};});
const pad=n=>String(n).padStart(2,"0");
const MESES=[...new Set(R.map(r=>r.mk))].sort();
const MESES_MSG=MSG.map(m=>m.mes);
let byMes=new Map(MESES.map(k=>[k,R.filter(r=>r.mk===k)]));
function segunda(dt){const x=new Date(dt);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
const chave={mes:r=>r.mk,ano:r=>`${r.y}`,semana:r=>{const s=segunda(r.dt);return `${s.getFullYear()}-${pad(s.getMonth()+1)}-${pad(s.getDate())}`;}};
function rotulo(g,k,longo){
  if(g==="ano") return k;
  if(g==="mes"){const [y,m]=k.split("-");return longo?`${MESL[+m-1]} de ${y}`:`${MES[+m-1]}/${y.slice(2)}`;}
  const [y,m,d]=k.split("-").map(Number);const fim=new Date(y,m-1,d+6);
  return longo?`semana de ${pad(d)}/${pad(m)} a ${pad(fim.getDate())}/${pad(fim.getMonth()+1)}/${fim.getFullYear()}`:`${pad(d)}/${pad(m)}`;
}
const ml=k=>rotulo("mes",k,false), mL=k=>rotulo("mes",k,true);
const mesParcial=k=>{const rs=byMes.get(k);return !!(rs&&rs.length&&(rs[0].ds.slice(8)!=="01"||fimMes(k)<fimReal(k)));};
const msgParcial=m=>{const [y,mm]=m.mes.split("-").map(Number);return m.inicio.slice(8)!=="01"||+m.fim.slice(8)!==new Date(y,mm,0).getDate();};
let semAnt=false;
const anterior=k=>{if(semAnt)return null;const i=MESES.indexOf(k);return i>0?MESES[i-1]:null;};

const volTot={};R.forEach(r=>{if(r.u>=0)volTot[r.u]=(volTot[r.u]||0)+1;});   // volume de cada atendente = conversas com o nome dela (g1+g2+g3)
const ATS=Object.keys(volTot).map(Number).sort((a,b)=>volTot[b]-volTot[a]);
const totAt=ATS.reduce((s,u)=>s+volTot[u],0);
const PRINC=ATS.filter(u=>volTot[u]/totAt>=0.03);
const corAt={};ATS.forEach((u,i)=>corAt[u]=`--s${(i%8)+1}`);
const nm=u=>dic.atendente[u];

const nf=(v,d=0)=>v==null||isNaN(v)?"—":v.toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const variacao=(a,b)=>(a==null||b==null||b===0)?null:(a-b)/b*100;
function chip(v,maiorMelhor,pp,q){
  if(v==null) return '<span class="d flat">sem período anterior</span>';
  if(Math.abs(v)<0.5) return '<span class="d flat">estável</span>';
  const up=v>0,bom=up===maiorMelhor;
  return `<span class="d ${(up?"up-":"down-")+(bom?"good":"bad")}">${up?"▲":"▼"} ${nf(Math.abs(v),1)}${pp?" p.p.":"%"}${q?` (${q})`:""} vs anterior</span>`;
}
// com filtro de atendente, o card de pesquisas usa a meta individual
const metaTaxaCard=()=>G.at.length?st.metaPesq:st.metaPesqG;
function metaPill(id,val,mv){const m=id==="taxa"?{v:mv??metaTaxaCard(),maior:true,txt:"≥ "+nf(mv??metaTaxaCard(),1)+"%"}:id==="nota"?{v:mv??st.metaNota,maior:true,txt:"≥ "+nf(mv??st.metaNota,2)}:id==="tma"?{v:st.metaTma,maior:false,txt:"≤ "+nf(st.metaTma)+" min"}:METAS[id];if(!m||val==null||isNaN(val))return "";const ok=m.maior?val>=m.v:val<=m.v;
  return `<span class="meta-pill ${ok?"ok":"no"}">${ok?"✓ meta atingida":"✕ abaixo da meta"} · ${m.txt}</span>`;}
// situação da meta na tabela: só aparece quando NÃO bateu, curto e em vermelho (detalhe no mouse)
function stPesq(q,d,m){if(!d)return "";const v=q/d*100,alvo=Math.ceil(m/100*d-1e-9),dq=q-alvo;
  return dq<0?`<span class="mst no" data-tip="Faltaram ${nf(-dq)} respostas (${nf(m-v,1)} p.p.) para a meta de ${nf(m,1)}%">${nf(-dq)} resp.</span>`:"";}
function stNota(v,m){const d=v-m;return d<-0.005?`<span class="mst no" data-tip="Faltaram ${nf(-d,2)} pontos (${nf(-d/m*100,1)}%) para a meta de ${nf(m,2)}">${nf(-d,2)}</span>`:"";}
function stTma(v,m){const d=Math.round(v)-m;return d>0?`<span class="mst no" data-tip="${nf(d)} min acima da meta de ${nf(m)} min (+${nf(d/m*100,1)}%)">${nf(d)} min</span>`:"";}
function veredito(a,b,maior,tol){
  if(a==null||b==null) return '<span class="verdict flat">sem dado</span>';
  const d=b-a; if(Math.abs(d)<=(tol??Math.abs(a)*0.01)) return '<span class="verdict flat">estável</span>';
  if(maior==null) return `<span class="verdict flat">${d>0?"subiu":"caiu"}</span>`;
  return (d>0)===maior?'<span class="verdict ok">melhorou</span>':'<span class="verdict no">piorou</span>';
}
const vtxt=(a,b,maior,tol)=>veredito(a,b,maior,tol).replace(/<[^>]+>/g,"");
const sinal=(x,d=0)=>(x>0?"+":x<0?"−":"")+nf(Math.abs(x),d);
// "quantidade / rodinha %" (estilo do relatório da IA), com explicação ao passar o mouse
const esc=t=>String(t).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
function ringSvg(frac,cor){const r=7,C=2*Math.PI*r,f=Math.max(0,Math.min(1,frac));
  return `<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="${r}" fill="none" stroke="var(--line)" stroke-width="3"/><circle cx="9" cy="9" r="${r}" fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(C*f).toFixed(2)} ${C.toFixed(2)}"/></svg>`;}
function qr(q,pctTxt,frac,cor,tip,cls){return `<span class="qr${cls?" "+cls:""}"${tip?` data-tip="${esc(tip)}"`:""}>${q!=null?`<span class="q">${q}</span><span class="sep">/</span>`:""}<span class="ring">${ringSvg(frac,cor)}${pctTxt}</span></span>`;}
// variação: diferença em quantidade / rodinha com a % (ou p.p.); cor verde = melhorou, vermelho = piorou, azul = neutro
function varRing(a,b,maior,o){o=o||{};if(a==null||b==null)return "—";
  const pp=!!o.pp, v=pp?a-b:variacao(a,b); if(v==null) return "—";
  const flat=Math.abs(v)<0.05, cor=flat?"var(--neutral)":maior==null?"var(--brand)":((v>0)===maior?"var(--good)":"var(--bad)");
  const cls=flat?"flat":maior==null?"":((v>0)===maior?"up-good":"down-bad");
  const pt=`${v>0?"+":v<0?"−":""}${nf(Math.abs(v),o.dec??1)}${pp?" p.p.":"%"}`;
  const q=pp?null:(o.qfmt?o.qfmt(a-b):sinal(a-b,o.qdec||0));
  return qr(q,pt,Math.abs(v)/100,cor,o.tip||"",cls);}
function varCell(a,b,maior,pp,dec=1){
  if(a==null||b==null) return "—";
  const v=pp?a-b:variacao(a,b); if(v==null) return "—";
  const cls=Math.abs(v)<0.05?"flat":((v>0)===maior?"up-good":"down-bad");
  return `<span class="${cls}">${v>0?"+":""}${nf(v,dec)}${pp?" p.p.":"%"}</span>`;
}

/* Contas de um período (rs = linhas). Regras:
   - total     = TODAS as conversas (todas as linhas), inclusive BOT (Resultados) e as que ninguém atendeu.
   - humano    = conversas em que o cliente pediu uma pessoa = total − BOT (Resultados). É a base do % de "Equipe não atendeu" e "Cliente encerrou".
   - equipe    = atendimentos com atendente (g1+g2+g3). É a base de volume, ranking, pesquisas e tempo mediano.
   - concl, parou, encCli, naoAtend, cliEnc = quantidade de cada classe (g1, g2, g3, g4, g5). */
function metricas(rs){
  const notas=rs.filter(r=>r.a!=null).map(r=>r.a), comU=rs.filter(r=>r.u>=0);
  const cls={bot:0,g1:0,g2:0,g3:0,g4:0,g5:0};rs.forEach(r=>cls[r.cl]++);
  const porAt={};
  // TEMPO DE ATENDIMENTO = MEDIANA (o tempo do atendimento do meio), com TODOS os atendimentos com atendente, sem limite de horas.
  // A mediana não é puxada por poucas conversas muito longas (cliente que demora a responder ou nem responde), como a média era.
  // "tma" guarda a mediana em minutos e "tN" quantos atendimentos entraram. A avaliação continua sendo média.
  comU.forEach(r=>{const o=porAt[r.u]||(porAt[r.u]={vol:0,g1:0,g2:0,g3:0,env:0,resp:0,ts:[],tN:0,nSum:0,nN:0});
    o.vol++; o[r.cl]++; if(ehPesq(r))o.env++; if(r.s===RESP)o.resp++; if(r.t!=null)o.ts.push(r.t); if(r.a!=null){o.nSum+=r.a;o.nN++;}});
  Object.values(porAt).forEach(o=>{o.taxa=o.env?o.resp/o.env*100:null;o.tN=o.ts.length;o.tma=MEDIANA(o.ts);delete o.ts;o.nota=o.nN?o.nSum/o.nN:null;});
  // opções do menu, dias, horas e canais: todas as conversas (fila pela opção de Negócios, r.fo)
  const fila={};rs.forEach(r=>fila[r.fo]=(fila[r.fo]||0)+1);
  const dia=Array(7).fill(0);rs.forEach(r=>dia[r.wd]++);
  const heat=Array.from({length:7},()=>Array(24).fill(0));rs.forEach(r=>heat[r.wd][r.h]++);
  const canal={};rs.forEach(r=>canal[r.c]=(canal[r.c]||0)+1);
  const tOk=comU.filter(r=>r.t!=null).map(r=>r.t);   // tempos de todos os atendimentos com atendente
  const enviadas=comU.filter(ehPesq).length, respondidas=comU.filter(r=>r.s===RESP).length;
  return {total:rs.length,bot:cls.bot,humano:rs.length-cls.bot,equipe:comU.length,
    concl:cls.g1,parou:cls.g2,encCli:cls.g3,naoAtend:cls.g4,cliEnc:cls.g5,aberto:rs.filter(r=>ABERTO.has(r.s)).length,
    nota:notas.length?notas.reduce((a,b)=>a+b,0)/notas.length:null,nNotas:notas.length,enviadas,respondidas,
    taxa:enviadas?respondidas/enviadas*100:null,tma:MEDIANA(tOk),
    // acimaLim = atendimentos longos (só informativo: eles entram na mediana)
    tN:tOk.length,acimaLim:tOk.filter(t=>t>LIM_TMA).length,porAt,fila,dia,heat,canal,res:fila[FBOTR]||0};   // res = opção em destaque em Negócios: BOT (Resultados), o sistema novo
}
let MM=new Map(MESES.map(k=>[k,metricas(byMes.get(k))]));
const metSel=ks=>metricas(ks.flatMap(k=>byMes.get(k)));

// ---------- gráficos ----------
const charts={};
// linha de desempenho: cada trecho verde se subiu (alta) e vermelho se desceu (queda)
const corSeg=(c,inv)=>{const a=c.p0.parsed.y,b=c.p1.parsed.y;if(a==null||b==null||a===b)return css("--neutral");return (b>a)!==!!inv?css("--good"):css("--bad");};
function perfDs(vals,opt){opt=opt||{};if(!opt.labels&&vals.filter(v=>v!=null).length<2)return [];return [{type:"line",label:opt.label||"Desempenho",data:vals,borderWidth:3,tension:0,fill:false,order:0,
  isPerf:true,isTrend:!opt.labels,inv:!!opt.inv,spanGaps:true,
  segment:{borderColor:c=>corSeg(c,opt.inv)},borderColor:css("--ink-2"),
  pointRadius:6,pointHoverRadius:8,pointBackgroundColor:"#fff",pointBorderColor:css("--ink"),pointBorderWidth:2}];}
const trendDs=(vals)=>perfDs(vals);
const metaDs=()=>[];
const metaUserDs=(n,v)=>[{type:"line",label:`Meta (${nf(v,0)}%)`,data:Array(n).fill(v),borderColor:css("--bad"),borderDash:[2,4],borderWidth:2,pointRadius:0,pointHoverRadius:0,fill:false,order:0,isTrend:true}];
Chart.register({id:"perfArrows",afterDatasetsDraw(ch){const ctx=ch.ctx;ctx.save();ctx.font='700 11px "Inter", system-ui, sans-serif';ctx.textAlign="center";ctx.textBaseline="bottom";
  ch.data.datasets.forEach((ds,i)=>{if(!ds.isPerf)return;const meta=ch.getDatasetMeta(i);if(meta.hidden)return;const pts=meta.data;
    for(let j=1;j<pts.length;j++){const a=ds.data[j-1],b=ds.data[j];if(a==null||b==null||a===b)continue;const up=b>a,bom=up!==ds.inv;
      const x=(pts[j-1].x+pts[j].x)/2,y=ds.sub?Math.max(pts[j-1].y,pts[j].y)+24:Math.min(pts[j-1].y,pts[j].y)-10;const pc=a?((b-a)/Math.abs(a)*100):0;
      const dd=b-a,dec=(Number.isInteger(a)&&Number.isInteger(b))?0:(Math.abs(dd)<1?2:1),dq=ds.dif?ds.dif(j):(ds.difFmt?ds.difFmt(dd):sinal(dd,dec));
      const txt=ds.difSo?`${up?"▲ alta":"▼ queda"} ${dq}`:`${up?"▲ alta":"▼ queda"} ${nf(Math.abs(pc),1)}% (${dq})`;const w=ctx.measureText(txt).width+10;
      ctx.fillStyle="rgba(255,255,255,.92)";ctx.fillRect(x-w/2,y-15,w,16);ctx.fillStyle=bom?css("--good"):css("--bad");ctx.fillText(txt,x,y);}});
  ctx.restore();}});
Chart.register({id:"metaX",afterDatasetsDraw(ch,_,o){if(!o||o.v==null||!ch.scales.x)return;const ctx=ch.ctx,a=ch.chartArea,x=ch.scales.x.getPixelForValue(o.v);
  ctx.save();ctx.strokeStyle=css("--bad");ctx.lineWidth=2;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(x,a.top);ctx.lineTo(x,a.bottom);ctx.stroke();ctx.setLineDash([]);
  ctx.font='700 11px "Inter", system-ui, sans-serif';ctx.fillStyle=css("--bad");ctx.textAlign="center";ctx.textBaseline="bottom";ctx.fillText(o.txt||"meta",x,a.top-2);ctx.restore();}});
Chart.register({id:"diaCmp",afterDatasetsDraw(ch,_,o){if(!o||!o.on)return;const ctx=ch.ctx,dss=ch.data.datasets;ctx.save();
  for(let i=1;i<dss.length;i++){const mA=ch.getDatasetMeta(i-1),mB=ch.getDatasetMeta(i);if(mA.hidden||mB.hidden)continue;
    dss[i].data.forEach((b,j)=>{const a=dss[i-1].data[j];if(a==null||b==null)return;const eA=mA.data[j],eB=mB.data[j],up=b>a,cor=b===a?css("--neutral"):up?css("--good"):css("--bad");
      ctx.strokeStyle=cor;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(eA.x,eA.y);ctx.lineTo(eB.x,eB.y);ctx.stroke();ctx.fillStyle=cor;ctx.beginPath();ctx.arc(eB.x,eB.y,3.5,0,7);ctx.fill();
      const t=`${up?"▲":"▼"} ${a?nf(Math.abs((b-a)/a*100),1):"—"}% (${sinal(b-a)})`;ctx.font='700 10px "Inter", system-ui, sans-serif';const w=ctx.measureText(t).width;
      if(eB.base-eB.y>w+12){ctx.save();ctx.translate(eB.x,eB.base-6);ctx.rotate(-Math.PI/2);ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.fillText(t,0,0);ctx.restore();}});}
  ctx.restore();}});
// Linha de tendência (regressão linear: a reta que passa mais perto de todos os pontos), tracejada, na cor da série.
// Vale para as séries com trend:true e só com 3 pontos ou mais (com 2, a tendência seria a própria linha).
// Some junto quando a série é escondida na legenda.
Chart.register({id:"trendLines",afterDatasetsDraw(ch,_,o){if(!o||!o.on||!ch.scales.x||!ch.scales.y)return;const ctx=ch.ctx,a=ch.chartArea,sx=ch.scales.x,sy=ch.scales.y;
  ctx.save();ctx.beginPath();ctx.rect(a.left,a.top,a.right-a.left,a.bottom-a.top);ctx.clip();
  ch.data.datasets.forEach((ds,i)=>{if(!ds.trend||ch.getDatasetMeta(i).hidden)return;
    const p=ds.data.map((v,j)=>v==null||isNaN(v)?null:[j,+v]).filter(Boolean);if(p.length<3)return;
    const n=p.length,mx=p.reduce((s,q)=>s+q[0],0)/n,my=p.reduce((s,q)=>s+q[1],0)/n,
      d=p.reduce((s,q)=>s+(q[0]-mx)**2,0),b=d?p.reduce((s,q)=>s+(q[0]-mx)*(q[1]-my),0)/d:0,c=my-b*mx;
    const j0=p[0][0],j1=p[n-1][0];
    ctx.strokeStyle=ds.trendCor||(Array.isArray(ds.borderColor)?ds.borderColor[0]:ds.borderColor);ctx.globalAlpha=.7;ctx.lineWidth=2;ctx.setLineDash([7,5]);
    ctx.beginPath();ctx.moveTo(sx.getPixelForValue(j0),sy.getPixelForValue(c+b*j0));ctx.lineTo(sx.getPixelForValue(j1),sy.getPixelForValue(c+b*j1));ctx.stroke();});
  ctx.restore();}});
Chart.register({id:"endLabels",afterDatasetsDraw(ch,_,o){if(!o||!o.on)return;const ctx=ch.ctx,it=[];
  ch.data.datasets.forEach((ds,i)=>{if(!ds.endLbl)return;const meta=ch.getDatasetMeta(i);if(meta.hidden)return;let j=ds.data.length-1;while(j>=0&&ds.data[j]==null)j--;if(j<0)return;
    const el=meta.data[j];it.push({x:el.x,y:el.y,c:ds.borderColor,t:o.nome?ds.label:(o.fmt?o.fmt(ds.data[j]):nf(ds.data[j]))+(ds.sub&&ds.sub[j]?` (${ds.sub[j]})`:"")});});
  it.sort((a,b)=>a.y-b.y);for(let k=1;k<it.length;k++)if(it[k].y-it[k-1].y<14)it[k].y=it[k-1].y+14;
  ctx.save();ctx.font='700 11px "Inter", system-ui, sans-serif';ctx.textAlign="left";ctx.textBaseline="middle";ctx.lineJoin="round";
  it.forEach(a=>{ctx.strokeStyle="#fff";ctx.lineWidth=4;ctx.strokeText(a.t,a.x+10,a.y);ctx.fillStyle=a.c;ctx.fillText(a.t,a.x+10,a.y);});ctx.restore();}});
Chart.register({id:"valueLabels",afterDatasetsDraw(ch,_,o){if(!o||!o.on)return;const ctx=ch.ctx;ctx.save();
  const grp={},nLin=ch.data.datasets.filter((d,i)=>d.type==="line"||(!d.type&&ch.config.type==="line")).filter(d=>!d.noLabel&&!d.isTrend).length;
  ctx.font='600 11px "Inter", system-ui, sans-serif';ctx.fillStyle=css("--ink");
  ch.data.datasets.forEach((ds,i)=>{if(ds.isTrend||ds.noLabel)return;const meta=ch.getDatasetMeta(i);if(meta.hidden)return;
    meta.data.forEach((el,j)=>{const v=ds.data[j];if(v==null)return;const txt=o.fmt?o.fmt(v):nf(v);
      const sub=ds.sub&&ds.sub[j];
      if(meta.type==="line"&&ch.options.indexAxis!=="y"&&nLin>1){(grp[j]=grp[j]||[]).push({x:el.x,y:el.y,txt,sub,c:ds.borderColor,last:j===ds.data.length-1});return;}
      if(ch.options.indexAxis==="y"){ctx.textAlign="left";ctx.textBaseline="middle";const t2=txt+(sub?` (${sub})`:"");ctx.save();ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeText(t2,el.x+6,el.y);ctx.restore();ctx.fillText(t2,el.x+6,el.y);}
      else{ctx.textAlign="center";ctx.textBaseline="bottom";const y0=ds.colBar?el.base-6:ds.lblIn?el.y+(sub?32:20):(meta.type==="line"?el.y-9:el.y-4);if(ds.lblIn){if(Math.abs(el.base-el.y)<(sub?30:16))return;ctx.save();ctx.fillStyle="#fff";if(sub){ctx.font='500 10px "Inter", system-ui, sans-serif';ctx.fillText(sub,el.x,y0);ctx.font='600 11px "Inter", system-ui, sans-serif';ctx.fillText(txt,el.x,y0-12);}else ctx.fillText(txt,el.x,y0);ctx.restore();return;}
        if(sub){ctx.save();ctx.font='500 10px "Inter", system-ui, sans-serif';ctx.fillStyle=css("--ink-2");ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeText(sub,el.x,y0);ctx.fillText(sub,el.x,y0);ctx.restore();
          ctx.save();ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeText(txt,el.x,y0-12);ctx.restore();ctx.fillText(txt,el.x,y0-12);}
        else ctx.fillText(txt,el.x,y0);}});});
  const area=ch.chartArea;
  Object.values(grp).forEach(g=>{g.forEach(a=>a.h=a.sub?25:14);g.sort((a,b)=>a.y-b.y);
    g.forEach((a,k)=>{a.ty=a.y-a.h/2;if(k&&a.ty<g[k-1].ty+g[k-1].h+2)a.ty=g[k-1].ty+g[k-1].h+2;});
    const fim=g.length?g[g.length-1]:null;if(fim&&fim.ty+fim.h>area.bottom){let d=fim.ty+fim.h-area.bottom;for(let k=g.length-1;k>=0;k--){g[k].ty-=d;if(k&&g[k].ty>=g[k-1].ty+g[k-1].h+2)break;d=Math.max(0,g[k-1]?g[k-1].ty+g[k-1].h+2-g[k].ty:0);}}
    g.forEach(a=>{const esq=a.last,x=esq?a.x-10:a.x+10;ctx.textAlign=esq?"right":"left";ctx.textBaseline="top";ctx.lineJoin="round";
      ctx.font='700 11px "Inter", system-ui, sans-serif';ctx.strokeStyle="#fff";ctx.lineWidth=4;ctx.strokeText(a.txt,x,a.ty);ctx.fillStyle=a.c;ctx.fillText(a.txt,x,a.ty);
      if(a.sub){ctx.font='500 9.5px "Inter", system-ui, sans-serif';ctx.strokeText(a.sub,x,a.ty+13);ctx.fillStyle=css("--ink-2");ctx.fillText(a.sub,x,a.ty+13);}
      if(Math.abs(a.ty+6-a.y)>8){ctx.strokeStyle=a.c;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a.x+(esq?-5:5),a.y);ctx.lineTo(x+(esq?2:-2),a.ty+6);ctx.stroke();}});});
  ctx.restore();}});
// cascata: linha pontilhada ligando cada degrau ao próximo + valor escrito em cima (degrau = diferença; colunas cheias = total)
Chart.register({id:"cascata",afterDatasetsDraw(ch,_,o){if(!o||!o.on)return;const ctx=ch.ctx,ds=ch.data.datasets[0],m=ch.getDatasetMeta(0),sy=ch.scales.y;if(!ds||m.hidden)return;ctx.save();
  ctx.setLineDash([3,3]);ctx.strokeStyle=css("--ink-2");ctx.globalAlpha=.5;ctx.lineWidth=1;
  m.data.forEach((el,i)=>{const nx=m.data[i+1];if(!nx)return;const y=sy.getPixelForValue(ds.data[i][1]);ctx.beginPath();ctx.moveTo(el.x+el.width/2,y);ctx.lineTo(nx.x-nx.width/2,y);ctx.stroke();});
  ctx.setLineDash([]);ctx.globalAlpha=1;ctx.font='700 11.5px "Inter", system-ui, sans-serif';ctx.textAlign="center";ctx.textBaseline="bottom";ctx.lineJoin="round";
  m.data.forEach((el,i)=>{const [a,b]=ds.data[i],d=ds.difs[i],y=sy.getPixelForValue(Math.max(a,b))-5,t=d==null?nf(b):sinal(d);
    ctx.strokeStyle="#fff";ctx.lineWidth=4;ctx.strokeText(t,el.x,y);ctx.fillStyle=d==null?css("--ink"):css(d>=0?"--good":"--bad");ctx.fillText(t,el.x,y);});
  ctx.restore();}});
function grad(ctx,area,cor){const g=ctx.createLinearGradient(0,area.top,0,area.bottom);g.addColorStop(0,cor+"50");g.addColorStop(1,cor+"00");return g;}
function mk(id,cfg){
  if(charts[id])charts[id].destroy();
  Chart.defaults.font.family='"Inter", system-ui, sans-serif';Chart.defaults.color=css("--ink-2");
  const o=cfg.options||{}, horiz=o.indexAxis==="y";
  const nLeg=cfg.data.datasets.filter(d=>!d.hideLegend).length;
  const plugins=Object.assign({
    legend:{display:nLeg>1,position:"bottom",labels:{boxWidth:10,boxHeight:10,usePointStyle:true,pointStyle:"circle",padding:16,generateLabels:ch=>Chart.defaults.plugins.legend.labels.generateLabels(ch).map(it=>{const d=ch.data.datasets[it.datasetIndex],b=d.corBase;if(b){it.fillStyle=Array.isArray(b)?b[0]:b;it.strokeStyle=it.fillStyle;}return it;}),filter:(it,data)=>!data.datasets[it.datasetIndex].hideLegend}},
    tooltip:{backgroundColor:"rgba(13,27,62,.96)",titleColor:"#ffffff",bodyColor:"#e3eaf7",footerColor:"#b9c8e6",borderColor:"rgba(255,255,255,.14)",borderWidth:1,padding:14,cornerRadius:8,boxPadding:6,titleFont:{size:15,weight:"700"},bodyFont:{size:13.5},footerFont:{size:13,weight:"600"},bodySpacing:6,callbacks:Object.assign({afterLabel:it=>{const s=it.dataset.sub||it.dataset.subTip;return s&&s[it.dataIndex]?"  "+s[it.dataIndex]:"";}},cfg.tip||{})},
    valueLabels:cfg.labels||{on:false}},o.plugins||{});
  if(o.plugins&&o.plugins.legend&&o.plugins.legend.display===false) plugins.legend={display:false};
  cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,animation:{duration:650,easing:"easeOutQuart"},layout:{padding:{top:20,right:horiz?44:8}},interaction:{mode:"index",intersect:false}},o,{plugins});
  for(const ax of Object.values(cfg.options.scales||{})){ax.grid=Object.assign({color:css("--grid"),drawTicks:false},ax.grid||{});ax.border={display:false,dash:[4,4]};ax.ticks=Object.assign({padding:6},ax.ticks||{});}
  charts[id]=new Chart(document.getElementById(id),cfg);
}
const xy=y=>({x:{grid:{display:false}},y:Object.assign({beginAtZero:true,ticks:{callback:v=>nf(v)}},y||{})});
const hz=()=>({x:{beginAtZero:true,ticks:{callback:v=>nf(v)}},y:{grid:{display:false},ticks:{autoSkip:false}}});
// barras com degradê suave (mesma cor, mais clara na base) e cantos arredondados
function rgba(cor,a){const m=/^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(cor).trim());if(!m)return null;const n=parseInt(m[1],16),a0=m[2]?parseInt(m[2],16)/255:1;return `rgba(${n>>16},${(n>>8)&255},${n&255},${(a*a0).toFixed(3)})`;}
const degrade=cor=>c=>{const v=Array.isArray(cor)?cor[c.dataIndex%cor.length]:cor,ch=c.chart,ar=ch.chartArea,claro=rgba(v,.62);if(!ar||!claro)return v;
  const hz=ch.options.indexAxis==="y",g=hz?ch.ctx.createLinearGradient(ar.left,0,ar.right,0):ch.ctx.createLinearGradient(0,ar.bottom,0,ar.top);g.addColorStop(0,claro);g.addColorStop(1,rgba(v,1));return g;};
const barDs=(label,data,cor,extra)=>Object.assign({type:"bar",label,data,backgroundColor:degrade(cor),hoverBackgroundColor:cor,corBase:cor,borderRadius:8,borderSkipped:false,maxBarThickness:52,order:1},extra||{});
const lineDs=(label,data,cor,area)=>({type:"line",label,data,borderColor:cor,
  backgroundColor:area?(c=>{const ch=c.chart;return ch.chartArea?grad(ch.ctx,ch.chartArea,cor):cor+"22";}):cor,
  fill:!!area,borderWidth:3,pointRadius:5,pointHoverRadius:7,pointBackgroundColor:"#fff",pointBorderColor:cor,pointBorderWidth:2,tension:.3,spanGaps:true,order:1});

// ---------- filtros de meses ----------
const sel={evo:MESES.filter(k=>k.startsWith(MESES[MESES.length-1].slice(0,4))),s2:[MESES[MESES.length-1]],s3:[MESES[MESES.length-1]],s4:[MESES[MESES.length-1]]};
function chips(id,key,onChange){
  const el=document.getElementById(id);
  const draw=()=>{const todos=sel[key].length===MESES.length;
    el.innerHTML=`<button type="button" class="todos" data-k="*" aria-pressed="${todos}">Todos</button>`+
      MESES.map(k=>`<button type="button" data-k="${k}" aria-pressed="${sel[key].includes(k)}">${ml(k)}${mesParcial(k)?"*":""}</button>`).join("");};
  el.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const k=b.dataset.k;
    if(k==="*") sel[key]=sel[key].length===MESES.length?[MESES[MESES.length-1]]:[...MESES];
    else if(sel[key].includes(k)){if(sel[key].length>1)sel[key]=sel[key].filter(x=>x!==k);}
    else sel[key]=[...sel[key],k].sort();
    draw();onChange();});
  draw();
}
const st={g:"mes",k:null,moeda:"BRL",cot:(MSG.length&&MSG[MSG.length-1].cotacao)||5.12,rank:"vol",pesq:"ind",metaPesq:METAS.taxa.v,metaNota:METAS.nota.v,metaPesqG:METAS.taxa.v,metaNotaG:METAS.nota.v,metaTma:METAS.tma.v,opt:null};
// As metas valem para todos e vêm só do banco (Configurações > Metas). Os campos de meta da aba "Atendimento e equipe"
// são uma simulação: mudam só esta tela e voltam à meta oficial ao recarregar. Nada é guardado no navegador
// (as chaves antigas "lamic-meta-*" são apagadas para não sobrar meta velha em nenhum computador).
try{["lamic-meta-pesq","lamic-meta-pesq-g","lamic-meta-nota","lamic-meta-nota-g","lamic-meta-tma"].forEach(k=>localStorage.removeItem(k));}catch(e){}
let faixaNome=null;
const nomeDe=ks=>faixaNome?faixaNome:ks.length>1?`${ml(ks[0])} a ${ml(ks[ks.length-1])} (${ks.length} meses)`:mL(ks[0]);
const modoTxt=(id,ks)=>{document.getElementById(id).textContent=ks.length===1?`Detalhe de ${mL(ks[0])}${anterior(ks[0])?", comparado com "+mL(anterior(ks[0])):""}`:`Comparando: ${ks.map(ml).join(", ")}`;};

// ---------- SLIDE 1 ----------
function grupos(g){const m=new Map();R.forEach(r=>{const k=chave[g](r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);});return new Map([...m.entries()].sort((a,b)=>a[0]<b[0]?-1:1));}
function msgPeriodo(g,k){const es=g==="mes"?MSG.filter(m=>m.mes===k):g==="ano"?MSG.filter(m=>m.mes.startsWith(k)):[];
  return es.length?{enviadas:es.reduce((a,m)=>a+(m.enviadas||0),0),parcial:es.filter(msgParcial)}:null;}
const isoD=d=>d.toISOString().slice(0,10), dIso=s=>new Date(s+"T00:00:00Z"), brD=s=>s.split("-").reverse().join("/");
const D0=R[0].ds, D1=R[R.length-1].ds;
function msgDatas(de,ate){const es=MSG.filter(m=>m.inicio>=de&&(m.fim<=ate||(ate===D1&&m.fim.slice(0,7)===ate.slice(0,7))));
  return es.length?{enviadas:es.reduce((a,m)=>a+(m.enviadas||0),0),parcial:es.filter(msgParcial)}:null;}
const addD=(x,n)=>isoD(new Date(dIso(x).getTime()+n*864e5)), maxS=(a,b)=>a>b?a:b;
const fimMes=k=>{const x=isoD(new Date(Date.UTC(+k.slice(0,4),+k.slice(5,7),0)));return x>D1?D1:x;};
const fimReal=k=>isoD(new Date(Date.UTC(+k.slice(0,4),+k.slice(5,7),0)));
// mês em andamento (os dados acabam antes do fim do mês): compara com os mesmos dias do mês anterior
function antMesmosDias(de,ate){const k=de.slice(0,7);if(de!==k+"-01"||ate!==D1||ate.slice(0,7)!==k||fimReal(k)<=D1)return null;
  const fa=isoD(new Date(dIso(de)-864e5)), aAte=fa.slice(0,8)+(ate.slice(8)<fa.slice(8)?ate.slice(8):fa.slice(8));return {k:fa.slice(0,7),aDe:fa.slice(0,8)+"01",aAte};}
const iniMes=k=>maxS(k+"-01",D0);
const FX={}; [1,2,3,4].forEach(n=>FX[n]={de:iniMes(D1.slice(0,7)),ate:D1});
const RENDER={};
// filtro de datas: um só, na barra do topo (filtros gerais, no fim deste arquivo); FX[n] = datas de cada aba
function pintaFaixa(){}
const mesesDe=(de,ate)=>MESES.filter(k=>k+"-01"<=ate&&fimMes(k)>=de);
const QD=["atend","equipe","negocios","meta"],selQ={};
{const ks=mesesDe(FX[1].de,FX[1].ate);QD.forEach(q=>selQ[q]=ks.length?ks:[MESES[MESES.length-1]]);}
// quadros do resumo (js/resumo.js): só apresentação; os números são os mesmos de metricas(). selQ = meses do período do topo
function renderQuadros(){if(!(window.LAMIC&&window.LAMIC.resumoQuadros))return;
  window.LAMIC.resumoQuadros({ksQ:selQ,MESES,MM,dic,MSG,ml,mL,nm,nf,qr,esc,st,mesParcial,INF,metas:(DADOS.metas||{})});}
// abas 2 a 4: os meses que tocam as datas; cada mês conta só os dias dentro das datas
function comFaixa(n,key,fn){const {de,ate}=FX[n];pintaFaixa(n);
  const ks=MESES.filter(k=>k+"-01"<=ate&&fimMes(k)>=de); sel[key]=ks;
  const bM=byMes,mM=MM; const nb=new Map(byMes), nmm=new Map(MM);
  ks.forEach(k=>{const rs=bM.get(k).filter(r=>r.ds>=de&&r.ds<=ate);nb.set(k,rs);nmm.set(k,metricas(rs));});
  {const mc=antMesmosDias(de,ate);if(mc&&bM.get(mc.k)){const rs=bM.get(mc.k).filter(r=>r.ds<=mc.aAte);nb.set(mc.k,rs);nmm.set(mc.k,metricas(rs));}}
  // um mês só com datas parciais: não compara com o mês anterior inteiro

  const cheio=de===iniMes(ks[0])&&ate===fimMes(ks[ks.length-1]);
  faixaNome=cheio?null:`${brD(de)} a ${brD(ate)}`;
  semAnt=ks.length===1&&!cheio;
  byMes=nb;MM=nmm;try{fn();}finally{byMes=bM;MM=mM;faixaNome=null;semAnt=false;}
}
function renderVisao(){
  const de=FX[1].de,ate=FX[1].ate,dias=Math.round((dIso(ate)-dIso(de))/864e5)+1;
  const mesInteiro=de.slice(8)==="01"&&de.slice(0,7)===ate.slice(0,7)&&(isoD(new Date(dIso(ate).getTime()+864e5)).slice(8)==="01"||ate===D1);
  // mês inteiro: compara com o mês anterior inteiro; datas livres: mesmo número de dias imediatamente antes
  const mc=antMesmosDias(de,ate);
  const aAte=mc?mc.aAte:isoD(new Date(dIso(de)-864e5)),aDe=mc?mc.aDe:mesInteiro?aAte.slice(0,8)+"01":isoD(new Date(dIso(de)-dias*864e5));
  pintaFaixa(1);
  const rows=R.filter(r=>r.ds>=de&&r.ds<=ate), rowsA=aAte>=D0?R.filter(r=>r.ds>=aDe&&r.ds<=aAte):[];
  const M=metricas(rows),A=rowsA.length&&(aDe>=D0||mesInteiro)?metricas(rowsA):null;
  const nome=mesInteiro?mL(de.slice(0,7)):`${brD(de)} a ${brD(ate)}`;
  document.getElementById("tVisao").innerHTML=`Resumo <span class="tit-ref">· ${nome}</span>`;
  // números do período para os balões "i" dos cards (js/info.js mostra "Neste período: ...")
  window.LAMIC.infoDados={periodo:nome,total:M.total,bot:M.bot,humano:M.humano,equipe:M.equipe,naoAtend:M.naoAtend,cliEnc:M.cliEnc,
    tN:M.tN,acimaLim:M.acimaLim,tma:M.tma,enviadas:M.enviadas,respondidas:M.respondidas,nNotas:M.nNotas,nota:M.nota};
  const dq=k=>A&&M[k]!=null&&A[k]!=null?sinal(M[k]-A[k]):null;
  const v=k=>A?variacao(M[k],A[k]):null;
  // % das conversas que pediram uma pessoa (total − BOT Resultados)
  const pc=(X,k)=>X&&X.humano?X[k]/X.humano*100:null, pNA=pc(M,"naoAtend"), pCE=pc(M,"cliEnc");
  const MS=msgDatas(de,ate),MSa=A?msgDatas(aDe,aAte):null;
  // ordem dos 8 cards: linha 1 = volume e quem ficou sem atendimento; linha 2 = qualidade
  const kp=[["Total de atendimentos",nf(M.total),chip(v("total"),true,false,dq("total"))],
    ["Equipe não atendeu",`${nf(pNA,1)}<small>%</small>`,`<span class="d flat">${nf(M.naoAtend)} de ${nf(M.humano)} conversas</span>`+(A?chip(pNA-pc(A,"naoAtend"),false,true):chip(null))],
    ["Cliente encerrou",`${nf(pCE,1)}<small>%</small>`,`<span class="d flat">${nf(M.cliEnc)} de ${nf(M.humano)} conversas</span>`+(A?chip(pCE-pc(A,"cliEnc"),false,true):chip(null))],
    MS?["Mensagens enviadas",nf(MS.enviadas),MS.parcial.length?`<span class="d flat">dados parciais (até ${MS.parcial[0].fim.split("-").reverse().join("/")})</span>`:(MSa?chip(variacao(MS.enviadas,MSa.enviadas),false,false,sinal(MS.enviadas-MSa.enviadas)):chip(null))+(ativos().length?'<span class="d flat">painel do WhatsApp: segue só o período</span>':"")]:null,
    ["Atendimentos em aberto",nf(M.aberto),'<span class="d flat">no momento do export</span>'],
    ["Tempo mediano de atendimento",`${nf(M.tma)} <small>min</small>`,chip(v("tma"),false,false,A&&M.tma!=null&&A.tma!=null?sinal(Math.round(M.tma-A.tma))+" min":null)+metaPill("tma",M.tma)],
    ["Pesquisas respondidas",`${nf(M.taxa,1)}<small>%</small>`,`<span class="d flat">${nf(M.respondidas)} de ${nf(M.enviadas)} enviadas</span>`+(A?chip(M.taxa-A.taxa,true,true):chip(null))+metaPill("taxa",M.taxa)],
    ["Avaliação média geral",`${nf(M.nota,2)} <small>/ 5</small>`,chip(v("nota"),true)+metaPill("nota",M.nota)]];
  document.getElementById("kpis").innerHTML=kp.map(x=>x?`<div class="kpi"><span class="k">${x[0]}</span>${INF(x[0],"info-abs")}<span class="v num">${x[1]}</span>${x[2]}</div>`:
    `<div class="kpi na"><span class="k">Mensagens enviadas</span>${INF("Mensagens enviadas","info-abs")}<span class="v">Sem print do painel cobrindo essas datas</span><span class="d flat">painel do WhatsApp</span></div>`).join("");
  // guia "Como ler os cards": saiu da tela (o "i" de cada card já explica); só escreve se a caixa voltar a existir
  const gv=document.getElementById("rVisao"); if(gv) gv.innerHTML=`<b class="guia-t">Como ler os cards</b><ul>`+
    `<li><b>Total de atendimentos</b> = todas as conversas de <b>${nome}</b>: ${nf(M.total)}. Dessas, <b>${nf(M.bot)}</b> o BOT resolveu sozinho (BOT Resultados) e <b>${nf(M.humano)}</b> pediram uma pessoa.</li>`+
    `<li>Das que pediram uma pessoa: <b>${nf(M.equipe)}</b> foram atendidas pela equipe, <b>${nf(M.naoAtend)}</b> ficaram mais de ${HL} sem ninguém atender e o sistema encerrou (<b>Equipe não atendeu</b>) e <b>${nf(M.cliEnc)}</b> o cliente saiu antes de ser atendido (<b>Cliente encerrou</b>).</li>`+
    `<li><b>Setas ▲ ▼</b> comparam com o período anterior. <span class="up-good">Verde</span> = melhorou, <span class="down-bad">vermelho</span> = piorou. Em equipe não atendeu, cliente encerrou, tempo e mensagens, cair é o bom.</li>`+
    `<li><b>Selo de meta</b>: "✓ meta atingida" ou "✕ abaixo da meta".</li>`+
    `<li><b>Tempo mediano</b> só conta atendimentos com atendente: metade durou menos, metade durou mais. <b>Em aberto</b> é a foto do momento em que a planilha foi exportada.</li>`+
    `<li><b>Pesquisas respondidas</b> é quanto das pesquisas enviadas voltou respondido. <b>Avaliação</b> é a nota média de 1 a 5. <b>Mensagens enviadas</b> vem do painel do WhatsApp (Meta).</li>`+
    `</ul><p class="guia-pe">O ⓘ de cada card mostra a conta completa.</p>`;
}
function ringPct(v,meta){if(v==null)return "—";const r=7,C=2*Math.PI*r,f=Math.max(0,Math.min(1,v/100)),cor=meta!=null?(v>=meta?"var(--good)":"var(--bad)"):"var(--brand)";
  return `<span class="ring"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="${r}" fill="none" stroke="var(--line)" stroke-width="3"/><circle cx="9" cy="9" r="${r}" fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(C*f).toFixed(2)} ${C.toFixed(2)}"/></svg>${nf(v,1)}%</span>`;}
function renderEvo(){
  const ks=sel.evo, E=ks.map(k=>MM.get(k)), L=ks.map(k=>ml(k)+(mesParcial(k)?"*":""));
  const tot=E.map(m=>m.total);
  mk("cEvoTotal",{data:{labels:L,datasets:[barDs("Atendimentos",tot,css("--single")),...trendDs(tot).map(d=>Object.assign(d,{dif:j=>sinal(tot[j]-tot[j-1])}))]},options:{scales:xy()},labels:{on:true}});
}

// ---------- SLIDE 2 ----------
function renderS2(){comFaixa(2,"s2",renderS2_);}
function renderS2_(){
  const ks=sel.s2, multi=ks.length>1, M=metSel(ks), kA=!multi?anterior(ks[0]):null, A=kA?MM.get(kA):null, nomeSel=nomeDe(ks);
  modoTxt("modo2",ks);
  const ats=ATS.filter(u=>M.porAt[u]), L=ks.map(ml);
  const serieMes=fn=>PRINC.filter(u=>M.porAt[u]).map(u=>lineDs(nm(u),ks.map(k=>{const o=MM.get(k).porAt[u];return o?fn(o):null;}),css(corAt[u]),false));
  ["cVol","cPesq","cNota","cTma"].forEach(id=>{const ch=document.getElementById(id).parentElement;ch.style.height="";ch.hidden=false;
    const mx=ch.nextElementSibling;if(mx&&mx.classList.contains("mx"))mx.hidden=true;});
  document.getElementById("volModo").hidden=!multi;
  // sub-abas da aba Atendimento e equipe: Volume, Pesquisas, Tempo mediano (a última aberta fica guardada)
{const KS="lamic-s2-aba",bar=document.getElementById("s2abas");
  const abre=id=>{bar.querySelectorAll("[data-sa]").forEach(b=>b.setAttribute("aria-selected",b.dataset.sa===id));
    document.querySelectorAll(".s2-p").forEach(p=>p.closest("section").hidden=p.dataset.sa!==id);
    try{localStorage.setItem(KS,id);}catch(e){} window.dispatchEvent(new Event("resize"));};
  let a0="equipe";try{a0=localStorage.getItem(KS)||a0;}catch(e){}
  if(!bar.querySelector(`[data-sa="${a0}"]`))a0="equipe";
  bar.onclick=e=>{const b=e.target.closest("[data-sa]");if(b)abre(b.dataset.sa);}; abre(a0);}
document.querySelectorAll("#volModo button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.vm===(st.volModo||"qtd")));
  /* Matriz (vários meses) para taxas e médias com meta: linha = atendente (+ geral), coluna = mês.
     Cor da célula = distância da meta (verde bateu, vermelho não bateu; mais forte = mais longe).
     Amostra pequena (menos de o.minN) fica clara com alerta. Última coluna: variação do 1º ao último mês + linha de tendência. */
  const matriz=(id,o)=>{const ch=document.getElementById(id).parentElement;let mx=ch.nextElementSibling;
    if(!mx||!mx.classList.contains("mx")){mx=document.createElement("div");mx.className="mx";ch.after(mx);}
    ch.hidden=true;mx.hidden=false;
    const linhas=[...linhasAt,{u:null,label:o.geral}];
    const cel=(mm,u,k)=>{const v=o.val(mm,u),n=o.n(mm,u);if(v==null)return `<td class="mx-na">—</td>`;
      const d=(v-o.meta)*(o.maior?1:-1),ok=d>=-1e-9,f=Math.min(1,Math.abs(d)/o.escala),pouco=n<o.minN;
      const bg=pouco?"var(--soft)":`color-mix(in srgb, var(${ok?"--good":"--bad"}) ${Math.round(10+f*45)}%, #fff)`,fg=!pouco&&f>.7?"#fff":"var(--ink)";
      const tip=`${u==null?o.geral:nm(u)} · ${mL(k)}: ${o.fmt(v)} (${o.sub(mm,u)}) · meta ${o.metaTxt} · ${ok?"meta atingida":"abaixo da meta"}${pouco?" · amostra pequena, leia com cuidado":""}`;
      return `<td class="mx-c${pouco?" pouco":""}" style="background:${bg};color:${fg}" data-tip="${esc(tip)}"><b>${o.fmt(v)}${pouco?' <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>':""}</b><small>${o.sub(mm,u)}</small></td>`;};
    const spark=vs=>{const p=vs.map((v,i)=>v==null?null:[i,v]).filter(Boolean);if(p.length<2)return "";const mn=Math.min(...p.map(x=>x[1])),mxv=Math.max(...p.map(x=>x[1])),W=72,H=22,
      X=i=>2+i/(vs.length-1)*(W-4),Y=v=>mxv===mn?H/2:H-2-(v-mn)/(mxv-mn)*(H-4),pts=p.map(([i,v])=>`${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" "),l=p[p.length-1];
      return `<svg class="mx-sp" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts}"/><circle cx="${X(l[0]).toFixed(1)}" cy="${Y(l[1]).toFixed(1)}" r="2.5"/></svg>`;};
    const varia=u=>{const vs=ks.map(k=>o.val(MM.get(k),u)),p=vs.filter(v=>v!=null);if(p.length<2)return `<td class="mx-v">—</td>`;
      const d=p[p.length-1]-p[0],flat=Math.abs(d)<o.tol,bom=(d>0)===o.maior;
      return `<td class="mx-v"><span class="${flat?"flat":bom?"up-good":"down-bad"}">${flat?"=":d>0?"▲":"▼"} ${sinal(d,o.dec)}${o.un}</span>${spark(vs)}</td>`;};
    mx.innerHTML=`<table><thead><tr><th>Atendente</th>${ks.map(k=>`<th>${ml(k)}${mesParcial(k)?"*":""}</th>`).join("")}<th>${ml(ks[0])} → ${ml(ks[ks.length-1])}</th></tr></thead><tbody>`+
      linhas.map(r=>`<tr${r.u==null?' class="mx-tot"':""}><th scope="row">${r.u==null?"":`<span class="dot" style="background:var(${corAt[r.u]})"></span>`}${esc(r.label)}</th>${ks.map(k=>cel(MM.get(k),r.u,k)).join("")}${varia(r.u)}</tr>`).join("")+
      `</tbody></table><p class="mx-leg"><span class="mx-k ok"></span>bateu a meta <span class="mx-k no"></span>abaixo da meta · cor mais forte = mais longe da meta <span class="mx-k pc"></span><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> menos de ${o.minN} ${o.nTxt}: amostra pequena</p>`;};
  // vários meses: barras horizontais agrupadas (linha = atendente, barra = mês; mês mais recente = azul mais escuro)
  // vários meses: gráfico de linha, uma cor por atendente; valor escrito no último mês e todos os meses no tooltip
  const lineMes=(id,rows,fn,o)=>{o=o||{};
    document.getElementById(id).parentElement.style.height=(o.allLabels&&id!=="cVol"?460:380)+"px";
    const ds=[];
    // trend:true = o plugin "trendLines" desenha a linha de tendência tracejada desta série (só com 3 meses ou mais)
    if(o.col){const cv=ks.map(k=>o.col(MM.get(k)));ds.push(barDs(o.colLabel||"Geral",cv,css("--geral"),{order:5,maxBarThickness:64,borderRadius:8,colBar:true,trend:true,trendCor:css("--ink-2"),
      sub:o.colSub?ks.map(k=>o.colSub(MM.get(k))):undefined}));}
    // linhas retas (sem curva) entre os meses, uma cor por atendente
    ds.push(...rows.map(r=>{const cor=r.u==null?css("--brand"):css(corAt[r.u]);
      return Object.assign(lineDs(r.label,ks.map(k=>fn(MM.get(k),r)),cor,false),{tension:0,borderWidth:r.u==null?4:3,pointRadius:5,pointHoverRadius:8,
        pointBackgroundColor:"#fff",pointBorderColor:cor,pointBorderWidth:2.5,endLbl:true,noLabel:!o.allLabels,order:1,trend:true,sub:o.sub?ks.map(k=>o.sub(MM.get(k),r)):undefined});}));
    if(o.meta!=null) ds.push(...metaUserDs(ks.length,o.meta).map(d=>Object.assign(d,{label:o.metaTxt||"Meta"})));
    mk(id,{data:{labels:L,datasets:ds},options:{layout:{padding:{top:16,right:o.padR||70}},
      scales:Object.assign(xy(Object.assign({ticks:{callback:o.tick||(v=>nf(v))}},o.y||{})),{x:{grid:{display:false},offset:true}}),
      plugins:{endLabels:{on:true,fmt:o.fmt,nome:!!o.allLabels},trendLines:{on:true}}},labels:{on:true,fmt:o.fmt},tip:{label:c=>`${c.dataset.label}: ${o.fmt?o.fmt(c.raw):nf(c.raw)}`}});};
  const linhasAt=PRINC.filter(u=>M.porAt[u]).map(u=>({u,label:nm(u)}));
  const cmpTxt=nomeDe(ks);

  // ranking
  const crit={
    vol:{t:"quantidade de atendimentos",f:o=>o.vol,fmt:o=>[`${nf(o.vol)} atendimentos`,`${nf(M.equipe?o.vol/M.equipe*100:null,1)}% da equipe`],maior:true},
    nota:{t:"pontos de avaliação (nota média × quantidade de avaliações)",f:o=>o.nN?o.nota*o.nN:null,fmt:o=>[`nota ${nf(o.nota,2)}`,`${nf(o.nN)} avaliações`],maior:true},
    taxa:{t:"quantidade de pesquisas respondidas",f:o=>o.resp,fmt:o=>[`${nf(o.resp)} respondidas`,`${nf(o.taxa,1)}% de ${nf(o.env)} enviadas`],maior:true},
    tma:{t:"menor tempo mediano",f:o=>o.tma,fmt:o=>[`${nf(o.tma)} min`,`${nf(o.tN)} atendimentos`],maior:false}}[st.rank];
  const elig=ats.filter(u=>(st.rank!=="tma"||M.porAt[u].tN>=30)&&crit.f(M.porAt[u])!=null)
    .sort((a,b)=>crit.maior?crit.f(M.porAt[b])-crit.f(M.porAt[a]):crit.f(M.porAt[a])-crit.f(M.porAt[b]));
  document.querySelectorAll("#rankCrit button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.r===st.rank));
  document.getElementById("subRank").textContent=`${nomeSel} · por ${crit.t}${st.rank==="tma"?" · mín. 30 atendimentos":""}`;
  document.getElementById("podium").innerHTML=[[1,"p2"],[0,"p1"],[2,"p3"]].map(([i,c])=>{const u=elig[i];if(u==null)return `<div class="step ${c}"></div>`;
    return `<div class="step ${c}"><span class="medal">${i+1}º</span><span class="who">${nm(u)}</span>${crit.fmt(M.porAt[u]).map((x,j)=>`<span class="val${j?" val2":""}">${x}</span>`).join("")}<div class="blk">${i+1}</div></div>`;}).join("");
  const resto=elig.slice(3);document.getElementById("rankBox").hidden=!resto.length;
  const eqT=M.equipe;
  const anel=(u,o)=>st.rank==="vol"&&eqT?`${nf(o.vol)} atendimentos · ${qr(null,nf(o.vol/eqT*100,1)+"% da equipe",o.vol/eqT,`var(${corAt[u]})`,`${nm(u)}: ${nf(o.vol)} de ${nf(eqT)} atendimentos da equipe (${nf(o.vol/eqT*100,1)}%)`)}`
    :st.rank==="taxa"&&o.taxa!=null?`${nf(o.resp)} respondidas · ${qr(null,`${nf(o.taxa,1)}% de ${nf(o.env)} enviadas`,o.taxa/100,o.taxa>=st.metaPesq?"var(--good)":"var(--bad)",`${nm(u)}: ${nf(o.resp)} de ${nf(o.env)} pesquisas enviadas foram respondidas (${nf(o.taxa,1)}%) · meta ${nf(st.metaPesq)}%`)}`
    :crit.fmt(o).join(" · ");
  document.getElementById("rankRest").innerHTML=resto.map((u,i)=>`<li><span><b>${i+4}º</b> ${nm(u)}</span><span>${anel(u,M.porAt[u])}</span></li>`).join("");

  // volume
  const atsV=ats.slice().sort((a,b)=>M.porAt[b].vol-M.porAt[a].vol);
  if(!multi){
    document.getElementById("hVol").textContent="Atendimentos por atendente";
    document.getElementById("sVol").textContent=cmpTxt;
    mk("cVol",{data:{labels:atsV.map(nm),datasets:[...(false?[barDs(mL(kA),atsV.map(u=>A.porAt[u]?.vol??0),css("--axis"),{maxBarThickness:20,hideLegend:true})]:[]),
      barDs(mL(ks[0]),atsV.map(u=>M.porAt[u].vol),atsV.map(u=>css(corAt[u])),{maxBarThickness:20,hideLegend:true})]},
      options:{indexAxis:"y",plugins:{legend:{display:false}},scales:hz()},labels:{on:true}});
  } else {
    document.getElementById("hVol").textContent="Atendimentos por atendente";
    // colunas empilhadas: altura = equipe, pedaço = atendente (quem tem menos de 3% entra em "Outros"); seletor Quantidade / % da equipe
    const pct=st.volModo==="pct", tot=ks.map(k=>MM.get(k).equipe), outros=ATS.filter(u=>!PRINC.includes(u)&&ks.some(k=>MM.get(k).porAt[u]));
    document.getElementById("sVol").textContent=pct?"Fatia de cada atendente no total da equipe em cada mês (cada coluna = 100%)":"Altura da coluna = total da equipe (escrito embaixo do mês) · cada cor = uma atendente";
    const series=[...linhasAt.map(r=>({label:r.label,cor:css(corAt[r.u]),us:[r.u]})),...(outros.length?[{label:`Outros (${outros.length})`,cor:css("--axis"),us:outros}]:[])];
    const dsV=series.map(se=>{const q=ks.map(k=>se.us.reduce((a,u)=>a+(MM.get(k).porAt[u]?.vol||0),0));
      return barDs(se.label,q.map((x,i)=>pct?(tot[i]?+(x/tot[i]*100).toFixed(1):null):x),se.cor,{stack:"v",borderRadius:0,maxBarThickness:72,lblIn:true,q});});
    mk("cVol",{data:{labels:ks.map((k,i)=>[ml(k)+(mesParcial(k)?"*":""),nf(tot[i])]),datasets:dsV},
      options:{scales:{x:{stacked:true,grid:{display:false},ticks:{font:{weight:"600"}}},y:{stacked:true,beginAtZero:true,max:pct?100:undefined,ticks:{callback:v=>pct?nf(v)+"%":nf(v)}}}},
      labels:{on:true,fmt:v=>pct?nf(v,0)+"%":nf(v)},
      tip:{label:c=>{const i=c.dataIndex,q=c.dataset.q[i];return `${c.dataset.label}: ${nf(q)} (${nf(tot[i]?q/tot[i]*100:null,1)}% da equipe)`;},footer:it=>`Total da equipe: ${nf(tot[it[0].dataIndex])}`}});
  }
  const totV=atsV.reduce((s,u)=>s+M.porAt[u].vol,0);
  document.getElementById("sAtTbl").textContent=nomeSel;
  const cab=multi?`<th>Atendente</th><th>Total</th>${ks.map(k=>`<th>${ml(k)}</th>`).join("")}<th>${ml(ks[0])} → ${ml(ks[ks.length-1])}</th>`
    :`<th>Atendente</th><th>Total</th>${A?`<th>Atendimentos vs ${ml(kA)}</th>`:""}<th data-tip="Com motivo de conclusão">Concluídos</th><th data-tip="Sem motivo e mais de ${HL}: o cliente sumiu e o sistema encerrou">Parou de responder</th><th data-tip="Sem motivo e até ${HL}">Encerrado pelo cliente</th><th>Avaliação</th><th>Pesquisas respondidas</th><th>Tempo mediano</th>`;
  document.getElementById("tAt").innerHTML=`<table><thead><tr>${cab}</tr></thead><tbody>`+atsV.map(u=>{const o=M.porAt[u];
    const ini=`<td><span class="dot" style="background:var(${corAt[u]})"></span>${nm(u)}</td><td>${qr(nf(o.vol),nf(o.vol/totV*100,1)+"%",o.vol/totV,`var(${corAt[u]})`,`${nm(u)}: ${nf(o.vol)} de ${nf(totV)} atendimentos da equipe (${nf(o.vol/totV*100,1)}%) · ${nomeSel}`)}</td>`;
    if(multi){const vs=ks.map(k=>MM.get(k).porAt[u]?.vol??null);return `<tr>${ini}${vs.map(v=>`<td>${nf(v)}</td>`).join("")}<td>${veredito(vs[0],vs[vs.length-1],null)}</td></tr>`;}
    return `<tr>${ini}${A?`<td>${A.porAt[u]?varRing(o.vol,A.porAt[u].vol,null,{tip:`${nm(u)}: ${nf(o.vol)} atendimentos contra ${nf(A.porAt[u].vol)} em ${mL(kA)}`}):"novo"}</td>`:""}`+
      [["g1","var(--good)","concluídos"],["g2","var(--s6)","em que o cliente parou de responder"],["g3","var(--neutral)","encerrados pelo cliente"]].map(([g,cor,t])=>`<td>${qr(nf(o[g]),nf(o.vol?o[g]/o.vol*100:0,0)+"%",o.vol?o[g]/o.vol:0,cor,`${nm(u)}: ${nf(o[g])} de ${nf(o.vol)} atendimentos ${t}`)}</td>`).join("")+
      `<td>${nf(o.nota,2)}</td><td>${o.taxa==null?"—":qr(nf(o.resp),nf(o.taxa,1)+"%",o.taxa/100,o.taxa>=st.metaPesq?"var(--good)":"var(--bad)",`${nm(u)}: ${nf(o.resp)} de ${nf(o.env)} pesquisas enviadas foram respondidas (${nf(o.taxa,1)}%) · meta ${nf(st.metaPesq)}%`)}</td><td>${nf(o.tma)} min</td></tr>`;}).join("")+"</tbody></table>";
  const top=atsV[0];
  document.getElementById("rAt").innerHTML=top==null?"Sem atendimentos com atendente.":`<b>${nm(top)}</b> foi quem mais atendeu em ${nomeSel}, com ${nf(M.porAt[top].vol)} atendimentos (${nf(M.porAt[top].vol/totV*100,1)}% da equipe).`+
    (atsV[1]!=null?` Em 2º lugar, ${nm(atsV[1])} (${nf(M.porAt[atsV[1]].vol)})`:"")+(atsV[2]!=null?`; em 3º, ${nm(atsV[2])} (${nf(M.porAt[atsV[2]].vol)}).`:".");

  // satisfação
  // % individual: metas individuais, atendentes + geral · % em relação ao geral: metas do geral, só o geral
  const atsP=atsV.filter(u=>M.porAt[u].vol>=10), ger=st.pesq==="ger", meta=st.metaPesq, metaG=st.metaPesqG, mNota=st.metaNota;
  document.querySelectorAll("#pesqModo button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===st.pesq));
  const mgI=document.getElementById("metaPesqG"); if(document.activeElement!==mgI) mgI.value=String(metaG);
  const mpI=document.getElementById("metaPesq"); if(document.activeElement!==mpI) mpI.value=String(meta);
  const mnI=document.getElementById("metaNota"); if(document.activeElement!==mnI) mnI.value=String(mNota);
  const mtI=document.getElementById("metaTma"); if(document.activeElement!==mtI) mtI.value=String(st.metaTma);
  document.getElementById("kpiPesq").innerHTML=[
    ["Pesquisas enviadas (geral)",nf(M.enviadas),`<span class="d flat">status "Avaliação Pendente" + "Avaliação Respondida"</span>`],
    ["Pesquisas respondidas (geral)",nf(M.respondidas),'<span class="d flat">status "Avaliação Respondida"</span>'],
    ["% respondidas no geral",nf(M.taxa,1)+"<small>%</small>",metaPill("taxa",M.taxa,metaG)],
  ].map(([k,v,d])=>`<div class="kpi"><span class="k">${k}</span>${INF(k,"info-abs")}<span class="v num">${v}</span>${d}</div>`).join("");
  const fmtP=v=>nf(v,1)+"%", corM=ok=>ok?"var(--good)":"var(--bad)";
  const tabMes=(id,rowsU,cell,vr,rotTot="Geral")=>{const cab=`<th>${rowsU.length?"Atendente":""}</th>${ks.map(k=>`<th>${ml(k)}</th>`).join("")}${multi?`<th>${ml(ks[0])} → ${ml(ks[ks.length-1])}</th>`:""}`;
    const linha=(u,rot)=>`<tr${u==null&&rowsU.length?' class="tot"':""}><td>${rot}</td>${ks.map(k=>`<td>${cell(MM.get(k),u,k)}</td>`).join("")}${multi?`<td>${vr(MM.get(ks[0]),MM.get(ks[ks.length-1]),u)}</td>`:""}</tr>`;
    document.getElementById(id).innerHTML=`<table><thead><tr>${cab}</tr></thead><tbody>`+rowsU.map(u=>linha(u,`<span class="dot" style="background:var(${corAt[u]})"></span>${nm(u)}`)).join("")+linha(null,rotTot)+"</tbody></table>";};
  if(ger){
    // só o geral: um ponto por mês escolhido
    const L1=ks.map(ml);
    document.getElementById("hPesq").textContent="Pesquisas respondidas no geral (%)";
    document.getElementById("sPesq").textContent=`${nomeSel} · colunas = geral de cada mês · pontilhada vermelha = meta individual de ${nf(meta,1)}%`;
    const tx=ks.map(k=>MM.get(k).taxa!=null?+MM.get(k).taxa.toFixed(1):null);
    mk("cPesq",{data:{labels:L1,datasets:[barDs("Geral",tx,css("--geral"),{hideLegend:true,maxBarThickness:70,sub:ks.map(k=>`${nf(MM.get(k).respondidas)} de ${nf(MM.get(k).enviadas)}`)}),
      ...metaUserDs(ks.length,meta).map(d=>Object.assign(d,{label:`Meta (${nf(meta,1)}%)`}))]},
      options:{scales:xy({max:Math.ceil(Math.max(30,meta+5,...tx.map(v=>(v||0)+9))/5)*5,ticks:{callback:v=>nf(v)+"%"}})},labels:{on:true,fmt:fmtP}});
    document.getElementById("hNota").textContent="Avaliação média no geral";
    document.getElementById("sNota").textContent=`${nomeSel} · colunas = geral de cada mês · escala de 4 a 5 · pontilhada vermelha = meta de nota ${nf(mNota,2)}`;
    const nt=ks.map(k=>MM.get(k).nota!=null?+MM.get(k).nota.toFixed(2):null);
    mk("cNota",{data:{labels:L1,datasets:[barDs("Geral",nt,css("--geral"),{hideLegend:true,maxBarThickness:70,sub:ks.map(k=>nf(MM.get(k).nNotas)+" aval.")}),
      ...metaUserDs(ks.length,mNota).map(d=>Object.assign(d,{label:`Meta (${nf(mNota,2)})`}))]},
      options:{scales:xy({beginAtZero:false,min:4,max:5,ticks:{callback:v=>nf(v,1)}})},labels:{on:true,fmt:v=>nf(v,2)}});
  } else if(!multi){
    const vals=atsP.map(u=>{const o=M.porAt[u];return o.taxa==null?null:+o.taxa.toFixed(1);});
    const labels=["Geral",...atsP.map(nm)], geral=M.taxa!=null?+M.taxa.toFixed(1):null; // período sem pesquisa enviada: sem taxa geral
    document.getElementById("hPesq").textContent="Pesquisas respondidas: geral e por atendente (%)";
    document.getElementById("sPesq").textContent=mL(ks[0])+` · pontilhada vermelha = meta individual de ${nf(meta,1)}%`;
    const top=Math.max(30,meta+5,geral+9,...vals.map(v=>(v||0)+9));
    mk("cPesq",{data:{labels,datasets:[barDs(mL(ks[0]),[geral,...vals],[css("--geral"),...atsP.map(u=>css(corAt[u]))],{hideLegend:true,maxBarThickness:36,sub:[`${nf(M.respondidas)} de ${nf(M.enviadas)}`,...atsP.map(u=>`${nf(M.porAt[u].resp)} de ${nf(M.porAt[u].env)}`)]}),
      ...metaUserDs(labels.length,meta).map(d=>Object.assign(d,{label:`Meta (${nf(meta,1)}%)`,hideLegend:true}))]},
      options:{plugins:{legend:{display:false}},scales:xy({max:Math.ceil(top/5)*5,ticks:{callback:v=>nf(v)+"%"}})},labels:{on:true,fmt:fmtP}});
    document.getElementById("hNota").textContent="Avaliação média por atendente";
    document.getElementById("sNota").textContent=mL(ks[0])+` · pontilhada vermelha = meta de nota ${nf(mNota,2)}`;
    mk("cNota",{data:{labels:atsP.map(nm),datasets:[{type:"line",label:"Avaliação",data:atsP.map(u=>M.porAt[u].nota&&+M.porAt[u].nota.toFixed(2)),showLine:false,pointRadius:12,pointHoverRadius:14,
      pointBackgroundColor:atsP.map(u=>css(corAt[u])),pointBorderColor:"#fff",pointBorderWidth:3,hideLegend:true,order:1},...metaUserDs(atsP.length,mNota).map(d=>Object.assign(d,{label:`Meta (${nf(mNota,2)})`,hideLegend:true}))]},
      options:{plugins:{legend:{display:false}},scales:Object.assign(xy({beginAtZero:false,min:4,max:5,ticks:{callback:v=>nf(v,1)}}),{x:{grid:{display:false},offset:true}})},labels:{on:true,fmt:v=>nf(v,2)}});
  } else {
    document.getElementById("hPesq").textContent="Pesquisas respondidas (%)";
    document.getElementById("sPesq").textContent=`Cada célula = % de pesquisas respondidas no mês · meta individual de ${nf(meta,1)}% · passe o mouse para ver o detalhe`;
    matriz("cPesq",{geral:"Geral",val:(mm,u)=>u==null?mm.taxa:mm.porAt[u]?.taxa??null,n:(mm,u)=>u==null?mm.enviadas:mm.porAt[u]?.env||0,
      sub:(mm,u)=>u==null?`${nf(mm.respondidas)} de ${nf(mm.enviadas)}`:`${nf(mm.porAt[u]?.resp)} de ${nf(mm.porAt[u]?.env)}`,
      fmt:v=>nf(v,1)+"%",meta,metaTxt:nf(meta,1)+"%",maior:true,escala:15,minN:30,nTxt:"pesquisas enviadas",tol:.5,dec:1,un:" p.p."});
    document.getElementById("hNota").textContent="Avaliação média";
    document.getElementById("sNota").textContent=`Cada célula = nota média do mês (1 a 5) · meta de ${nf(mNota,2)} · passe o mouse para ver o detalhe`;
    matriz("cNota",{geral:"Geral",val:(mm,u)=>u==null?mm.nota:mm.porAt[u]?.nota??null,n:(mm,u)=>u==null?mm.nNotas:mm.porAt[u]?.nN||0,
      sub:(mm,u)=>`${nf(u==null?mm.nNotas:mm.porAt[u]?.nN)} aval.`,
      fmt:v=>nf(v,2),meta:mNota,metaTxt:nf(mNota,2),maior:true,escala:.3,minN:20,nTxt:"avaliações",tol:.01,dec:2,un:""});
    if(false){
    const pv=(mm,r)=>{if(r.u==null)return mm.taxa!=null?+mm.taxa.toFixed(1):null;const o=mm.porAt[r.u];return o&&o.taxa!=null?+o.taxa.toFixed(1):null;};
    const ps=(mm,r)=>{if(r.u==null)return `${nf(mm.respondidas)} de ${nf(mm.enviadas)}`;const o=mm.porAt[r.u];return o?`${nf(o.resp)} de ${nf(o.env)}`:null;};
    lineMes("cPesq",linhasAt,pv,{allLabels:true,col:mm=>mm.taxa!=null?+mm.taxa.toFixed(1):null,colLabel:"Geral",colSub:mm=>`${nf(mm.respondidas)} de ${nf(mm.enviadas)}`,sub:ps,fmt:v=>nf(v,1)+"%",tick:v=>nf(v)+"%",y:{max:Math.ceil(Math.min(100,Math.max(35,meta+5,...ks.flatMap(k=>{const mm=MM.get(k);return [mm.taxa,...linhasAt.map(r=>mm.porAt[r.u]?.taxa)].map(v=>(v||0)+8);})))/5)*5},padR:150,meta,metaTxt:`Meta (${nf(meta,1)}%)`});
    document.getElementById("hNota").textContent="Avaliação média";
    document.getElementById("sNota").textContent=`Colunas = geral · linhas = atendentes (uma cor cada) · escala de 4 a 5 · tracejada = tendência · pontilhada vermelha = meta de nota ${nf(mNota,2)}`;
    lineMes("cNota",linhasAt,(mm,r)=>{const n=r.u==null?mm.nota:mm.porAt[r.u]?.nota;return n!=null?+n.toFixed(2):null;},
      {allLabels:true,fmt:v=>nf(v,2),tick:v=>nf(v,1),y:{beginAtZero:false,min:4,max:5},sub:(mm,r)=>{const n=r.u==null?mm.nNotas:mm.porAt[r.u]?.nN;return n?nf(n)+" aval.":null;},padR:120,col:mm=>mm.nota!=null?+mm.nota.toFixed(2):null,colLabel:"Geral",colSub:mm=>nf(mm.nNotas)+" aval.",meta:mNota,metaTxt:`Meta (${nf(mNota,2)})`});
  }}
  // tabelas abaixo dos gráficos: quantidade / rodinha + situação da meta
  {const rowsU=ger?[]:(multi?PRINC.filter(u=>M.porAt[u]):atsP);
   const pc=(mm,u)=>{if(u==null)return mm.taxa==null?null:{q:mm.respondidas,d:mm.enviadas,v:mm.taxa};const o=mm.porAt[u];return o&&o.env?{q:o.resp,d:o.env,v:o.resp/o.env*100}:null;};
   tabMes("tPesqM",rowsU,(mm,u,k)=>{const x=pc(mm,u);if(!x)return "—";
       return qr(nf(x.q),nf(x.v,1)+"%",x.v/100,corM(x.v>=meta),`${u==null?"Geral":nm(u)} · ${nomeDe([k])}: ${nf(x.q)} de ${nf(x.d)} pesquisas enviadas foram respondidas (${nf(x.v,1)}%) · meta ${nf(meta,1)}%`)+stPesq(x.q,x.d,meta);},
     (a,b,u)=>{const x=pc(a,u),y=pc(b,u);return x&&y?varRing(y.v,x.v,true,{pp:true,tip:`${u==null?"Geral":nm(u)}: ${nf(y.v,1)}% em ${ml(ks[ks.length-1])} contra ${nf(x.v,1)}% em ${ml(ks[0])}`}):"—";});
   const nt=(mm,u)=>{if(u==null)return mm.nota==null?null:{n:mm.nNotas,v:mm.nota};const o=mm.porAt[u];return o&&o.nota!=null?{n:o.nN,v:o.nota}:null;};
   tabMes("tNotaM",rowsU,(mm,u,k)=>{const x=nt(mm,u);if(!x)return "—";
       return qr(nf(x.n)+" aval.",nf(x.v,2),x.v/5,corM(x.v>=mNota-1e-9),`${u==null?"Geral":nm(u)} · ${nomeDe([k])}: nota média ${nf(x.v,2)} em ${nf(x.n)} avaliações · meta ${nf(mNota,2)}`)+stNota(x.v,mNota);},
     (a,b,u)=>{const x=nt(a,u),y=nt(b,u);return x&&y?varRing(y.v,x.v,true,{qdec:2,tip:`${u==null?"Geral":nm(u)}: nota ${nf(y.v,2)} em ${ml(ks[ks.length-1])} contra ${nf(x.v,2)} em ${ml(ks[0])}`}):"—";});
  }
  const pcE=(a,e)=>e?nf(a/e*100,1)+"%":"";
  if(ger){
    document.getElementById("sPesqTbl").textContent=`${nomeSel} · só o geral · coluna inteira = enviadas · verde = respondidas · vermelho claro = não respondidas`;
    const lab=ks.map(k=>{const mm=MM.get(k);return [ml(k),`${nf(mm.enviadas)} enviadas`,`${nf(mm.respondidas)} resp. · ${nf(mm.taxa,1)}%`];});
    const env=ks.map(k=>MM.get(k).enviadas), resp=ks.map(k=>MM.get(k).respondidas), nao=env.map((e,i)=>e-resp[i]);
    mk("cEnv",{data:{labels:lab,datasets:[
        barDs("Respondidas",resp,css("--good"),{stack:"p",lblIn:true,sub:resp.map((r,i)=>pcE(r,env[i])),maxBarThickness:90,borderRadius:0}),
        barDs("Não respondidas",nao,"#e8a0a0",{stack:"p",lblIn:true,sub:nao.map((r,i)=>pcE(r,env[i])),maxBarThickness:90,borderRadius:{topLeft:8,topRight:8}})]},
      options:{scales:Object.assign(xy(),{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:{callback:v=>nf(v)}}})},labels:{on:true},
      tip:{footer:it=>{const i=it[0].dataIndex;return `Enviadas: ${nf(env[i])} · respondidas ${pcE(resp[i],env[i])}`;}}});
    const lin=(rot,mm,tot,kAnt)=>`<tr${tot?' class="tot"':""}><td>${rot}</td><td>${nf(mm.enviadas)}</td><td>${nf(mm.respondidas)}</td><td>${nf(mm.enviadas-mm.respondidas)}</td>`+
      `<td>${mm.taxa==null?"—":qr(null,nf(mm.taxa,1)+"%",mm.taxa/100,corM(mm.taxa>=metaG),`${rot}: ${nf(mm.respondidas)} de ${nf(mm.enviadas)} pesquisas enviadas foram respondidas (${nf(mm.taxa,1)}%) · meta do geral ${nf(metaG,1)}%`)+stPesq(mm.respondidas,mm.enviadas,metaG)}</td>`+
      `<td>${kAnt&&MM.get(kAnt)&&mm.taxa!=null&&MM.get(kAnt).taxa!=null?varRing(mm.taxa,MM.get(kAnt).taxa,true,{pp:true,tip:`${rot}: ${nf(mm.taxa,1)}% contra ${nf(MM.get(kAnt).taxa,1)}% em ${mL(kAnt)}`}):"—"}</td></tr>`;
    document.getElementById("tPesq").innerHTML=`<table><thead><tr><th>Mês</th><th>Enviadas</th><th>Respondidas</th><th>Não respondidas</th><th>% do geral</th><th>vs mês anterior</th></tr></thead><tbody>`+
      ks.map((k,i)=>lin(nomeDe([k]),MM.get(k),false,i?ks[i-1]:kA)).join("")+(multi?lin("Total",M,true,null):"")+"</tbody></table>";
  } else {
    document.getElementById("sPesqTbl").textContent=`${nomeSel} · coluna inteira = enviadas · verde = respondidas · vermelho claro = não respondidas`;
    const us=atsV.filter(u=>M.porAt[u].env>0), lab=[["Geral",`${nf(M.enviadas)} enviadas`,`${nf(M.respondidas)} resp. · ${nf(M.taxa,1)}%`],...us.map(u=>{const o=M.porAt[u];return [nm(u),`${nf(o.env)} enviadas`,`${nf(o.resp)} resp. · ${nf(o.taxa,1)}%`];})];
    const env=[M.enviadas,...us.map(u=>M.porAt[u].env)], resp=[M.respondidas,...us.map(u=>M.porAt[u].resp)], nao=env.map((e,i)=>e-resp[i]);
    mk("cEnv",{data:{labels:lab,datasets:[
        barDs("Respondidas",resp,css("--good"),{stack:"p",lblIn:true,sub:resp.map((r,i)=>pcE(r,env[i])),maxBarThickness:70,borderRadius:0}),
        barDs("Não respondidas",nao,"#e8a0a0",{stack:"p",lblIn:true,sub:nao.map((r,i)=>pcE(r,env[i])),maxBarThickness:70,borderRadius:{topLeft:8,topRight:8}})]},
      options:{scales:Object.assign(xy(),{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:{callback:v=>nf(v)}}})},labels:{on:true},
      tip:{footer:it=>{const i=it[0].dataIndex;return `Enviadas: ${nf(env[i])} · respondidas ${pcE(resp[i],env[i])}`;}}});
    const colExtra=multi?`<th>${ml(ks[0])} → ${ml(ks[ks.length-1])}</th>`:(A?"<th>vs mês anterior</th>":"");
    document.getElementById("tPesq").innerHTML=`<table><thead><tr><th>Atendente</th><th>Enviadas</th><th>Respondidas</th><th>Não respondidas</th><th>% do geral</th>${colExtra}</tr></thead><tbody>`+
      atsV.map(u=>{const o=M.porAt[u];const ext=multi?`<td>${veredito(MM.get(ks[0]).porAt[u]?.taxa,MM.get(ks[ks.length-1]).porAt[u]?.taxa,true,0.1)}</td>`:(A?`<td>${A.porAt[u]?varRing(o.taxa,A.porAt[u].taxa,true,{pp:true,tip:`${nm(u)}: ${nf(o.taxa,1)}% contra ${nf(A.porAt[u].taxa,1)}% em ${mL(kA)}`}):"—"}</td>`:"");
        const pe=M.enviadas?o.env/M.enviadas*100:0, pg=M.enviadas?o.resp/M.enviadas*100:0;
        return `<tr><td><span class="dot" style="background:var(${corAt[u]})"></span>${nm(u)}</td><td>${qr(nf(o.env),nf(pe,1)+"%",pe/100,`var(${corAt[u]})`,`${nm(u)}: ${nf(o.env)} de ${nf(M.enviadas)} pesquisas enviadas no geral (${nf(pe,1)}%)`)}</td><td>${nf(o.resp)}</td><td>${nf(o.env-o.resp)}</td>`+
          `<td>${qr(null,nf(pg,1)+"%",pg/100,`var(${corAt[u]})`,`${nm(u)}: ${nf(o.resp)} respondidas de ${nf(M.enviadas)} pesquisas enviadas no geral (${nf(pg,1)}%)`)}</td>${ext}</tr>`;}).join("")+
      `<tr class="tot"><td>Geral</td><td>${qr(nf(M.enviadas),"100%",1,"var(--brand)","Todas as pesquisas enviadas no período")}</td><td>${nf(M.respondidas)}</td><td>${nf(M.enviadas-M.respondidas)}</td>`+
      `<td>${M.taxa==null?"—":qr(null,nf(M.taxa,1)+"%",M.taxa/100,corM(M.taxa>=metaG),`No geral, ${nf(M.respondidas)} de ${nf(M.enviadas)} pesquisas enviadas foram respondidas (${nf(M.taxa,1)}%) · meta do geral ${nf(metaG,1)}%`)+stPesq(M.respondidas,M.enviadas,metaG)}</td>${multi?`<td>${veredito(MM.get(ks[0]).taxa,MM.get(ks[ks.length-1]).taxa,true,0.1)}</td>`:(A?`<td>${varRing(M.taxa,A.taxa,true,{pp:true,tip:`Geral: ${nf(M.taxa,1)}% contra ${nf(A.taxa,1)}% em ${mL(kA)}`})}</td>`:"")}</tr></tbody></table>`;
  }

  // agilidade
  const mT=st.metaTma, atsT=atsV.filter(u=>M.porAt[u].tma!=null&&M.porAt[u].vol>=10);
  if(!multi){
    document.getElementById("hTma").textContent="Tempo mediano por atendente (min)";
    document.getElementById("sTma").textContent=cmpTxt+` · coluna cinza = equipe · pontilhada vermelha = meta de ${nf(mT)} min`;
    const lbT=["Equipe",...atsT.map(nm)];
    mk("cTma",{data:{labels:lbT,datasets:[barDs(mL(ks[0]),[M.tma!=null?Math.round(M.tma):null,...atsT.map(u=>Math.round(M.porAt[u].tma))],[css("--geral"),...atsT.map(u=>css(corAt[u]))],{hideLegend:true,maxBarThickness:40,sub:[nf(M.tN)+" atend.",...atsT.map(u=>nf(M.porAt[u].tN)+" atend.")]}),
      ...metaUserDs(lbT.length,mT).map(d=>Object.assign(d,{label:`Meta (${nf(mT)} min)`,hideLegend:true}))]},
      options:{plugins:{legend:{display:false}},scales:xy({max:Math.ceil(Math.max(mT+15,...atsT.map(u=>M.porAt[u].tma+15))/10)*10,ticks:{callback:v=>nf(v)+" min"}})},labels:{on:true,fmt:v=>nf(v)+" min"}});
  } else {
    document.getElementById("hTma").textContent="Tempo mediano por atendente (min)";
    document.getElementById("sTma").textContent=`Cada célula = tempo mediano do mês · meta de ${nf(mT)} min (menos é melhor) · passe o mouse para ver o detalhe`;
    matriz("cTma",{geral:"Equipe",val:(mm,u)=>{const t=u==null?mm.tma:mm.porAt[u]?.tma;return t!=null?Math.round(t):null;},n:(mm,u)=>u==null?mm.tN:mm.porAt[u]?.tN||0,
      sub:(mm,u)=>`${nf(u==null?mm.tN:mm.porAt[u]?.tN)} atend.`,
      fmt:v=>nf(v)+" min",metaTxt:nf(mT)+" min",meta:mT,maior:false,escala:45,minN:30,nTxt:"atendimentos",tol:1,dec:0,un:" min"});
    if(false)lineMes("cTma",linhasAt,(mm,r)=>{const t=mm.porAt[r.u]?.tma;return t!=null?Math.round(t):null;},{allLabels:true,col:mm=>mm.tma!=null?Math.round(mm.tma):null,colLabel:"Equipe",colSub:mm=>nf(mm.tN)+" atend.",
      sub:(mm,r)=>{const o=mm.porAt[r.u];return o&&o.tN?nf(o.tN)+" atend.":null;},fmt:v=>nf(v)+" min",tick:v=>nf(v),padR:120,meta:mT,metaTxt:`Meta (${nf(mT)} min)`});
  }
  const eq=ks.map(k=>MM.get(k).tma&&Math.round(MM.get(k).tma));
  mk("cTmaEq",{data:{labels:ks.map(ml),datasets:[barDs("Tempo mediano",eq,css("--single"),{sub:ks.map(k=>nf(MM.get(k).tN)+" atend.")}),...perfDs(eq,{inv:true,label:"Desempenho (queda de tempo = verde)"}).map(d=>Object.assign(d,{difFmt:x=>sinal(x)+" min"})),...metaUserDs(eq.length,mT).map(d=>Object.assign(d,{label:`Meta (${nf(mT)} min)`}))]},
    options:{scales:xy()},labels:{on:true,fmt:v=>nf(v)+" min"}});
  // tabelas do tempo mediano: minutos / rodinha (% da meta usada) + situação da meta
  const tm=(mm,u)=>{if(u==null)return mm.tma==null?null:{v:mm.tma,n:mm.tN};const o=mm.porAt[u];return o&&o.tma!=null?{v:o.tma,n:o.tN}:null;};
  const celT=(x,quem,per)=>{const p=x.v/mT*100;return qr(nf(x.v)+" min",nf(p,0)+"%",p/100,corM(Math.round(x.v)<=mT),`${quem} · ${per}: tempo mediano de ${nf(x.v)} min em ${nf(x.n)} atendimentos (metade durou menos, metade durou mais) · é ${nf(p,0)}% da meta de ${nf(mT)} min`)+stTma(x.v,mT);};
  tabMes("tTma",multi?PRINC.filter(u=>M.porAt[u]):atsT,(mm,u,k)=>{const x=tm(mm,u);return x?celT(x,u==null?"Equipe":nm(u),nomeDe([k])):"—";},
    (a,b,u)=>{const x=tm(a,u),y=tm(b,u);return x&&y?varRing(Math.round(y.v),Math.round(x.v),false,{qfmt:v=>sinal(v)+" min",tip:`${u==null?"Equipe":nm(u)}: ${nf(y.v)} min em ${ml(ks[ks.length-1])} contra ${nf(x.v)} min em ${ml(ks[0])}`}):"—";},"Equipe");
  {const lin=(rot,mm,tot,kAnt)=>{const longos=mm.acimaLim, base=mm.tN, pf=base?longos/base*100:0, an=kAnt&&MM.get(kAnt);
      return `<tr${tot?' class="tot"':""}><td>${rot}</td><td>${mm.tma==null?"—":celT({v:mm.tma,n:mm.tN},"Equipe",rot)}</td><td>${nf(base)}</td>`+
        `<td>${qr(nf(longos),nf(pf,1)+"%",pf/100,"var(--axis)",`${rot}: ${nf(longos)} de ${nf(base)} atendimentos passaram de ${HL}. Eles entram na conta, mas quase não mexem na mediana`)}</td>`+
        `<td>${an&&an.tma!=null&&mm.tma!=null?varRing(Math.round(mm.tma),Math.round(an.tma),false,{qfmt:v=>sinal(v)+" min",tip:`${rot}: ${nf(mm.tma)} min contra ${nf(an.tma)} min em ${mL(kAnt)}`}):"—"}</td></tr>`;};
   document.getElementById("tTmaEq").innerHTML=`<table><thead><tr><th>Mês</th><th>Tempo mediano</th><th>Atendimentos na conta</th><th>Longos (+${HL})</th><th>vs mês anterior</th></tr></thead><tbody>`+
     ks.map((k,i)=>lin(nomeDe([k]),MM.get(k),false,i?ks[i-1]:kA)).join("")+(multi?lin("Período todo",M,true,null):"")+"</tbody></table>";}
  const rap=atsT.slice().sort((a,b)=>M.porAt[a].tma-M.porAt[b].tma);
  document.getElementById("rTma").innerHTML=`Tempo mediano da equipe em ${nomeSel}: <b>${nf(M.tma)} min</b> (meta: ≤ ${nf(mT)} min). `+
    (rap.length?`Mais ágil: <b>${nm(rap[0])}</b> (${nf(M.porAt[rap[0]].tma)} min). `:"")+`É a mediana de todos os ${nf(M.tN)} atendimentos com atendente: metade durou menos que isso, metade durou mais. ${nf(M.acimaLim)} passaram de ${HLL} (cliente que demora a responder, conversa aberta à noite e fechada no dia seguinte); eles entram na conta, mas quase não mexem na mediana.`;
}

// ---------- SLIDE 3 ----------
const din=usd=>usd==null?"—":st.moeda==="USD"?"US$ "+nf(usd,2):"R$ "+nf(usd*st.cot,2);
function renderS3(){comFaixa(3,"s3",renderS3_);}
function renderS3_(){
  const ks=sel.s3, multi=ks.length>1, M=metSel(ks), kA=!multi?anterior(ks[0]):null, A=kA?MM.get(kA):null, nomeSel=nomeDe(ks);
  modoTxt("modo3",ks);
  const single=css("--single"),hl=css("--hl");
  const destaque=(cor)=>MESES.map(k=>ks.includes(k)?cor:cor+"55");

  const fl=Object.entries(M.fila).map(([f,n])=>[+f,n]).sort((a,b)=>b[1]-a[1]);
  const pRes=M.total?M.res/M.total*100:0, pResA=A&&A.total?A.res/A.total*100:null, posRes=fl.findIndex(([f])=>f===FBOTR)+1;
  const r0=MM.get(ks[0]).res, r1=MM.get(ks[ks.length-1]).res;
  document.getElementById("spot").innerHTML=
    `<div class="spot-card">${INF("BOT (Resultados)","info-abs")}<span class="tag">Sistema novo</span><span class="k">BOT (Resultados) · ${nomeSel}</span><span class="v num">${nf(M.res)}</span><span class="k">conversas resolvidas pelo BOT, ${nf(pRes,1)}% do total (${nf(M.res)} de ${nf(M.total)}) · ${posRes?posRes+"ª opção mais escolhida":"não apareceu"}</span>`+
      (multi?`<span class="k">${ml(ks[0])} → ${ml(ks[ks.length-1])}: ${nf(r0)} → ${nf(r1)}</span>`:(A?chip(variacao(M.res,A.res),true):""))+`</div>`+
    `<div class="spot-card">${INF("Opção mais escolhida","info-abs")}<span class="k">Opção mais escolhida</span><span class="v" style="font-size:1.6rem">${dic.fila[fl[0][0]]}</span><span class="k">${nf(fl[0][1])} atendimentos, ${nf(fl[0][1]/M.total*100,1)}% do total (${nf(fl[0][1])} de ${nf(M.total)})</span></div>`;
  document.getElementById("sFila").textContent=nomeSel;
  mk("cFila",{data:{labels:fl.map(([f])=>dic.fila[f]),datasets:[barDs("Atendimentos",fl.map(([,n])=>n),fl.map(([f])=>f===FBOTR?hl:single),{maxBarThickness:24})]},
    options:{indexAxis:"y",plugins:{legend:{display:false}},scales:hz()},labels:{on:true},tip:{footer:it=>`${nf(it[0].raw/M.total*100,1)}% do total`}});
  const totC=Object.values(M.canal).reduce((a,b)=>a+b,0);
  // cascata genérica: getV(mês) = valor; subTxt = subtítulo; extra(mês) = texto a mais no balão do mouse
  const cascata=(id,getV,subTxt,extra)=>{const ms=!multi&&kA?[kA,ks[0]]:ks, v=ms.map(getV), n=v.length; extra=extra||(()=>"");
    const lb=[],data=[],cores=[],tip=[],difs=[];
    lb.push([ml(ms[0]),nf(v[0])]);data.push([0,v[0]]);cores.push(css("--neutral"));difs.push(null);tip.push(`${cap(mL(ms[0]))}: ${nf(v[0])} atendimentos (início)${extra(ms[0])}`);
    for(let i=1;i<n;i++){const d=v[i]-v[i-1];lb.push([ml(ms[i]),nf(v[i])]);data.push([v[i-1],v[i]]);cores.push(css(d>=0?"--good":"--bad"));difs.push(d);
      tip.push(`${cap(mL(ms[i]))}: ${nf(v[i])} atendimentos · ${sinal(d)} (${d>=0?"▲":"▼"} ${nf(v[i-1]?Math.abs(d/v[i-1]*100):null,1)}%) em relação a ${ml(ms[i-1])}${extra(ms[i])}`);}
    // saldo do período: cartão no cabeçalho do quadro (não é barra, para não parecer mais um degrau)
    const cv=document.getElementById(id),pn=cv.closest(".panel"),sub=pn.querySelector(".sub");
    let sd=pn.querySelector(".cas-saldo");if(!sd){sd=document.createElement("div");sd.className="cas-saldo";const ln=pn.querySelector(".cas-linha");if(ln)ln.prepend(sd);else sub.after(sd);}
    {const d=v[n-1]-v[0],pc=v[0]?d/v[0]*100:null,cl=d>0?"up":d<0?"down":"flat";
      sd.hidden=n<2;
      sd.innerHTML=`<span class="cs-ic ${cl}"><i class="fa-solid ${d>0?"fa-arrow-trend-up":d<0?"fa-arrow-trend-down":"fa-equals"}" aria-hidden="true"></i></span>`+
        `<div><small>Saldo do período</small><b class="${cl}">${sinal(d)} <em>${pc==null?"":"("+(pc>0?"+":pc<0?"−":"")+nf(Math.abs(pc),1)+"%)"}</em></b></div>`+
        `<div class="cs-de"><small>${ml(ms[0])}</small><b>${nf(v[0])}</b></div><i class="fa-solid fa-arrow-right cs-seta" aria-hidden="true"></i><div class="cs-de"><small>${ml(ms[n-1])}</small><b>${nf(v[n-1])}</b></div>`;}
    if(sub)sub.textContent=subTxt+" · degrau verde = subiu, vermelho = caiu · passe o mouse para ver a %";
    mk(id,{data:{labels:lb,datasets:[{type:"bar",label:"",data,backgroundColor:cores,hoverBackgroundColor:cores,borderRadius:6,borderSkipped:false,maxBarThickness:56,difs}]},
      options:{layout:{padding:{top:24}},plugins:{legend:{display:false},cascata:{on:true}},scales:xy({ticks:{callback:v=>nf(v)}})},
      tip:{title:it=>lb[it[0].dataIndex][0],label:c=>tip[c.dataIndex]}});};
  const todasF=Object.keys(MM.get(MESES[0]).fila).length?[...new Set(MESES.flatMap(k=>Object.keys(MM.get(k).fila).map(Number)))]:[];
  const totF=f=>MESES.reduce((a,k)=>a+(MM.get(k).fila[f]||0),0); todasF.sort((a,b)=>totF(b)-totF(a));
  if(st.opt==null||!todasF.includes(st.opt)) st.opt=todasF.includes(FBOTR)?FBOTR:todasF[0];
  pintaOpt(todasF,f=>ks.reduce((a,k)=>a+(MM.get(k).fila[f]||0),0));
  const resV=ks.map(k=>MM.get(k).fila[st.opt]||0);
  const pcF=k=>{const m=MM.get(k);return m.total?(m.fila[st.opt]||0)/m.total*100:0;};
  cascata("cRes",k=>MM.get(k).fila[st.opt]||0,`${dic.fila[st.opt]} · ${nf(M.total?(M.fila[st.opt]||0)/M.total*100:null,1)}% dos atendimentos do período`,k=>` · ${nf(pcF(k),1)}% do mês`);
  document.getElementById("rFila").innerHTML=`O <b>BOT (Resultados)</b>, sistema novo, resolveu sozinho ${nf(M.res)} conversas em ${nomeSel}, <b>${nf(pRes,1)}%</b> de toda a procura`+
    (pResA!=null?` (era ${nf(pResA,1)}% em ${mL(kA)})`:"")+`. A opção mais escolhida foi <b>${dic.fila[fl[0][0]]}</b>.`+
    (M.fila[FNE]?` ${nf(M.fila[FNE])} conversas não chegaram a escolher uma opção do menu.`:"");

  if(!multi){
    const mx=Math.max(...M.dia);
    mk("cDia",{data:{labels:DIAS,datasets:[barDs("Atendimentos",M.dia,M.dia.map(n=>n===mx?single:single+"77"),{maxBarThickness:72}),...perfDs(M.dia,{label:"Desempenho (de um dia para o outro)"})]},options:{scales:xy()},labels:{on:true},
      tip:{footer:it=>`${nf(it[0].raw/M.total*100,1)}% do período`}});
  } else {
    const ramp=["--r1","--r2","--r3","--r4","--r5","--r6"];
    mk("cDia",{data:{labels:DIAS,datasets:[...ks.map((k,i)=>barDs(mL(k),MM.get(k).dia,css(ramp[Math.round(i*(ramp.length-1)/Math.max(1,ks.length-1))]),{maxBarThickness:26,borderRadius:4})),
]},options:{scales:xy(),plugins:{diaCmp:{on:true}}},
      tip:{footer:it=>{const i=it[0].datasetIndex,j=it[0].dataIndex;if(i<1)return "";const a=MM.get(ks[i-1]).dia[j],b=MM.get(ks[i]).dia[j];return `vs ${DIAS[j].toLowerCase()} de ${ml(ks[i-1])}: ${a?(b>=a?"▲ ":"▼ ")+nf(Math.abs((b-a)/a*100),1)+"%":"—"} (${sinal(b-a)})`;}}});
  }
  const ordD=M.dia.map((n,j)=>[j,n]).sort((a,b)=>b[1]-a[1]);
  document.getElementById("rDia").innerHTML=`${multi?"Somando "+nomeSel:"Em "+nomeSel}, o dia de maior fluxo foi <b>${DIAS[ordD[0][0]].toLowerCase()}</b>, com ${nf(ordD[0][1])} atendimentos (${nf(ordD[0][1]/M.total*100,1)}%). O de menor fluxo foi ${DIAS[ordD[6][0]].toLowerCase()}, com ${nf(ordD[6][1])}.`;

  // Mapa de calor: escala contínua de uma cor só (azul), proporcional ao maior valor do período.
  // Antes eram 5 faixas fixas (61 ou mais = vermelho) e 60 e 300 ficavam iguais. Agora cada valor tem o seu tom:
  // tom = (valor / maior)^0,7 (a raiz realça a diferença entre os valores baixos). Zero = célula vazia.
  // À direita, total de cada dia; embaixo, total de cada hora (barrinhas).
  let pico=[0,0,0];M.heat.forEach((row,d)=>row.forEach((n,x)=>{if(n>pico[2])pico=[d,x,n];}));
  const mxH=Math.max(1,pico[2]),tomH=n=>n?Math.pow(n/mxH,.7):0;
  // Escala verde > amarelo > laranja > vermelho > vermelho escuro
  const RAMPA=[[46,160,90],[242,201,76],[242,140,56],[220,53,45],[122,18,18]];
  const corH=t=>{const f=Math.min(.9999,t)*(RAMPA.length-1),i=Math.floor(f),k=f-i,a=RAMPA[i],b=RAMPA[i+1];return `rgb(${a.map((v,j)=>Math.round(v+(b[j]-v)*k)).join(",")})`;};
  const totDia=M.heat.map(r=>r.reduce((a,b)=>a+b,0)),totHora=Array.from({length:24},(_,x)=>M.heat.reduce((a,r)=>a+r[x],0));
  const mxD=Math.max(1,...totDia),mxHr=Math.max(1,...totHora);
  let h='<table><thead><tr><th></th>'+Array.from({length:24},(_,x)=>`<th>${pad(x)}h</th>`).join("")+'<th class="ht-t">Total</th></tr></thead><tbody>';
  M.heat.forEach((row,d)=>{h+=`<tr><td class="rowh">${DIAS[d]}</td>`+row.map((n,x)=>{const t=tomH(n);
      return `<td class="c${n?"":" zero"}${d===pico[0]&&x===pico[1]?" pico":""}" style="${n?`background:${corH(t)};color:${t>.62?"#fff":"var(--ink)"}`:""}" data-tip="${DIAS[d]}, ${pad(x)}h: ${nf(n)} atendimentos (${nf(n/mxH*100,0)}% do pico)">${n||""}</td>`;}).join("")+
    `<td class="ht-t"><b>${nf(totDia[d])}</b><i style="width:${(totDia[d]/mxD*100).toFixed(1)}%"></i></td></tr>`;});
  h+=`<tr class="ht-h"><td class="rowh">Total</td>${totHora.map(n=>`<td><i style="height:${Math.max(2,n/mxHr*28).toFixed(1)}px"></i><span>${n?nf(n):""}</span></td>`).join("")}<td></td></tr>`;
  document.getElementById("heat").innerHTML=h+"</tbody></table>";
  document.getElementById("heatLeg").innerHTML=`<span class="hl-esc"><em>0</em><i></i><em>${nf(Math.round(mxH/2))}</em><i></i><em>${nf(mxH)} (pico)</em></span><span class="hl-nota">verde = pouco · vermelho escuro = mais atendimentos · proporcional ao pico do período</span>`;
  const somaH=Array(24).fill(0);M.heat.forEach(r=>r.forEach((n,x)=>somaH[x]+=n));
  document.getElementById("rHeat").innerHTML=`O horário mais movimentado foi <b>${DIAS[pico[0]].toLowerCase()} às ${pad(pico[1])}h</b>, com ${nf(pico[2])} atendimentos${multi?" no total dos meses escolhidos":""}. Somando todos os dias, a hora de pico é <b>${pad(somaH.indexOf(Math.max(...somaH)))}h</b>.`;

  const w=ks.map(k=>MM.get(k).canal[WPP]||0), ig=ks.map(k=>MM.get(k).canal[IG]||0);
  // cascata por canal: 1ª coluna = volume do 1º mês; degraus = diferença de cada mês (verde subiu, vermelho caiu); "Saldo" = volume do último mês.
  // Com um mês só, parte do mês anterior (se houver).
    const fatiaC=c=>`${nf(totC?(M.canal[c]||0)/totC*100:null,1)}% dos atendimentos do período`;
  if(WPP>=0)cascata("cCanalW",k=>MM.get(k).canal[WPP]||0,fatiaC(WPP));
  if(IG>=0)cascata("cCanalI",k=>MM.get(k).canal[IG]||0,fatiaC(IG));
  const cs=[[WPP,"--s3"],[IG,"--s5"]].filter(([c])=>c>=0);
  const ext=multi?`<th>${ml(ks[0])} → ${ml(ks[ks.length-1])}</th>`:(A?"<th>vs mês anterior</th>":"");
  document.getElementById("tCanal").innerHTML=`<table><thead><tr><th>Canal</th><th>Atendimentos (${nomeSel})</th><th>% do total</th>${ext}</tr></thead><tbody>`+
    cs.map(([c,cor])=>{const n=M.canal[c]||0;return `<tr><td><span class="dot" style="background:var(${cor})"></span>${dic.canal[c]}</td><td>${nf(n)}</td><td>${nf(n/M.total*100,1)}%</td>${multi?`<td>${veredito(MM.get(ks[0]).canal[c]||0,MM.get(ks[ks.length-1]).canal[c]||0,null)}</td>`:(A?`<td>${varCell(n,A.canal[c]||0,true)}</td>`:"")}</tr>`;}).join("")+"</tbody></table>";
  document.getElementById("rCanal").innerHTML=`O WhatsApp concentra <b>${nf((M.canal[WPP]||0)/M.total*100,1)}%</b> das conversas em ${nomeSel}; o Instagram trouxe ${nf(M.canal[IG]||0)} atendimentos.`;
}

function renderCustos(){
  pintaFaixa(4);{const {de,ate}=FX[4];sel.s4=MESES.filter(k=>k+"-01"<=ate&&fimMes(k)>=de);}
  const ksSel=sel.s4;
  document.querySelectorAll("#custos .seg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===st.moeda));
  const ci=document.getElementById("cotacao"); if(document.activeElement!==ci) ci.value=st.cot.toFixed(2);
  const body=document.getElementById("custoBody");
  if(!MSG.length){body.hidden=true;document.getElementById("rMsg").textContent="Ainda não há dados de mensagens. Eles vêm do print do painel do WhatsApp (Meta).";return;}
  body.hidden=false;
  let ks=ksSel.filter(k=>MESES_MSG.includes(k)), aviso="";
  if(!ks.length){ks=[...MESES_MSG];aviso=`Não há print do WhatsApp para ${ksSel.map(mL).join(", ")}. Mostrando os meses que têm print: ${ks.map(mL).join(", ")}.`;}
  else if(ks.length<ksSel.length) aviso=`Sem print do WhatsApp para ${ksSel.filter(k=>!MESES_MSG.includes(k)).map(mL).join(", ")}; fica fora desta parte.`;
  const comAt=m=>{const at=R.filter(r=>r.ds>=m.inicio&&r.ds<=m.fim).length;return {...m,at,porAt:at?m.enviadas/at:null,parc:msgParcial(m),entrega:m.enviadas?m.entregues/m.enviadas*100:null};};
  const ALL=MSG.map(comAt), P=ALL.filter(m=>ks.includes(m.mes)), Lall=ALL.map(m=>ml(m.mes)+(m.parc?"*":""));
  const soma=f=>P.reduce((a,m)=>a+(m[f]||0),0);
  const S={enviadas:soma("enviadas"),recebidas:soma("recebidas"),entregues:soma("entregues"),pagas:soma("pagas"),gratuitas:soma("gratuitas"),usd:soma("usd"),at:soma("at"),pagMkt:soma("pagMkt"),pagSrv:soma("pagSrv"),usdMkt:soma("usdMkt"),usdSrv:soma("usdSrv")};
  S.porAt=S.at?S.enviadas/S.at:null; S.entrega=S.enviadas?S.entregues/S.enviadas*100:null;
  const u1=P.length===1, iA=u1?ALL.findIndex(m=>m.mes===P[0].mes)-1:-1, PA=iA>=0?ALL[iA]:null;
  const temParc=P.some(m=>m.parc)||(PA&&PA.parc);
  // setas vs mês anterior em todos os cards; com mês parcial compara a média por dia
  const dias=m=>Math.round((new Date(m.fim)-new Date(m.inicio))/864e5)+1, TX=["entrega","porAt"];
  const cmp=(f,maior,pp)=>{if(PA){const parc=!TX.includes(f)&&(P[0].parc||PA.parc);
      const a=parc?P[0][f]/dias(P[0]):P[0][f], b=parc?PA[f]/dias(PA):PA[f];
      return chip(pp?a-b:variacao(a,b),maior,pp,null).replace("vs anterior",`vs ${ml(PA.mes)}${parc?" (média por dia)":""}`);}
    if(P.length>1){const x=P[0],y=P[P.length-1],parc=!TX.includes(f)&&(x.parc||y.parc),a=parc?y[f]/dias(y):y[f],b=parc?x[f]/dias(x):x[f];
      return chip(pp?a-b:variacao(a,b),maior,pp,null).replace("vs anterior",`${ml(x.mes)} → ${ml(y.mes)}${parc?" (média por dia)":""}`);}
    return chip(null);};
  document.getElementById("kpiMsg").innerHTML=[
    ["Mensagens enviadas",nf(S.enviadas),cmp("enviadas",false)],
    ["Mensagens recebidas",nf(S.recebidas),cmp("recebidas",true)+'<span class="d flat">enviadas pelos clientes</span>'],
    ["Taxa de entrega",nf(S.entrega,1)+"<small>%</small>",cmp("entrega",true,true)+`<span class="d flat">${nf(S.entregues)} entregues</span>`],
    ["Enviadas por atendimento",nf(S.porAt,1),cmp("porAt",false)+metaPill("msgAt",S.porAt)],
    ["Gasto aproximado",din(S.usd),cmp("usd",false)+`<span class="d flat">${st.moeda==="USD"?"R$ "+nf(S.usd*st.cot,2):"US$ "+nf(S.usd,2)}</span>`],
    ["Mensagens pagas",nf(S.pagas),cmp("pagas",false)+`<span class="d flat">${nf(S.pagMkt)} marketing · ${nf(S.pagSrv)} serviço · ${nf(S.gratuitas)} gratuitas</span>`],
  ].map(([k,v,d])=>`<div class="kpi"><span class="k">${k}</span>${INF(k,"info-abs")}<span class="v num">${v}</span>${d}</div>`).join("");
  const CH=P, Lch=CH.map(m=>ml(m.mes)+(m.parc?"*":"")), on=()=>false, corD=(cor)=>CH.map(()=>cor);
  const env=CH.map(m=>m.enviadas);
  mk("cMsg",{data:{labels:Lch,datasets:[barDs("Enviadas",env,corD(css("--single")),{maxBarThickness:56,barPercentage:1,categoryPercentage:.55}),barDs("Recebidas",CH.map(m=>m.recebidas),corD(css("--s3")),{maxBarThickness:56,barPercentage:1,categoryPercentage:.55}),...perfDs(env,{inv:true,label:"Desempenho das enviadas"})]},options:{scales:xy()},labels:{on:true}});
  const moe=st.moeda==="USD"?"US$ ":"R$ ", gv=CH.map(m=>st.moeda==="USD"?m.usd:+(m.usd*st.cot).toFixed(2));
  document.getElementById("hGasto").textContent=`Gasto aproximado (${st.moeda==="USD"?"US$":"R$"})`;
  mk("cGasto",{data:{labels:Lch,datasets:[barDs("Gasto",gv,corD(css("--hl"))),...perfDs(gv,{inv:true,label:"Desempenho (queda de gasto = verde)"}).map(d=>Object.assign(d,{difFmt:x=>(x<0?"−":"+")+moe+nf(Math.abs(x),2)}))]},options:{scales:xy({ticks:{callback:v=>moe+nf(v,2)}})},labels:{on:true,fmt:v=>moe+nf(v,2)},
    tip:{label:c=>`${c.dataset.label}: ${moe}${nf(c.raw,2)}`}});
  const pa=CH.map(m=>m.porAt&&+m.porAt.toFixed(1));
  mk("cMsgAt",{data:{labels:Lch,datasets:[...perfDs(pa,{label:"Enviadas por atendimento",labels:true,inv:true})]},options:{scales:Object.assign(xy({ticks:{callback:v=>nf(v,1)}}),{x:{grid:{display:false},offset:true}})},labels:{on:true,fmt:v=>nf(v,1)}});
  const pg=CH.map(m=>m.pagas);
  mk("cTipo",{data:{labels:Lch,datasets:[barDs("Marketing",CH.map(m=>m.pagMkt),corD(css("--single")),{stack:"p",borderRadius:0}),barDs("Serviço",CH.map(m=>m.pagSrv),corD(css("--s2")),{stack:"p"}),...perfDs(pg,{inv:true,label:"Desempenho do total pago"})]},
    options:{scales:Object.assign(xy(),{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true}})},labels:{on:true},
    tip:{footer:it=>{const m=CH[it[0].dataIndex];return `Total pago: ${nf(m.pagas)} (${nf(m.pagas/(m.entregues||1)*100,1)}% das entregues) · marketing ${din(m.usdMkt)} · serviço ${din(m.usdSrv)}`;}}});
  const linhas=[["Mensagens enviadas","enviadas",0,false],["Mensagens entregues","entregues",0,null],["Taxa de entrega (%)","entrega",1,true],["Mensagens recebidas","recebidas",0,null],
    ["Entregues de serviço (atendimento)","servico",0,null],["Entregues de marketing","marketing",0,null],["Mensagens gratuitas","gratuitas",0,null],["Mensagens pagas","pagas",0,false],["Pagas de marketing","pagMkt",0,false],["Pagas de serviço","pagSrv",0,false],
    ["Atendimentos no mesmo período","at",0,null],["Enviadas por atendimento","porAt",1,false]];
  const mult=CH.length>1, Q=P, parcQ=Q.some(m=>m.parc), TAXAS=["entrega","porAt"];
  let t=`<table><thead><tr><th>Indicador</th>${Q.map(m=>`<th${on(m)?' style="color:var(--brand)"':''}>${ml(m.mes)}${m.parc?"*":""}</th>`).join("")}${mult?`<th>${ml(Q[0].mes)} → ${ml(Q[Q.length-1].mes)}</th>`:""}</tr></thead><tbody>`;
  linhas.forEach(([n,f,dec,maior])=>{t+=`<tr><td>${n}</td>${Q.map(m=>`<td>${nf(m[f],dec)}</td>`).join("")}${mult?`<td>${parcQ&&!TAXAS.includes(f)?'<span class="verdict flat">mês parcial</span>':veredito(Q[0][f],Q[Q.length-1][f],maior)}</td>`:""}</tr>`;});
  [["Custo de marketing","usdMkt"],["Custo de serviço","usdSrv"]].forEach(([n,f])=>{t+=`<tr><td>${n}</td>${Q.map(m=>`<td>${din(m[f])}</td>`).join("")}${mult?`<td>${parcQ?'<span class="verdict flat">mês parcial</span>':veredito(Q[0][f],Q[Q.length-1][f],false)}</td>`:""}</tr>`;});
  t+=`<tr class="tot"><td>Cobrança total aproximada</td>${Q.map(m=>`<td>${din(m.usd)}</td>`).join("")}${mult?`<td>${parcQ?'<span class="verdict flat">mês parcial</span>':veredito(Q[0].usd,Q[Q.length-1].usd,false)}</td>`:""}</tr>`;
  document.getElementById("tMsg").innerHTML=t+"</tbody></table>";
  let r=(aviso?aviso+"<br>":"")+`Em ${P.map(m=>mL(m.mes)).join(", ")} foram enviadas <b>${nf(S.enviadas)} mensagens</b>, cerca de <b>${nf(S.porAt,1)} por atendimento</b>, com gasto aproximado de <b>${din(S.usd)}</b>. `+
    (S.pagSrv?`Foram cobradas <b>${nf(S.pagas)} mensagens</b>: ${nf(S.pagMkt)} de marketing (${din(S.usdMkt)}) e <b>${nf(S.pagSrv)} de serviço</b> (${din(S.usdSrv)}), que é atendimento ao cliente fora da janela gratuita. `+
      P.filter(m=>m.pagSrv).map(m=>`Em ${mL(m.mes)}, ${nf(m.gratuitas)} das ${nf(m.entregues)} mensagens entregues foram gratuitas (${nf(m.gratuitas/m.entregues*100,1)}%)`).join("; ")+(P.some(m=>!m.pagSrv)?`; nos meses anteriores quase todo o atendimento era gratuito. `:". ")
     :`Quase todo o volume é atendimento ao cliente, que é gratuito; o gasto vem só das ${nf(S.pagas)} mensagens de marketing (cerca de ${din(S.pagas?S.usd/S.pagas:null)} cada). `);
  if(PA) r+=`Em ${mL(PA.mes)} eram ${nf(PA.porAt,1)} mensagens por atendimento. `;
  if(P.length>1) r+=`De ${mL(P[0].mes)} para ${mL(P[P.length-1].mes)}, as mensagens por atendimento foram de ${nf(P[0].porAt,1)} para ${nf(P[P.length-1].porAt,1)} (<b>${vtxt(P[0].porAt,P[P.length-1].porAt,false)}</b>). `;
  const parc=P.filter(m=>m.parc); if(parc.length) r+=`<br><b>Atenção:</b> o print de ${parc.map(m=>mL(m.mes)).join(", ")} vai só até ${parc.map(m=>m.fim.split("-").reverse().join("/")).join(", ")}; os totais desse mês estão incompletos (a média por atendimento usa só os atendimentos do mesmo intervalo).`;
  r+=`<br><span style="font-size:.85rem;color:var(--muted)">Conversão: US$ 1 = R$ ${nf(st.cot,2)}. Altere a cotação acima se quiser outro valor. Os gráficos mostram só os meses escolhidos. * mês com dados parciais.</span>`;
  document.getElementById("rMsg").innerHTML=r;
}

function renderNotas(){
  const d0=R[0].ds, falt=[];
  if(d0.slice(8)!=="01") falt.push(`O relatório recebido de ${mL(d0.slice(0,7))} começa em ${d0.split("-").reverse().join("/")}, então esse mês tem menos atendimentos (marcado com *).`);
  MSG.forEach(m=>{if(msgParcial(m)) falt.push(`Mensagens de ${mL(m.mes)}: o print do WhatsApp vai só até ${m.fim.split("-").reverse().join("/")}. Mande o print do mês inteiro para fechar o mês.`);});
  const semMsg=MESES.filter(k=>!MESES_MSG.includes(k)); if(semMsg.length) falt.push(`Sem print do WhatsApp para ${semMsg.map(mL).join(", ")}.`);
  falt.push("Mensagens e gasto vêm do painel do WhatsApp (Meta) e cobrem só o WhatsApp; mensagens do Instagram não estão incluídas.");
  document.getElementById("notas").innerHTML=[
    "Cada linha do relatório do sistema é um atendimento (um protocolo). Protocolos repetidos em mais de um arquivo contam uma vez só.",
    "Total de atendimentos = todas as conversas. Fila <b>BOT</b> sem atendente = <b>BOT (Resultados)</b>: o BOT resolveu sozinho, não é atendimento humano. Fila BOT com atendente = a atendente puxou a conversa e ela conta para ela (e em Negócios entra em Acessar resultados).",
    "Sem atendente: mais de 2 h = <b>equipe não atendeu</b> (o sistema encerrou); até 2 h = <b>cliente encerrou</b>. Com atendente: com motivo de conclusão = <b>concluído</b>; sem motivo e mais de 2 h = <b>cliente parou de responder</b>; sem motivo e até 2 h = <b>encerrado pelo cliente</b>. Os três últimos contam para a atendente.",
    "A avaliação média geral considera todas as notas, inclusive das resolvidas pelo BOT, porque a pesquisa vai para todas as conversas.",
    "Pesquisas: enviadas = conversas com status \"Avaliação Pendente\" (enviada e não respondida) ou \"Avaliação Respondida\"; respondidas = \"Avaliação Respondida\". Conversas \"Fechado\" ou \"Avaliação Pulada\" não entram na conta.",
    "Tempo mediano de atendimento: abertura até fechamento do protocolo; é a mediana (o tempo do atendimento do meio) de todos os atendimentos com atendente, sem limite de horas.",
    "Mensagens trocadas = \"Mensagens enviadas\" do painel do WhatsApp. Gasto = \"Cobrança total aproximada\", em dólar, convertido para real pela cotação indicada.",
    `Metas: avaliação média ${METAS.nota.txt}; pesquisas respondidas ${METAS.taxa.txt}; tempo mediano ≤ ${nf(st.metaTma)} min; mensagens enviadas por atendimento ${METAS.msgAt.txt}.`,
    "Linha de desempenho: cada trecho fica verde quando o indicador melhora e vermelho quando piora (para tempo, mensagens e gasto, cair é melhor), com a % de alta ou queda escrita no trecho.",
    "Ranking: avaliação = nota média × quantidade de avaliações (quem atende mais pesa mais); pesquisas = quantidade de pesquisas respondidas; agilidade = menor tempo mediano, com pelo menos 30 atendimentos.","Pesquisas: % individual = respondidas ÷ enviadas da atendente; % do geral = respondidas da atendente ÷ total de pesquisas enviadas pela equipe.",
    ...falt.map(t=>"<b>Dados parciais:</b> "+t)].map(t=>`<li>${t}</li>`).join("");
}

// explicação ao passar o mouse (data-tip)
{const tb=document.createElement("div");tb.className="tipbox";tb.hidden=true;document.body.appendChild(tb);
  document.addEventListener("mouseover",e=>{const t=e.target.closest("[data-tip]");if(!t){tb.hidden=true;return;}tb.textContent=t.dataset.tip;tb.hidden=false;});
  document.addEventListener("mousemove",e=>{if(tb.hidden)return;const w=tb.offsetWidth,h=tb.offsetHeight;let x=e.clientX+14,y=e.clientY+14;if(x+w>innerWidth-8)x=e.clientX-w-14;if(y+h>innerHeight-8)y=e.clientY-h-14;tb.style.left=x+"px";tb.style.top=y+"px";});}
// ---------- blocos recolhíveis do dashboard (details[data-blk] no index.html) ----------
// lembra neste navegador quais a pessoa deixou abertos ou fechados; ao abrir, os gráficos de dentro se ajustam à largura
{const KB="lamic-blk",ler=()=>{try{return JSON.parse(localStorage.getItem(KB)||"{}");}catch(e){return {};}},est=ler();
  document.querySelectorAll("details[data-blk]").forEach(d=>{const k=d.dataset.blk;if(k in est)d.open=!!est[k];
    d.addEventListener("toggle",()=>{const e=ler();e[k]=d.open;try{localStorage.setItem(KB,JSON.stringify(e));}catch(_){}
      if(d.open)window.dispatchEvent(new Event("resize"));});});}
// ---------- navegação ----------
let atual=1; const feito={};
function ir(n,rolar){
  atual=Math.min(4,Math.max(1,n));
  [1,2,3,4].forEach(i=>{document.getElementById("slide-"+i).hidden=i!==atual;const t=document.getElementById("tab-"+i);t.setAttribute("aria-selected",i===atual);t.tabIndex=i===atual?0:-1;});
  if(!feito[atual]){({1:()=>{renderVisao();renderEvo();renderQuadros();},2:renderS2,3:renderS3,4:renderCustos})[atual]();feito[atual]=true;}
  if(rolar) window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  try{localStorage.setItem("lamic-slide",String(atual));}catch(e){}
}
document.getElementById("tabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)ir(+b.dataset.s,true);});
document.querySelectorAll(".pager button").forEach(b=>b.onclick=()=>ir(+b.dataset.go,true));
document.addEventListener("keydown",e=>{if(["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;
  if(e.key==="ArrowRight")ir(atual+1,true); if(e.key==="ArrowLeft")ir(atual-1,true);});

Object.assign(RENDER,{1:()=>renderVisao(),2:()=>renderS2(),3:()=>renderS3(),4:()=>renderCustos()});
document.querySelectorAll("#volModo button").forEach(b=>b.onclick=()=>{st.volModo=b.dataset.vm;renderS2();});
document.querySelectorAll("#rankCrit button").forEach(b=>b.onclick=()=>{st.rank=b.dataset.r;renderS2();});
document.querySelectorAll("#pesqModo button").forEach(b=>b.onclick=()=>{st.pesq=b.dataset.v;renderS2();});
document.getElementById("metaTma").onchange=e=>{const v=parseFloat(String(e.target.value).replace(",","."));if(v>0){st.metaTma=v;renderS2();if(feito[1]){renderVisao();renderQuadros();}}};
document.getElementById("metaNota").onchange=e=>{const v=parseFloat(String(e.target.value).replace(",","."));if(v>0&&v<=5){st.metaNota=v;renderS2();if(feito[1])renderVisao();}};
document.getElementById("metaPesq").onchange=e=>{const v=parseFloat(String(e.target.value).replace(",","."));if(v>0&&v<=100){st.metaPesq=v;renderS2();}};
document.getElementById("metaPesqG").onchange=e=>{const v=parseFloat(String(e.target.value).replace(",","."));if(v>0&&v<=100){st.metaPesqG=v;renderS2();if(feito[1])renderVisao();if(feito[1])renderQuadros();}};
document.querySelectorAll("#custos .seg button").forEach(b=>b.onclick=()=>{st.moeda=b.dataset.m;renderCustos();});
document.getElementById("cotacao").onchange=e=>{const v=parseFloat(String(e.target.value).replace(",","."));if(v>0){st.cot=v;renderCustos();}};
const ini=R[0].ds.split("-").reverse().join("/"),fim=R[R.length-1].ds.split("-").reverse().join("/");
window.LAMIC.subDash=`WhatsApp e Instagram · dados de ${ini} a ${fim}`; if(window.LAMIC.pintaTitulo)window.LAMIC.pintaTitulo(); else document.getElementById("phSub").textContent=window.LAMIC.subDash;
document.getElementById("phStamp").textContent=`Dados até ${fim}`;
renderNotas();
// ---------- escolha da opção do "Gráfico de opções" (Negócios): popover com busca ----------
let optAberto=false, optBusca="", optLista=[], optQt=()=>0;
function pintaOpt(lista,qt){if(lista)optLista=lista;if(qt)optQt=qt;const w=document.getElementById("optW");if(!w)return;
  const qs=optLista.map(f=>[f,optQt(f)]),mx=Math.max(1,...qs.map(x=>x[1])),tot=qs.reduce((a,x)=>a+x[1],0);
  w.innerHTML=`<button type="button" class="gf-b on" data-opt-btn aria-haspopup="dialog" aria-expanded="${optAberto}">${fa("fa-list-check","gf-bi")}<span class="gf-r">Opção</span><b>${esc(dic.fila[st.opt]??"—")}</b>${fa("fa-chevron-down","gf-car")}</button>`+
    (optAberto?`<div class="gf-pop" role="dialog" aria-label="Opção do gráfico">${popCab("fila","Opção do menu",`${optLista.length} opções · ${nf(tot)} conversas no período`)}`+
      (optLista.length>7?`<label class="gf-busca">${fa("fa-magnifying-glass")}<input type="search" data-opt-busca value="${esc(optBusca)}" placeholder="Buscar opção…" aria-label="Buscar opção"></label>`:"")+
      `<div class="gf-lst">${qs.map(([f,n])=>{const nm0=dic.fila[f]||"";return `<button type="button" class="gf-op${f===st.opt?" on":""}" data-opt="${f}" data-nome="${esc(nm0.toLowerCase())}"${optBusca&&!nm0.toLowerCase().includes(optBusca)?" hidden":""}>`+
        `<span class="gf-rad">${f===st.opt?fa("fa-check"):""}</span><span class="gf-nm">${esc(nm0)}</span><span class="gf-qt"><i style="width:${(n/mx*100).toFixed(1)}%"></i><em>${nf(n)} · ${nf(tot?n/tot*100:0,1)}%</em></span></button>`;}).join("")}</div>`+
      `<div class="gf-rod"><span class="gf-dica">${fa("fa-circle-info")}Quantidade e % das conversas no período escolhido</span></div></div>`:"");
  if(optAberto){const q=w.querySelector("[data-opt-busca]");if(q&&matchMedia("(hover:hover)").matches)q.focus();}
  if(!w.dataset.on){w.dataset.on=1;
    w.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
      if("optBtn" in b.dataset){optAberto=!optAberto;optBusca="";pintaOpt();return;}
      if(b.dataset.opt){st.opt=+b.dataset.opt;optAberto=false;renderS3();}});
    w.addEventListener("input",e=>{if(!e.target.matches("[data-opt-busca]"))return;optBusca=e.target.value.trim().toLowerCase();
      w.querySelectorAll("[data-opt]").forEach(b=>b.hidden=!!optBusca&&!b.dataset.nome.includes(optBusca));});
    document.addEventListener("click",e=>{if(optAberto&&e.target.isConnected&&!w.contains(e.target)){optAberto=false;pintaOpt();}});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&optAberto){optAberto=false;pintaOpt();}});}
}

// ---------- filtros gerais (barra no topo do dashboard) ----------
// Período (Geral / Ano inteiro / Intervalo de meses) + Atendente, Fila, Desfecho e Canal. Valem para as quatro abas
// e ficam guardados neste navegador. Os filtros de atendente, fila, desfecho e canal recortam as linhas da planilha
// (R) antes de todas as contas; os números do painel do WhatsApp (Meta) não têm essas colunas e seguem só o período.
const RALL=R.slice(), KF="lamic-filtros", ANOS=[...new Set(MESES.map(k=>k.slice(0,4)))];
const DESF=[["g1","Concluído"],["g2","Cliente parou de responder"],["g3","Encerrado pelo cliente"],["g4","Equipe não atendeu"],["g5","Cliente encerrou"],["bot","BOT (Resultados)"]];
const DIM={
  at:{t:"Atendente",k:r=>r.u!=null&&r.u>=0?r.u:-1,nome:v=>+v<0?"Sem atendente":dic.atendente[v]},
  fila:{t:"Fila",k:r=>r.f,nome:v=>dic.fila[v]??"Sem fila"},
  desf:{t:"Desfecho",k:r=>r.cl,nome:v=>(DESF.find(d=>d[0]===v)||[0,v])[1],ordem:DESF.map(d=>d[0])},
  con:{t:"Canal",k:r=>r.c,nome:v=>dic.canal[v]??"Sem canal"}};
const G=(()=>{let g={};try{g=JSON.parse(localStorage.getItem(KF)||"{}")||{};}catch(e){}
  const u=MESES[MESES.length-1];if(!g.p||!["geral","ano","int"].includes(g.p.modo))g.p={modo:"int",de:u,ate:u};
  Object.keys(DIM).forEach(d=>g[d]=Array.isArray(g[d])?g[d].map(String):[]);return g;})();
const salvaG=()=>{try{localStorage.setItem(KF,JSON.stringify(G));}catch(e){}};
// NADA = "desmarcar todos" (nenhuma opção marcada: o filtro não deixa passar nada)
const NADA="-";
const ativos=()=>Object.keys(DIM).filter(d=>G[d].length);
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
// meses do período escolhido; se não sobrar nenhum (dados apagados), volta para o último mês com dados
function mesesG(){const p=G.p;let ks=p.modo==="geral"?MESES:p.modo==="ano"?MESES.filter(k=>k.startsWith(p.ano+"-")):MESES.filter(k=>k>=p.de&&k<=p.ate);
  if(!ks.length){const u=MESES[MESES.length-1];G.p={modo:"int",de:u,ate:u};ks=[u];}return ks;}
const rotG=()=>{const p=G.p;if(p.modo==="geral")return "Todo o período";if(p.modo==="ano")return "Ano de "+p.ano;
  return p.de===p.ate?cap(mL(p.de)):`${cap(ml(p.de))} — ${cap(ml(p.ate))}`;};
function aplicaG(){
  const ks=mesesG(), set=Object.fromEntries(ativos().map(d=>[d,new Set(G[d])]));
  R.length=0; RALL.forEach(r=>{for(const d in set) if(!set[d].has(String(DIM[d].k(r)))) return; R.push(r);});
  byMes=new Map(MESES.map(k=>[k,R.filter(r=>r.mk===k)])); MM=new Map(MESES.map(k=>[k,metricas(byMes.get(k))]));
  const de=iniMes(ks[0]),ate=fimMes(ks[ks.length-1]); [1,2,3,4].forEach(n=>FX[n]={de,ate});
  // Comparação entre meses: os meses do período; com um mês só, os 6 meses até ele
  const i=MESES.indexOf(ks[ks.length-1]); sel.evo=ks.length>1?ks:MESES.slice(Math.max(0,i-5),i+1);
  QD.forEach(q=>selQ[q]=ks);
  Object.keys(feito).forEach(k=>delete feito[k]); salvaG(); pintaG(); ir(atual,false);
}
const gbar=document.getElementById("gbar");
let buscaTxt="", popAberto=null, abaPer="int", anoVis=ANOS[ANOS.length-1], iniSel=null;
// opções de um filtro: só o que aparece nos meses do período (com a quantidade de conversas)
function opcoesDim(d){const ks=new Set(mesesG()),c=new Map();
  RALL.forEach(r=>{if(!ks.has(r.mk))return;const v=String(DIM[d].k(r));c.set(v,(c.get(v)||0)+1);});
  G[d].forEach(v=>{if(v!==NADA&&!c.has(v))c.set(v,0);});
  const o=DIM[d].ordem;return [...c.entries()].sort(o?(a,b)=>o.indexOf(a[0])-o.indexOf(b[0]):(a,b)=>b[1]-a[1]);}
const ICO={per:"fa-calendar-days",at:"fa-user-group",fila:"fa-layer-group",desf:"fa-flag-checkered",con:"fa-comments"};
const fa=(c,x)=>`<i class="fa-solid ${c}${x?" "+x:""}" aria-hidden="true"></i>`;
// cabeçalho dos painéis: ícone, título e uma linha de apoio
const popCab=(id,tit,sub,dir)=>`<div class="gf-cab"><span class="gf-ic">${fa(ICO[id])}</span><div><b>${tit}</b><small>${sub}</small></div>${dir||""}</div>`;
function popPer(){
  const tabs=[["geral","Geral","fa-infinity"],["ano","Ano inteiro","fa-calendar"],["int","Intervalo","fa-arrows-left-right"]].map(([k,t,c])=>`<button type="button" data-aba="${k}" aria-pressed="${abaPer===k}">${fa(c)}${t}</button>`).join("");
  let c,rod;
  if(abaPer==="geral"){c=`<div class="gf-geral">${fa("fa-database")}<p>Todos os meses com dados<br><b>${cap(mL(MESES[0]))}</b> a <b>${cap(mL(MESES[MESES.length-1]))}</b></p><span class="gf-pill">${MESES.length} ${MESES.length===1?"mês":"meses"}</span></div>`;
    rod=`<button type="button" class="gf-ok" data-geral>${fa("fa-check")}Usar todo o período</button>`;}
  else if(abaPer==="ano"){c=`<div class="gf-anos">${ANOS.map(y=>{const n=MESES.filter(k=>k.startsWith(y)).length;return `<button type="button" data-usa-ano="${y}" aria-pressed="${G.p.modo==="ano"&&G.p.ano===y}">${y}<small>${n} ${n===1?"mês":"meses"} com dados</small></button>`;}).join("")}</div>`;
    rod=`<span class="gf-dica">${fa("fa-circle-info")}Clique no ano para aplicar</span>`;}
  else{const y=anoVis,iA=ANOS.indexOf(y),[a,b]=iniSel?[iniSel,iniSel]:G.p.modo==="int"?[G.p.de,G.p.ate]:[null,null];
    c=`<div class="gf-ano"><button type="button" data-ano="${ANOS[iA-1]||""}"${iA>0?"":" disabled"} aria-label="Ano anterior">${fa("fa-chevron-left")}</button><b>${y}</b><button type="button" data-ano="${ANOS[iA+1]||""}"${iA<ANOS.length-1?"":" disabled"} aria-label="Próximo ano">${fa("fa-chevron-right")}</button></div>`+
      `<div class="gf-meses">${MES.map((m,i)=>{const k=`${y}-${pad(i+1)}`,tem=MESES.includes(k),on=a&&k>=a&&k<=b,pt=k===a||k===b;
        return `<button type="button" data-mes="${k}"${tem?"":" disabled title=\"Sem dados\""} class="${on?"on":""}${pt?" pt":""}${k===a?" ini":""}${k===b?" fim":""}">${cap(m)}</button>`;}).join("")}</div>`;
    rod=iniSel?`<span class="gf-dica">${fa("fa-hand-pointer")}Início <b>${cap(ml(iniSel))}</b> · escolha o mês final</span>`
      :`<span class="gf-dica">${fa("fa-hand-pointer")}Mês inicial e depois o final</span>`;}
  return popCab("per","Período","Vale para todas as abas")+`<div class="gf-tabs" role="group" aria-label="Tipo de período">${tabs}</div>${c}<div class="gf-rod"><span class="gf-sel">${fa("fa-calendar-check")}${esc(rotG())}</span>${rod}</div>`;}
function popDim(d){const l=opcoesDim(d),s=new Set(G[d].filter(v=>v!==NADA)),todos=!G[d].length,tot=l.reduce((a,x)=>a+x[1],0),mx=Math.max(1,...l.map(x=>x[1]));
  return popCab(d,DIM[d].t,todos?"Todos marcados":`${s.size} de ${l.length} marcados`,`<span class="gf-lks"><button type="button" class="gf-lk" data-todos="${d}"${todos?" disabled":""}>${fa("fa-check-double")}Marcar todos</button><button type="button" class="gf-lk" data-nenhum="${d}"${G[d][0]===NADA?" disabled":""}>${fa("fa-xmark")}Desmarcar todos</button></span>`)+
    (l.length>7?`<label class="gf-busca">${fa("fa-magnifying-glass")}<input type="search" data-busca value="${esc(buscaTxt)}" placeholder="Buscar ${DIM[d].t.toLowerCase()}…" aria-label="Buscar"></label>`:"")+
    `<div class="gf-lst">`+l.map(([v,n])=>`<div class="gf-ck" data-nome="${esc(DIM[d].nome(v).toLowerCase())}"${buscaTxt&&!DIM[d].nome(v).toLowerCase().includes(buscaTxt)?" hidden":""}><label><input type="checkbox" data-dim="${d}" value="${esc(v)}"${todos||s.has(v)?" checked":""}><span class="gf-box">${fa("fa-check")}</span><span class="gf-nm">${esc(DIM[d].nome(v))}</span></label>`+
      `<span class="gf-qt"><i style="width:${(n/mx*100).toFixed(1)}%"></i><em>${nf(n)}</em></span><button type="button" class="gf-so" data-so="${d}" data-v="${esc(v)}" title="Marcar só este">só</button></div>`).join("")+
    `</div><div class="gf-rod"><span class="gf-dica">${fa("fa-circle-info")}${nf(tot)} conversas no período${d==="at"?" · com atendente, o card de pesquisas usa a meta individual":""}</span></div>`;}
function pintaG(){
  const btn=(id,rot,val,on)=>`<button type="button" class="gf-b${on?" on":""}" data-pop="${id}" aria-haspopup="dialog" aria-expanded="${popAberto===id}">${fa(ICO[id],"gf-bi")}<span class="gf-r">${rot}</span><b>${esc(val)}</b>${fa("fa-chevron-down","gf-car")}</button>`;
  // "Canal" só aparece quando os dados têm mais de um canal
  const dims=Object.keys(DIM).filter(d=>d!=="con"||new Set(RALL.map(r=>DIM.con.k(r))).size>1||G.con.length);
  let h=`<div class="gf-row">`+btn("per","Período",rotG(),false);
  dims.forEach(d=>{const s=G[d];h+=btn(d,DIM[d].t,!s.length?"Todos":s[0]===NADA?"Nenhum":s.length===1?DIM[d].nome(s[0]):`${s.length} escolhidos`,s.length>0);});
  if(ativos().length)h+=`<button type="button" class="gf-limpar" data-limpar>${fa("fa-xmark")}Limpar filtros</button><span class="gf-aviso">${fa("fa-circle-info")}Números do WhatsApp (Meta) seguem só o período</span>`;
  h+=`</div>`;
  if(popAberto)h+=`<div class="gf-pop${popAberto==="per"?" gf-pop-per":""}" role="dialog" aria-label="${popAberto==="per"?"Período":DIM[popAberto].t}">${popAberto==="per"?popPer():popDim(popAberto)}</div>`;
  gbar.innerHTML=h;
  if(popAberto){const b=gbar.querySelector(`[data-pop="${popAberto}"]`),p=gbar.querySelector(".gf-pop");
    p.style.left=Math.max(0,Math.min(b.offsetLeft,gbar.clientWidth-p.offsetWidth))+"px";
    const q=p.querySelector("[data-busca]");if(q&&matchMedia("(hover:hover)").matches)q.focus();}
}
// busca dentro da lista (só esconde linhas; não muda o filtro)
gbar.addEventListener("input",e=>{if(!e.target.matches("[data-busca]"))return;const t=buscaTxt=e.target.value.trim().toLowerCase();
  gbar.querySelectorAll(".gf-ck").forEach(r=>r.hidden=!!t&&!r.dataset.nome.includes(t));});
gbar.addEventListener("click",e=>{const t=e.target.closest("button");if(!t||t.disabled)return;const ds=t.dataset;
  if(ds.pop){popAberto=popAberto===ds.pop?null:ds.pop;buscaTxt="";
    if(popAberto==="per"){abaPer=G.p.modo;iniSel=null;anoVis=G.p.modo==="int"?G.p.ate.slice(0,4):G.p.modo==="ano"?G.p.ano:ANOS[ANOS.length-1];}
    pintaG();return;}
  if("limpar" in ds){Object.keys(DIM).forEach(d=>G[d]=[]);popAberto=null;aplicaG();return;}
  if(ds.aba){abaPer=ds.aba;iniSel=null;pintaG();return;}
  if("ano" in ds){if(ds.ano){anoVis=ds.ano;pintaG();}return;}
  if(ds.usaAno){G.p={modo:"ano",ano:ds.usaAno};popAberto=null;aplicaG();return;}
  if("geral" in ds){G.p={modo:"geral"};popAberto=null;aplicaG();return;}
  if(ds.mes){if(!iniSel){iniSel=ds.mes;pintaG();return;}const [a,b]=iniSel<ds.mes?[iniSel,ds.mes]:[ds.mes,iniSel];
    G.p={modo:"int",de:a,ate:b};iniSel=null;popAberto=null;aplicaG();return;}
  if(ds.todos){G[ds.todos]=[];aplicaG();return;}
  if(ds.nenhum){G[ds.nenhum]=[NADA];aplicaG();return;}
  if(ds.so){G[ds.so]=[ds.v];aplicaG();return;}});
gbar.addEventListener("change",e=>{const c=e.target.closest("input[data-dim]");if(!c)return;const d=c.dataset.dim,
  all=[...gbar.querySelectorAll(`input[data-dim="${d}"]`)],marc=all.filter(x=>x.checked).map(x=>x.value);
  G[d]=marc.length===all.length?[]:marc.length?marc:[NADA];aplicaG();});
// fecha o painel ao clicar fora ou com Esc
document.addEventListener("click",e=>{if(popAberto&&e.target.isConnected&&!gbar.contains(e.target)){popAberto=null;pintaG();}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&popAberto){popAberto=null;pintaG();}});

const hs={"#slide1":1,"#slide2":2,"#slide3":3,"#slide4":4}[location.hash];
let s0=hs||1; if(!hs){try{s0=+localStorage.getItem("lamic-slide")||1;}catch(e){}}
atual=Math.min(4,Math.max(1,s0)); aplicaG();
})();
