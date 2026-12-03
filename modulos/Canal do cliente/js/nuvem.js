/* Nuvem: banco do Portal do Colaborador (Firebase applamic, Realtime Database).
   Não há login próprio: a sessão é a do portal (mesma origem → mesma sessão do Firebase Auth).
   Tudo do Canal do Cliente fica no nó raiz "canal_cliente/":
     canal_cliente/dados/...     -> dados do setor Canal do Cliente:
        meses/{aaaa-mm}     -> {json: atendimentos do mês no formato do dados_atendimento.json, n, ini, fim, atualizado_em, por}
        mensagens/{aaaa-mm} -> números do painel do WhatsApp (Meta) do mês
        metas               -> {nota, taxa, tma, semAt, msgAt, atendMes, atendInd}
        envios/{id}         -> histórico de planilhas enviadas
   Quem pode ler/gravar vem dos grupos do portal (permissões canal_*), conferidas nas regras do banco.
   Os atendimentos de cada mês vão como texto JSON (campo "json") porque o Realtime Database
   não guarda listas com valores vazios (null) de forma confiável. */
(function(){
"use strict";
const L = window.LAMIC;
const CFG = {
  apiKey: "AIzaSyD38STN_vG08tlYJBXFtRUWtlcyRexw7Mc",
  authDomain: "applamic.firebaseapp.com",
  databaseURL: "https://applamic-default-rtdb.firebaseio.com",
  projectId: "applamic",
  storageBucket: "applamic.firebasestorage.app"
};
const RAIZ = "canal_cliente";
const N = L.nuvem = {ativo:false, raiz:RAIZ, erroInit:null};

if(!window.firebase || !firebase.initializeApp) N.erroInit = "As bibliotecas do Firebase não carregaram.";
else {
  try {
    N.app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(CFG);
    N.auth = firebase.auth(); N.db = firebase.database();
    N.ativo = true;
  } catch(e){ N.erroInit = "Não foi possível iniciar o Firebase: " + (e.message || e); }
}
const ref = p => N.db.ref(RAIZ + (p ? "/" + p : ""));
N.raizRef = p => N.db.ref(p);                     // raiz do portal (uids, usuarios, grupos)
const agora = () => new Date().toISOString();

N.msgErro = e => {
  const c = (e && (e.code || e.message)) || String(e);
  if(/network/i.test(c)) return "Sem conexão com o banco. Verifique a internet.";
  if(/PERMISSION_DENIED|permission[_ ]denied/i.test(c)) return "Sem permissão no banco de dados. Peça ao administrador do portal a permissão do Canal do Cliente no seu grupo.";
  return c;
};

N.observar = cb => N.auth.onAuthStateChanged(cb);

/* ---------- dados (um conjunto por setor) ----------
   Cada setor grava na SUA pasta (L.SETORES[setor].pasta): "dados" = Canal do Cliente */
const quem = () => (L.sessao && L.sessao.uid) || "";
const blocoMes = c => { let ini = c.linhas[0][0], fim = ini; c.linhas.forEach(l => { if(l[0] < ini) ini = l[0]; if(l[0] > fim) fim = l[0]; });
  return {json:JSON.stringify(c), n:c.linhas.length, ini, fim, atualizado_em:agora(), por:quem()}; };
const porSetor = {};
N.dadosDe = setor => {
  if(porSetor[setor]) return porSetor[setor];
  const S = L.SETORES[setor]; if(!S) throw new Error("Setor desconhecido: " + setor);
  const P = S.pasta;
  return porSetor[setor] = {
    setor, pasta:P,
    carregar: async () => (await ref(P).get()).val() || {},
    // Tempo real: avisa quando alguém grava meses novos (usado pela tela Meta). Ignora a 1ª leitura.
    aoMudar: cb => { let primeira = true, ultima = null;
      ref(P + "/envios").limitToLast(1).on("value", s => { const k = Object.keys(s.val() || {}).pop() || ""; if(primeira){ primeira = false; ultima = k; return; } if(k !== ultima){ ultima = k; cb(); } }, () => {}); },
    salvarMeses: (meses, envios) => {
      const up = {};
      for(const k in meses){ const c = meses[k]; up[P + "/meses/" + k] = c && c.linhas.length ? blocoMes(c) : null; }
      (envios || []).forEach(e => { up[P + "/envios/" + ref(P + "/envios").push().key] = Object.assign({}, e, {por:quem()}); });
      return ref().update(up);
    },
    salvarMensagem: (k, m) => ref(P + "/mensagens/" + k).set(Object.assign({}, m, {atualizado_em:agora(), por:quem()})),
    removerMensagem: k => ref(P + "/mensagens/" + k).remove(),
    salvarMetas: m => m ? ref(P + "/metas").set(m) : ref(P + "/metas").remove(),
    // Restaurar backup: troca TODOS os dados DESTE SETOR pelos do arquivo (os outros setores não são tocados)
    substituirTudo: (meses, mensagens, metas) => {
      const d = {meses:{}, mensagens:{}, metas:metas || null, envios:{}};
      for(const k in meses){ const c = meses[k]; if(c && c.linhas.length) d.meses[k] = blocoMes(c); }
      (mensagens || []).forEach(m => d.mensagens[m.mes] = m);
      d.envios[ref(P + "/envios").push().key] = {nome:"Restauração de backup", em:agora(), por:quem(), protocolos:Object.values(meses).reduce((s,c) => s + (c ? c.linhas.length : 0), 0)};
      return ref(P).set(d);
    }
  };
};
})();
