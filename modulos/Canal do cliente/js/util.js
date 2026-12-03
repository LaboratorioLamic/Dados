/* Utilidades compartilhadas por todos os arquivos do sistema (window.LAMIC). */
(function(){
"use strict";
const L = window.LAMIC = window.LAMIC || {};
L.$ = s => document.querySelector(s);
L.esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
L.nf = (v,d=0) => v==null||isNaN(v) ? "—" : Number(v).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});
L.MESL = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
L.MES_SA = L.MESL.map(m => m.normalize("NFD").replace(/[̀-ͯ]/g,"")); // sem acento, para achar o mês no nome do arquivo
L.mL = k => { const [y,m] = k.split("-"); return L.MESL[+m-1] + "/" + y; };   // "2026-10" -> "outubro/2026"
L.dBR = ds => ds ? ds.split("-").reverse().join("/") : "—";                   // "2026-10-01" -> "01/10/2026"
L.p2 = n => String(n).padStart(2,"0");
L.fimDoMes = k => { const [y,m] = k.split("-").map(Number); return new Date(y,m,0).getDate(); };
L.LIMITE_EXPORT = 5000;                                                      // limite de linhas do export do sistema de atendimento
L.LIM_TMA = 120;                                                             // a partir de quantos minutos um atendimento é "longo". Só informativo: os longos ENTRAM na mediana do tempo
// Mediana: o valor do meio da lista em ordem (com quantidade par, a média dos dois do meio). Lista vazia = null.
// É a conta do tempo de atendimento: ao contrário da média, não é puxada por poucas conversas muito longas.
L.mediana = a => { if(!a || !a.length) return null; const s = a.slice().sort((x,y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2; };
// o limite por extenso, para os textos da tela: 120 -> "2 h" / "2 horas"; 90 -> "1,5 h" / "1,5 horas"
L.limTma = longo => { const h = L.LIM_TMA / 60, t = L.nf(h, Number.isInteger(h) ? 0 : 1); return t + (longo ? (h === 1 ? " hora" : " horas") : " h"); };
L.METAS_PADRAO = {nota:4.75, taxa:20, tma:90, msgAt:10};

/* ---------- CLASSIFICAÇÃO DE CADA ATENDIMENTO (uma linha da planilha) ----------
   ÚNICO lugar com a regra; relatório, telão Meta, importação e Configurações usam esta função.
   Entradas: tem usuário (atendente)?, nome da fila, tem motivo de conclusão?, tempo de atendimento em minutos (ou null).
   "Mais de 2 h" = tempo > L.LIM_TMA (120 min). Exatamente 120 min, ou tempo vazio, conta como "até 2 h".
     bot     BOT (Resultados)            fila BOT e sem usuário: o cliente pegou o resultado sozinho com o robô. Não é atendimento humano.
     g1      Concluído                   com usuário e com motivo de conclusão (qualquer tempo).          +1 para a atendente
     g2      Cliente parou de responder  com usuário, sem motivo, mais de 2 h: o sistema encerrou.      +1 para a atendente
     g3      Encerrado pelo cliente      com usuário, sem motivo, até 2 h.                              +1 para a atendente
     g4      Equipe não atendeu          sem usuário, mais de 2 h: ninguém da equipe pegou e o sistema encerrou.
     g5      Cliente encerrou            sem usuário, até 2 h (ou sem tempo): o cliente desistiu antes de ser atendido.
   Fila BOT COM usuário = a atendente puxou a conversa: vira g1, g2 ou g3 normalmente. Sem usuário, o motivo é ignorado. */
L.CLASSES = {bot:"BOT (Resultados)", g1:"Concluído", g2:"Cliente parou de responder", g3:"Encerrado pelo cliente", g4:"Equipe não atendeu", g5:"Cliente encerrou"};
L.FILA_BOT_RES = "BOT (Resultados)";   // nome da opção em Negócios para as conversas resolvidas só pelo BOT
L.classe = (temUsuario, fila, temMotivo, tempo) => {
  const longo = tempo != null && tempo > L.LIM_TMA;
  if(!temUsuario) return fila === "BOT" ? "bot" : longo ? "g4" : "g5";
  return temMotivo ? "g1" : longo ? "g2" : "g3";
};
// a mesma regra para uma linha já lida: [data, hora, atendente, fila, canal, status, avaliação, tempo, motivo]
L.classeLinha = r => L.classe(r[2] != null, r[3], r[8] != null && String(r[8]).trim() !== "", r[7]);
/* ---------- setores e permissões ---------- */
/* Setores. Cada setor tem os SEUS dados, em uma pasta própria do banco (dentro de "canal_cliente/"); nada é misturado.
   pasta  = onde os dados do setor ficam no Firebase
   pronto = o setor já tem fonte de dados, dashboard e tela Meta. Enquanto for false, as telas dele mostram "em preparação". */
L.SETORES = {
  cc:{nome:"Canal do Cliente", sigla:"CC", pasta:"dados", pronto:true}
};
L.GRUPOS = {}; Object.keys(L.SETORES).forEach(g => L.GRUPOS[g] = L.SETORES[g].nome);
L.dadosSetores = {};
/* Funções do módulo -> permissão do grupo no Portal do Colaborador (Administração › Grupos e permissões).
   Usuários e níveis são os do portal: não há cadastro nem tabela de permissões aqui. */
L.FUNC_PERM = {
  ver_dashboard:"canal_ver", ver_meta:"canal_ver",
  ver_config:["canal_dados","canal_metas","canal_backup"],
  enviar_planilha:"canal_dados", apagar_mes:"canal_dados", editar_whatsapp:"canal_dados",
  editar_metas:"canal_metas", backup:"canal_backup"
};
// A pessoa logada pode fazer isto? Administrador do portal pode tudo.
L.pode = f => { const s = L.sessao; if(!s) return false; if(s.perfil === "admin") return true;
  const p = L.FUNC_PERM[f]; if(!p) return false; return [].concat(p).some(x => s.perms && s.perms.has(x)); };
// Todos que veem o Canal do Cliente veem o setor.
L.temGrupo = g => !!L.sessao && !!L.SETORES[g];
L.CAMPOS = ["data","hora","atendente","fila","canal","status","avaliacao","tempo_min","motivo","protocolo"];
L.baixar = (nome, texto, tipo) => {
  const b = new Blob([texto], {type:tipo}); const a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};
})();
