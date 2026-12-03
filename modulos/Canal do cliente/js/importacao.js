/* Importação: compara a planilha nova com o que já está no relatório e aplica (adicionar / sobrescrever / apagar mês).
   Sobrescrever: para cada mês do arquivo, os dias que o arquivo cobre (do 1º ao último atendimento dele naquele mês)
   passam a ser exatamente o que está no arquivo. Atendimentos desses dias que não estão no arquivo saem;
   os outros dias do mês ficam como estavam. Arquivo cortado no limite de 5.000 linhas: o dia mais antigo veio
   pela metade, então nesse dia só soma (não apaga nada). */
(function(){
"use strict";
const L = window.LAMIC, {nf, mL, dBR, p2, MESL, MES_SA} = L;
const STATUS_PESQ = new Set(["Avaliação Respondida","Avaliação Pendente"]);

// Indicadores de um mês para o quadro "antes / depois" (mesmas contas da função metricas() do relatorio.js, classe de L.classeLinha)
L.indicadores = rs => {
  const cl = rs.map(L.classeLinha), conta = c => cl.filter(x => x === c).length;
  const comU = rs.filter(r => r[2] != null), notas = rs.filter(r => r[6] != null), humano = rs.length - conta("bot");
  const env = comU.filter(r => STATUS_PESQ.has(r[5])).length, resp = comU.filter(r => r[5] === "Avaliação Respondida").length;
  const tOk = comU.filter(r => r[7] != null).map(r => r[7]);   // tempo = mediana dos atendimentos com atendente
  return {total:rs.length, bot:conta("bot"), equipe:comU.length,
    nota: notas.length ? notas.reduce((s,r) => s + r[6], 0) / notas.length : null,
    taxa: env ? resp / env * 100 : null, tma: L.mediana(tOk),
    naoAtend: humano ? conta("g4") / humano * 100 : null, cliEnc: humano ? conta("g5") / humano * 100 : null};
};
const mesDe = (mapa,k) => { const o = []; for(const r of mapa.values()) if(r[0].startsWith(k)) o.push(r); return o; };
const igual = (x,y) => x.length === y.length && x.every((v,i) => v === y[i]);

// arq = resultado de L.lerXlsx; work = Map(protocolo -> atendimento) com o estado atual (é alterado: vira o "depois")
L.analisar = (arq, work) => {
  const ps = Object.keys(arq.regs), porMes = {};
  let ini = null, fim = null;
  ps.forEach(p => { const r = arq.regs[p], k = r[0].slice(0,7);
    const o = porMes[k] || (porMes[k] = {n:0, novos:0, alterados:0, iguais:0, sai:[], ini:r[0], fim:r[0]});
    o.n++; const ex = work.get(p);
    if(!ex) o.novos++; else if(igual(ex,r)) o.iguais++; else o.alterados++;
    if(r[0] < o.ini) o.ini = r[0]; if(r[0] > o.fim) o.fim = r[0];
    if(!ini || r[0] < ini) ini = r[0]; if(!fim || r[0] > fim) fim = r[0]; });
  const meses = Object.keys(porMes).sort(), avisos = [], infos = [];
  const cortado = arq.linhas - arq.ign >= L.LIMITE_EXPORT - 5, diaCorte = cortado ? ini : null;
  meses.forEach(k => { const o = porMes[k];
    o.antesN = 0; for(const [p,r] of work) if(r[0].startsWith(k)){ o.antesN++; if(r[0] >= o.ini && r[0] <= o.fim && r[0] !== diaCorte && !(p in arq.regs)) o.sai.push(p); }
    if(diaCorte && diaCorte.startsWith(k)) o.corte = diaCorte;
    o.antes = o.antesN ? L.indicadores(mesDe(work,k)) : null; });
  meses.forEach(k => porMes[k].sai.forEach(p => work.delete(p)));
  ps.forEach(p => work.set(p, arq.regs[p]));
  meses.forEach(k => { porMes[k].depois = L.indicadores(mesDe(work,k)); });

  // Avisos: mês no nome do arquivo x mês dos dados, limite de 5.000 linhas, linhas ignoradas, mês incompleto
  const sa = arq.nome.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
  let mesNome = -1, posNome = Infinity; MES_SA.forEach((m,i) => { const q = sa.indexOf(m); if(q >= 0 && q < posNome){ posNome = q; mesNome = i; } });
  const dom = meses.slice().sort((a,b) => porMes[b].n - porMes[a].n)[0];
  if(!ps.length) avisos.push("Nenhum atendimento válido encontrado no arquivo.");
  if(mesNome >= 0 && dom && +dom.slice(5) !== mesNome + 1)
    avisos.push(`O nome do arquivo diz <b>${MESL[mesNome]}</b>, mas os dados são de <b>${mL(dom)}</b>. Confira se exportou o mês certo.`);
  if(cortado)
    avisos.push(`O arquivo tem ${nf(arq.linhas - arq.ign)} linhas, o limite do export (5.000). Os dados podem estar cortados: o período vai de ${dBR(ini)} a ${dBR(fim)}. Exporte em períodos menores (por exemplo, por quinzena) para não perder atendimentos.`);
  if(arq.ign) infos.push(`${nf(arq.ign)} linha(s) sem protocolo ou sem data de abertura foram ignoradas.`);
  const repetidos = arq.linhas - arq.ign - ps.length;
  if(repetidos > 0) infos.push(`${nf(repetidos)} protocolo(s) repetido(s) dentro do arquivo contam uma vez só.`);
  const hoje = new Date(), mesHoje = `${hoje.getFullYear()}-${p2(hoje.getMonth()+1)}`;
  meses.forEach(k => { const rs = mesDe(work,k); let a = rs[0][0], b = rs[0][0]; rs.forEach(r => { if(r[0] < a) a = r[0]; if(r[0] > b) b = r[0]; });
    if(a.slice(8) !== "01" || +b.slice(8) !== L.fimDoMes(k))
      infos.push(`${mL(k)} fica incompleto no relatório (de ${dBR(a)} a ${dBR(b)})${k === mesHoje ? ", mês em andamento" : ""}. O relatório compara com os mesmos dias do mês anterior.`); });
  return {porMes, meses, avisos, infos, ini, fim, n:ps.length};
};

// Aplica os arquivos analisados no estado guardado no navegador. Devolve o resumo para mostrar depois de salvar.
L.aplicarImportacao = arquivos => {
  const E = L.estado, resumo = [];
  arquivos.forEach(a => {
    a.an.meses.forEach(k => { const o = a.an.porMes[k];
      o.sai.forEach(p => { delete E.linhas[p]; if(L.BASE_REGS.has(p)) E.removidos[p] = 1; });
      resumo.push(o.antes ? `${mL(k)} sobrescrito (${dBR(o.ini)} a ${dBR(o.fim)}): ${nf(o.novos)} novos, ${nf(o.alterados)} atualizados, ${nf(o.sai.length)} saíram. Atendimentos ${nf(o.antes.total)} → ${nf(o.depois.total)}.`
                          : `${mL(k)} adicionado: ${nf(o.depois.total)} atendimentos.`); });
    for(const p in a.regs){ E.linhas[p] = a.regs[p]; delete E.removidos[p]; }
    E.arquivos.push({nome:a.nome, protocolos:a.an.n, ini:a.an.ini, fim:a.an.fim, em:new Date().toISOString()});
  });
  return resumo;
};

// Tira um mês inteiro do relatório (o que veio no arquivo de dados e o que foi adicionado aqui)
L.apagarMes = k => {
  const E = L.estado;
  for(const p in E.linhas) if(E.linhas[p][0].startsWith(k)) delete E.linhas[p];
  for(const [p,r] of L.BASE_REGS) if(r[0].startsWith(k)) E.removidos[p] = 1;
};
})();
