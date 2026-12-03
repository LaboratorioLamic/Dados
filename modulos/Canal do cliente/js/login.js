/* Sessão do Canal do Cliente = sessão do Portal do Colaborador (sem login próprio).
   Lê uids/{uid} -> login, usuarios/{login} e grupos/{grupo}/perms no banco do portal.
   Permissões do portal (Administração › Grupos): canal_ver, canal_dados, canal_metas, canal_backup.
   Resolve L.sessaoPronta com {uid: login, nome, perfil: "admin" | "colab", perms: Set, local:false}. */
(function(){
"use strict";
const L = window.LAMIC, N = L.nuvem, $ = L.$;
let resolver; L.sessaoPronta = new Promise(r => resolver = r);
L.PERMS_PORTAL = ["canal_ver", "canal_dados", "canal_metas", "canal_backup"];

const domPronto = () => document.readyState !== "loading" ? Promise.resolve() : new Promise(r => document.addEventListener("DOMContentLoaded", r, {once:true}));

function bloqueio(titulo, texto){
  document.documentElement.classList.remove("carregando");
  $("#app").hidden = true; $("#auth").hidden = false;
  $("#auT").textContent = titulo; $("#auP").textContent = texto;
}

function liberar(s){
  L.sessao = s;
  document.body.classList.add("perfil-" + s.perfil);
  $("#auth").hidden = true; $("#app").hidden = false;
  $("#uNome").textContent = s.nome || s.uid;
  $("#uPerfil").textContent = s.perfil === "admin" ? "Administrador" : (s.grupoNome || "Colaborador");
  $("#uIni").textContent = (s.nome || s.uid || "?").trim().charAt(0).toUpperCase();
  resolver(s);
}

async function iniciar(){
  await domPronto();
  $("#uSair").onclick = () => { try { (window.top || window).location.href = "../../index.html"; } catch(e){ location.href = "../../index.html"; } };
  if(!N.ativo) return bloqueio("Erro ao conectar", N.erroInit || "Firebase indisponível.");
  N.observar(async user => {
    if(!user){ if(L.sessao) location.reload(); return bloqueio("Entre pelo portal", "Abra o Canal do Cliente pelo Portal do Colaborador (aba Relatórios) depois de fazer login."); }
    if(L.sessao) return;
    try {
      const login = (await N.raizRef("uids/" + user.uid).get()).val();
      const me = login ? (await N.raizRef("usuarios/" + login).get()).val() : null;
      if(!me || !me.ativo) return bloqueio("Acesso desativado", "Sua conta do portal não está ativa. Fale com o administrador.");
      const admin = me.grupo === "admin";
      const g = admin ? null : (await N.raizRef("grupos/" + me.grupo).get()).val();
      const perms = new Set(admin ? L.PERMS_PORTAL : L.PERMS_PORTAL.filter(p => g && g.perms && g.perms[p] === true));
      if(!perms.has("canal_ver")) return bloqueio("Sem acesso", "Seu grupo no portal não tem a permissão \"Ver o Canal do Cliente\". Fale com o administrador.");
      liberar({uid:login, nome:me.nome, perfil:admin ? "admin" : "colab", grupoNome:g && g.nome, perms, local:false});
    } catch(err){ bloqueio("Erro ao entrar", N.msgErro(err)); }
  });
}
iniciar().catch(err => { console.error("[LAMIC login]", err); });
})();
