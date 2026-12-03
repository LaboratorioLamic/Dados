/* Ícones "i" de informação: o que cada card, gráfico e tabela mostra, como é calculado e qual a meta.
   - Títulos fixos do index.html: atributo data-info="chave" (o botão é colocado sozinho).
   - Cards montados pelo relatorio.js: LAMIC.info("Título do card") devolve o botão.
   Para mudar um texto, edite o objeto INFO abaixo. As metas vêm da tela Configurações. */
(function(){
"use strict";
const L = window.LAMIC;
const M = () => Object.assign({}, L.METAS_PADRAO, window.LAMIC_METAS || {});
const n = (v,d) => Number(v).toLocaleString("pt-BR",{minimumFractionDigits:d||0,maximumFractionDigits:d||0});
const H = () => L.limTma();               // limite do tempo mediano por extenso ("2 h"), vem do L.LIM_TMA do util.js
const BOT = "Todas as conversas entram, inclusive as que o BOT resolveu sozinho (BOT Resultados).";

/* Formato de cada texto:
     t = título do balão (quando não é o próprio nome do card)
     o = O QUE MOSTRA (uma frase)
     c = COMO É CALCULADO: lista de tópicos. Cada tópico pode ser texto ou função (para metas e números do período).
         **texto** vira negrito. Também pode ser só um texto, sem lista.
   Regras de leitura de cada conversa: js/util.js (L.classe). Números do período escolhido no Resumo: L.infoDados (js/relatorio.js). */
const D = () => L.infoDados || {};
const per = () => D().periodo ? " em " + D().periodo : "";
// tópicos repetidos em vários balões
const T_CONV = "Cada linha da planilha é **1 conversa** (1 protocolo). Protocolo repetido conta uma vez só.";
const T_BOT = "**BOT (Resultados)** = fila BOT **sem** atendente: o cliente pegou o resultado sozinho com o robô. Não é atendimento humano.";
const T_BOT_U = "Fila BOT **com** atendente = a atendente puxou a conversa para ela: conta como atendimento dela.";
const T_PESQ_STATUS = ["**Avaliação Pendente** = a pesquisa foi enviada e o cliente não respondeu.",
  "**Avaliação Respondida** = a pesquisa foi enviada e o cliente respondeu.",
  "**Fechado** sem avaliação = o sistema encerrou a conversa sozinho; a pesquisa não é enviada, porque não houve atendimento. Não entra na conta."];
const T_EQUIPE = ["**Concluídos** = atendimento feito do início ao fim (tem motivo de conclusão), em qualquer tempo.",
  "**Cliente parou de responder** = a atendente atendeu, mas o cliente não deu retorno; passou de 2 h sem motivo de conclusão e o sistema encerrou.",
  "**Encerrado pelo cliente** = a atendente atendeu e o próprio cliente encerrou a conversa; sem motivo de conclusão e com até 2 h.",
  "Os três contam **+1 para a atendente** e somados dão os atendimentos da equipe."];
const T_SEPARA = "**Atenção:** \"Conversas iniciadas\" e \"Atendimentos da equipe\" são dados diferentes e não se somam. Os atendimentos da equipe são uma parte das conversas iniciadas: só as que tiveram atendente.";

const INFO = {
  /* ================= RESUMO: só "o que mostra" e "como é calculado" ================= */
  resumo:{t:"Resumo do período", o:"Os números principais das datas escolhidas no filtro acima.", c:[
    "Um mês inteiro é comparado com o mês anterior inteiro.",
    "Outras datas são comparadas com o mesmo número de dias logo antes.",
    "Mês em andamento é comparado com os mesmos dias do mês anterior.",
    "Seta verde = melhorou; seta vermelha = piorou."]},
  "Total de atendimentos":{o:"Todas as conversas que chegaram no período, juntando tudo.", c:[
    T_CONV,
    "Entram **todas**: as atendidas pela equipe, as do BOT (Resultados), as que a equipe não atendeu e as que o cliente encerrou antes de ser atendido.",
    () => D().total != null ? `Neste período: **${n(D().total)}** = ${n(D().equipe)} atendidas pela equipe + ${n(D().bot)} BOT (Resultados) + ${n(D().naoAtend)} equipe não atendeu + ${n(D().cliEnc)} cliente encerrou.` : ""]},
  "Equipe não atendeu":{o:"Conversas em que o cliente esperou o atendimento de uma pessoa e ninguém da equipe atendeu.", c:[
    "Conta as conversas **sem atendente** (coluna Usuário vazia) e com tempo de atendimento **acima de 2 h**: o sistema encerrou por falta de atendimento.",
    "**Não entram** as conversas do BOT (Resultados).",
    "% = não atendidas ÷ conversas que pediram uma pessoa (total − BOT Resultados) × 100.",
    () => D().humano ? `Neste período: ${n(D().naoAtend)} ÷ ${n(D().humano)} × 100 = **${n(D().naoAtend / D().humano * 100, 1)}%**.` : ""]},
  "Cliente encerrou":{o:"Conversas em que o cliente encerrou antes de uma atendente começar o atendimento.", c:[
    "Conta as conversas **sem atendente** (coluna Usuário vazia) e com tempo de **até 2 h** (ou sem tempo).",
    "**Não entram** as conversas do BOT (Resultados).",
    "É diferente de \"Encerrado pelo cliente\", que é quando o cliente encerra **depois** de a atendente já ter atendido.",
    "% = cliente encerrou ÷ conversas que pediram uma pessoa (total − BOT Resultados) × 100.",
    () => D().humano ? `Neste período: ${n(D().cliEnc)} ÷ ${n(D().humano)} × 100 = **${n(D().cliEnc / D().humano * 100, 1)}%**.` : ""]},
  "Mensagens enviadas":{o:"Quantidade de mensagens que a LAMIC enviou pelo WhatsApp no período.", c:[
    "Número \"Mensagens enviadas\" do painel do WhatsApp (Meta), lançado mês a mês em Configurações › Dados › WhatsApp (Meta).",
    "Soma as mensagens de **marketing** (templates) e as de **serviço** (atendimento).",
    "Só aparece quando há números do painel cobrindo as datas escolhidas. Não inclui o Instagram."]},
  "Atendimentos em aberto":{o:"Conversas que ainda estavam abertas ou pendentes quando a planilha foi exportada.", c:[
    "Conta as conversas com status **Aberto** ou **Pendente** na planilha.",
    "Em geral são conversas ainda em andamento, como as que aguardam a resposta da pesquisa de satisfação.",
    "É uma foto do momento do export; por isso não tem comparação com o período anterior."]},
  "Tempo mediano de atendimento":{o:"Quanto tempo dura um atendimento típico da equipe, da abertura ao fechamento do protocolo.", c:[
    "Só entram as conversas **com atendente**. Sem atendente não conta.",
    "Os tempos são colocados em ordem, do menor para o maior; o **tempo do meio** é a mediana: metade durou menos, metade durou mais.",
    "Atendimento acima de 2 h é responsabilidade do cliente, que demorou a responder: se a atendente não responde, o sistema encerra antes de 2 h. Esses atendimentos entram na conta, mas quase não mexem na mediana.",
    () => D().tN != null ? `Neste período: **${n(D().tN)}** atendimentos com tempo · **${n(D().tN - D().acimaLim)}** até 2 h · **${n(D().acimaLim)}** acima de 2 h. Mediana: **${n(D().tma)} min**.` : ""]},
  "Pesquisas respondidas":{o:"Quanto das pesquisas de satisfação enviadas o cliente respondeu.", c:[
    "% = pesquisas respondidas ÷ pesquisas enviadas × 100.",
    "**Enviadas** = Avaliação Pendente + Avaliação Respondida. **Respondidas** = só Avaliação Respondida.",
    ...T_PESQ_STATUS,
    "Só entram conversas com atendente. A variação é em pontos percentuais (p.p.).",
    () => D().enviadas != null ? `Neste período: ${n(D().respondidas)} ÷ ${n(D().enviadas)} × 100 = **${n(D().enviadas ? D().respondidas / D().enviadas * 100 : 0, 1)}%**.` : ""]},
  "Avaliação média geral":{o:"Nota média que os clientes deram na pesquisa de satisfação, de 1 a 5.", c:[
    "Soma todas as notas de 1 a 5 do período e divide pela quantidade de notas.",
    "Entram todas as conversas com nota.",
    () => D().nNotas != null ? `Neste período: **${n(D().nNotas)}** notas, média **${n(D().nota, 2)}**.` : ""]},

  /* ================= RESUMO: comparação entre meses e quadros ================= */
  evolucao:{t:"Comparação entre meses", o:"Como o total de conversas mudou de um mês para o outro.", c:[
    "Segue o período escolhido no topo. Com um mês só, mostra os 6 meses até ele.",
    "A linha de desempenho fica verde onde subiu e vermelha onde caiu, com a variação escrita.",
    "* = mês com dados parciais (não vai do dia 1 ao último dia)."]},
  evoTotal:{t:"Total de atendimentos por mês", o:"Todas as conversas de cada mês escolhido.", c:[T_CONV, "Mesma conta do card Total de atendimentos: entram todas, inclusive o BOT (Resultados)."]},
  evoNota:{t:"Avaliação média por mês", o:"Nota média dos clientes (1 a 5) em cada mês.", c:["Soma das notas do mês ÷ quantidade de notas.", () => "Meta: no mínimo " + n(M().nota,2) + "."]},
  evoResp:{t:"Pesquisas respondidas por mês", o:"Quanto das pesquisas enviadas foi respondido em cada mês.", c:["Avaliação Respondida ÷ (Avaliação Pendente + Avaliação Respondida) × 100.", () => "Meta: no mínimo " + n(M().taxa) + "%."]},
  quadroAtend:{t:"Atendimento", o:"Para onde foi cada conversa que chegou e como terminaram os atendimentos da equipe, mês a mês.", c:[
    "**Conversas iniciadas** = todas as conversas. Abre em: cada atendente, BOT (Resultados), equipe não atendeu e cliente encerrou. As linhas de baixo somam o total.",
    "**Atendimentos da equipe** = só as conversas com atendente. Abre em: concluídos, cliente parou de responder e encerrado pelo cliente.",
    T_SEPARA,
    "Depois: tempo mediano, conversas em movimento e mensagens trocadas no WhatsApp.",
    "Cada coluna é um mês do período escolhido no topo."]},
  quadroEquipe:{t:"Equipe e qualidade", o:"Satisfação do cliente e agilidade da equipe, mês a mês.", c:[
    "Avaliação média e quanto faltou ou sobrou para a meta.",
    "Pesquisas enviadas, respondidas e não respondidas.",
    "Tempo mediano de atendimento.",
    "Verde = meta atingida; vermelho = abaixo da meta."]},
  quadroNegocios:{t:"Negócios", o:"O que o cliente procura e por onde ele chega, mês a mês.", c:[
    "Opções escolhidas no menu de entrada: as 8 mais procuradas e as demais somadas. Inclui BOT (Resultados).",
    "Canais de atendimento: WhatsApp e Instagram.",
    "A rodinha mostra a parte de cada linha dentro do total do mês."]},
  quadroMeta:{t:"Templates e Meta", o:"Números do painel do WhatsApp (Meta), mês a mês.", c:[
    "Mensagens enviadas, entregues, pagas (marketing e serviço) e gratuitas.",
    "Enviadas por atendimento e gasto aproximado em reais.",
    "Só aparecem os meses lançados em Configurações › Dados › WhatsApp (Meta)."]},
  tabDados:{t:"Dados em tabela", o:"Os mesmos números do gráfico acima, em tabela.", c:[
    "Uma coluna por mês escolhido; com mais de um mês, a última coluna compara o primeiro com o último.",
    "Em vermelho, quanto faltou para a meta.",
    "Passe o mouse nas rodinhas para ver a conta."]},
  quadroComp:{t:"Quadro comparativo", o:"Os números de cada mês lado a lado.", c:["Cada mês é comparado com o mês anterior escolhido.", "Verde = melhorou; vermelho = piorou. A rodinha mostra a variação em %."]},
  qIniciadas:{t:"Conversas iniciadas", o:"Todas as conversas que chegaram no mês e para onde cada uma foi.", c:[
    T_CONV,
    "**Atendidas por (nome)** = conversas com aquela atendente.",
    "**BOT (Resultados)** = o BOT resolveu sozinho.",
    "**Equipe não atendeu** = sem atendente e mais de 2 h: ninguém pegou e o sistema encerrou.",
    "**Cliente encerrou** = sem atendente e até 2 h: o cliente saiu antes de ser atendido.",
    "As linhas de baixo somam exatamente este total.",
    T_SEPARA]},
  qBot:{t:"BOT (Resultados)", o:"Conversas que o BOT resolveu sozinho: o cliente pegou o resultado com o robô.", c:[T_BOT, T_BOT_U]},
  qNaoAtend:{t:"Equipe não atendeu", o:"O cliente pediu uma pessoa e ninguém atendeu.", c:["Sem atendente e com tempo acima de 2 h: o sistema encerrou por falta de atendimento.", "A rodinha mostra a parte dentro das conversas iniciadas."]},
  qCliEnc:{t:"Cliente encerrou", o:"O cliente saiu antes de uma atendente começar o atendimento.", c:["Sem atendente e com tempo de até 2 h (ou sem tempo).", "A rodinha mostra a parte dentro das conversas iniciadas."]},
  qEquipe:{t:"Atendimentos da equipe", o:"Conversas que tiveram atendente e como cada uma terminou.", c:[...T_EQUIPE, T_SEPARA]},
  qMovimento:{t:"Conversas em movimento", o:"Conversas que ainda estavam em andamento quando a planilha foi exportada.", c:["Status Aberto ou Pendente.", "A rodinha mostra a parte dentro do total do mês."]},
  qTrocadas:{t:"Mensagens trocadas", o:"Mensagens do WhatsApp que a empresa enviou mais as que os clientes mandaram.", c:["Enviadas + recebidas, do painel do WhatsApp (Meta).", "Só nos meses com os números do painel lançados. Não inclui o Instagram."]},
  qNota:{t:"Avaliação média", o:"Nota média dos clientes no mês.", c:["Soma das notas do mês (1 a 5) ÷ quantidade de notas."]},
  qPesqEnv:{t:"Pesquisas enviadas", o:"Conversas com atendente em que a pesquisa de satisfação foi enviada.", c:["Avaliação Pendente + Avaliação Respondida.", "Fechado sem avaliação não conta: o sistema encerrou e não enviou pesquisa."]},
  qTma:{t:"Tempo mediano de atendimento", o:"Quanto tempo dura um atendimento típico da equipe.", c:["Só conversas com atendente.", "Mediana: o tempo do meio; metade durou menos, metade durou mais.", () => "Meta: no máximo " + n(M().tma) + " min."]},
  qFila:{t:"Opção escolhida (fila)", o:"O assunto que o cliente escolheu no menu.", c:["Todas as conversas do mês em cada opção.", T_BOT, "Fila BOT com atendente conta em Acessar resultados.", "A rodinha mostra a parte dentro do total."]},
  qCanal:{t:"Canal", o:"Por onde a conversa chegou.", c:["Todas as conversas do mês em cada canal (coluna Conexão).", "A rodinha mostra a parte dentro do total."]},
  qTplEnv:{t:"Mensagens enviadas", o:"Mensagens que a empresa enviou pelo WhatsApp no mês.", c:["Número do painel do WhatsApp (Meta): marketing (templates) + serviço.", "As linhas de baixo vêm do mesmo painel."]},
  qTplPagas:{t:"Mensagens pagas", o:"Mensagens cobradas pela Meta.", c:["Marketing (templates) + serviço (fora da janela gratuita de 24 h).", "A rodinha mostra a parte dentro das mensagens entregues."]},
  qMsgAt:{t:"Mensagens enviadas por atendimento", o:"Quantas mensagens a empresa manda, em média, por conversa.", c:["Mensagens enviadas (painel) ÷ todas as conversas do mês.", () => "Meta: no máximo " + n(M().msgAt) + "."]},
  qGasto:{t:"Gasto aproximado", o:"Quanto a Meta cobrou pelas mensagens do mês.", c:["Cobrança total aproximada do painel, em dólar.", "Em reais, usa a cotação lançada no mês."]},

  /* ================= ATENDIMENTO E EQUIPE ================= */
  volume:{t:"Volume por atendente", o:"Quantos atendimentos cada atendente fez.", c:[
    "Conta as conversas com o nome da atendente na coluna Usuário, de qualquer fila.", T_BOT_U,
    "Entram concluídos, cliente parou de responder e encerrado pelo cliente."]},
  ranking:{t:"Ranking da equipe", o:"Pódio das atendentes pelo critério escolhido.", c:[
    "**Volume** = quantidade de atendimentos.",
    "**Avaliação** = nota média × quantidade de avaliações (quem atende mais pesa mais).",
    "**Pesquisas** = quantidade de pesquisas respondidas.",
    "**Agilidade** = menor tempo mediano, só para quem tem pelo menos 30 atendimentos."]},
  volAt:{t:"Atendimentos por atendente", o:"Volume de cada atendente no período (ou mês a mês, quando há vários meses).", c:[
    "Conversas com o nome da atendente na coluna Usuário, de qualquer fila.",
    "Com vários meses: colunas cinza = total da equipe; tracejada = tendência."]},
  desempInd:{t:"Desempenho individual", o:"Volume, como os atendimentos terminaram, avaliação, pesquisas e tempo de cada atendente.", c:[...T_EQUIPE, "Em vermelho, quanto faltou para a meta."]},
  satisf:{t:"Pesquisas de satisfação", o:"Envio, resposta e nota das pesquisas, por atendente.", c:[
    ...T_PESQ_STATUS,
    "**% individual** = respondidas ÷ enviadas da própria atendente.",
    "**% em relação ao geral** = respondidas da atendente ÷ total enviado pela equipe.",
    "Os campos \"Simular meta\" valem só nesta tela e voltam à meta oficial ao recarregar.",
    () => "Meta oficial: respondidas no mínimo " + n(M().taxa) + "%; nota no mínimo " + n(M().nota,2) + "."]},
  "Pesquisas enviadas (geral)":{o:"Total de pesquisas de satisfação enviadas pela equipe.", c:["Conversas com atendente e status Avaliação Pendente ou Avaliação Respondida.", "Fechado sem avaliação não conta: a pesquisa não foi enviada."]},
  "Pesquisas respondidas (geral)":{o:"Total de pesquisas que o cliente respondeu.", c:["Conversas com atendente e status Avaliação Respondida."]},
  "% respondidas no geral":{o:"Taxa de resposta da equipe toda.", c:["Respondidas ÷ enviadas × 100, somando todas as atendentes.", () => "Meta oficial: " + n(M().taxa) + "%. O campo \"Geral (%)\" só simula outro valor."]},
  pesqEnv:{t:"Enviadas, respondidas e não respondidas", o:"Quantas pesquisas cada atendente enviou e quantas voltaram respondidas.", c:[
    "Coluna inteira = enviadas; verde = respondidas; vermelho claro = não respondidas (Avaliação Pendente).",
    "A tabela mostra, só quando faltou, quantas respostas faltaram para a meta."]},
  pesqPct:{t:"Pesquisas respondidas (%)", o:"Taxa de resposta de cada atendente.", c:[
    "Respondidas ÷ enviadas da própria atendente × 100 (ou ÷ total da equipe, no modo \"% em relação ao geral\").",
    "Com vários meses: tracejada = tendência; pontilhada vermelha = meta.",
    () => "Meta oficial: " + n(M().taxa) + "%. O campo \"Individual (%)\" só simula outro valor."]},
  notaAt:{t:"Avaliação média por atendente", o:"Nota média recebida por cada atendente.", c:["Soma das notas (1 a 5) das conversas da atendente ÷ quantidade de notas.", () => "Meta: no mínimo " + n(M().nota,2) + "."]},
  tma:{t:"Tempo mediano de atendimento", o:"Agilidade da equipe: tempo entre a abertura e o fechamento do protocolo.", c:[
    "Só conversas com atendente; mediana = o tempo do meio.",
    "Acima de 2 h é responsabilidade do cliente (demorou a responder); entra na conta, mas quase não mexe na mediana.",
    "O campo \"Simular meta\" vale só nesta tela.",
    () => "Meta oficial: no máximo " + n(M().tma) + " min."]},
  tmaAt:{t:"Tempo mediano por atendente", o:"Tempo mediano de cada atendente, em minutos.", c:[
    "Mediana do tempo de todos os atendimentos da atendente.",
    "Um cliente que demora a responder não prejudica a atendente.",
    () => "Meta: no máximo " + n(M().tma) + " min. Na tabela, em vermelho, quanto passou."]},
  tmaEq:{t:"Tempo mediano da equipe", o:"Tempo mediano de toda a equipe em cada mês escolhido.", c:[
    "Mediana do tempo de todos os atendimentos com atendente do mês.",
    "A tabela mostra quantos entraram na conta e quantos passaram de 2 h (só informativo).",
    "Verde = o tempo caiu; vermelho = subiu.",
    () => "Meta: no máximo " + n(M().tma) + " min (pontilhada vermelha)."]},

  /* ================= NEGÓCIOS ================= */
  demanda:{t:"Por que buscam a LAMIC", o:"Qual opção do menu de entrada o cliente escolheu.", c:[
    "Coluna Fila da planilha. Fila vazia = \"Não escolheu opção\".",
    T_BOT, "Fila BOT com atendente conta em Acessar resultados.", "Em destaque, o BOT (Resultados), o sistema novo."]},
  "BOT (Resultados)":{o:"Sistema novo: conversas em que o cliente pegou o resultado sozinho com o BOT, sem atendente.", c:[
    "Fila BOT e coluna Usuário vazia.",
    "% = conversas do BOT (Resultados) ÷ total do período. Mostra também a posição entre as opções.",
    "Fila BOT com atendente não entra aqui: a atendente puxou a conversa e ela conta em Acessar resultados."]},
  "Acessar resultados":{o:"Clientes que pediram o resultado para uma pessoa (opção Acessar resultados).", c:[
    "Conversas da fila Acessar resultados + as da fila BOT que uma atendente puxou.",
    "% = essas conversas ÷ total do período. Mostra também a posição entre as opções."]},
  "Opção mais escolhida":{o:"A opção do menu com mais conversas no período.", c:["Opção com mais conversas e a % do total.", "BOT (Resultados) também concorre."]},
  opcoes:{t:"Opções escolhidas", o:"Ranking das opções do menu no período.", c:["Conversas por opção, da maior para a menor.", "Laranja = BOT (Resultados), o sistema novo.", "Passe o mouse para ver a % do total."]},
  opcaoMes:{t:"Gráfico de opções", o:"Evolução de uma opção do menu mês a mês.", c:["Escolha a opção na lista.", "Dentro de cada coluna: a quantidade e a % do total de conversas do mês."]},
  dias:{t:"Atendimentos por dia da semana", o:"Em que dias da semana o canal recebe mais conversas.", c:[
    "Todas as conversas, pelo dia da semana da data de abertura.",
    "Um mês: o dia de maior fluxo fica em destaque; a linha mostra verde = alta, vermelho = queda de um dia para o outro.",
    "Vários meses: cada dia é comparado com o mesmo dia nos outros meses, do azul mais claro (mais antigo) ao mais escuro."]},
  heat:{t:"Mapa de calor por hora", o:"Horários de pico de cada dia da semana.", c:[
    "Todas as conversas por dia da semana e hora de abertura. Com vários meses, os meses são somados.",
    "Cores: 0-5 verde, 6-15, 16-30, 31-60 e 61 ou mais vermelho.",
    "Ajuda a montar a escala da equipe."]},
  canais:{t:"Volume por canal", o:"De onde vêm as conversas: WhatsApp ou Instagram.", c:["Coluna Conexão da planilha.", "Entram todas as conversas."]},
  canalW:{t:"WhatsApp por mês", o:"Conversas que chegaram pelo WhatsApp em cada mês.", c:["Conexão com \"whatsapp\" no nome; entram todas as conversas."]},
  canalI:{t:"Instagram por mês", o:"Conversas que chegaram pelo Instagram em cada mês.", c:["Conexão com \"instagram\" no nome; entram todas as conversas."]},
  canalRes:{t:"Resumo por canal", o:"Quantidade e participação de cada canal.", c:["Conversas do canal ÷ total × 100."]},

  /* ================= TEMPLATES E META ================= */
  custos:{t:"Mensagens trocadas e gasto", o:"Números do painel do WhatsApp Manager (Meta): mensagens, entregas e cobrança.", c:[
    "Lançados mês a mês em Configurações › Dados › WhatsApp (Meta).",
    "O gasto vem em dólar e é convertido para real pela cotação ao lado.",
    "Cobre só o WhatsApp (Instagram não entra)."]},
  "Mensagens recebidas":{o:"Mensagens que os clientes enviaram para a LAMIC.", c:["Número \"Mensagens recebidas\" do painel do WhatsApp."]},
  "Taxa de entrega":{o:"Quanto das mensagens enviadas chegou ao cliente.", c:["Entregues ÷ enviadas × 100, do painel do WhatsApp."]},
  "Enviadas por atendimento":{o:"Quantas mensagens, em média, a LAMIC envia por conversa.", c:["Mensagens enviadas (painel) ÷ todas as conversas do mesmo período.", "Cair é melhor: conversa mais objetiva e menor gasto.", () => "Meta: no máximo " + n(M().msgAt) + "."]},
  "Gasto aproximado":{o:"Quanto a Meta cobrou pelas mensagens do WhatsApp.", c:["Cobrança total aproximada do painel, em dólar, convertida pela cotação.", "Com mês parcial, a seta compara a média por dia."]},
  "Mensagens pagas":{o:"Mensagens que geram cobrança.", c:["**Marketing** = templates de campanha.", "**Serviço** = atendimento fora da janela gratuita de 24 h.", "As gratuitas não custam nada."]},
  msgEnvRec:{t:"Mensagens enviadas e recebidas", o:"Volume de mensagens trocadas em cada mês.", c:["Enviadas e recebidas do painel do WhatsApp.", "Verde = menos mensagens enviadas."]},
  gasto:{t:"Gasto aproximado por mês", o:"Cobrança da Meta em cada mês.", c:["Cobrança total aproximada do painel, na moeda escolhida (US$ ou R$ pela cotação)."]},
  msgPorAt:{t:"Mensagens enviadas por atendimento", o:"Mensagens enviadas ÷ conversas, mês a mês.", c:["Mensagens enviadas (painel) ÷ todas as conversas do mesmo período.", () => "Meta: no máximo " + n(M().msgAt) + "."]},
  msgPagas:{t:"Mensagens pagas", o:"Quantas mensagens foram cobradas, separadas por tipo.", c:["Azul = marketing (templates).", "Laranja = serviço (atendimento fora da janela gratuita)."]},
  quadroW:{t:"Quadro do painel do WhatsApp", o:"Todos os números lançados do painel, mês a mês.", c:["Meses escolhidos em azul.", "* = print que não cobre o mês inteiro: compare com cuidado."]},

  /* ================= TELA META (telão) ================= */
  metaTotal:{t:"Atendimentos no mês", o:"Quantas conversas chegaram no mês escolhido.", c:["Mesma conta do card Total de atendimentos: todas as conversas do mês.", "A barra mostra quanto do alvo do mês já foi feito.", () => M().atendMes ? "Alvo da equipe: " + n(M().atendMes) + " no mês." : "Alvo ainda não definido (Configurações › Metas)."]},
  metaRanking:{t:"Quem mais atendeu", o:"Ranking do mês por quantidade de atendimentos.", c:["Conversas com o nome da atendente, de qualquer fila (inclusive as puxadas da fila BOT).", "Empate: ordem alfabética.", () => M().atendInd ? "Alvo por atendente: " + n(M().atendInd) + " no mês." : ""]},
  /* ---------- Painel ---------- */
  cfgDados:{t:"Dados", o:"Onde o relatório de cada setor é alimentado.", c:"Planilhas: envie o export \"Relatório de atendimentos\" (.xlsx); o sistema lê, mostra o que muda e grava. Reenviar um mês substitui só os dias que o arquivo cobre. WhatsApp: números do painel da Meta. Metas: metas oficiais do setor e alvo da tela Meta. Usuários, permissões e backup ficam na área Gerais."},
  cfgGerais:{t:"Gerais", o:"O que vale para o sistema todo, e não para um setor só.", c:"Backup: baixar e restaurar a cópia dos dados. Usuários e permissões são os do Portal do Colaborador (Administração › Grupos e permissões, permissões do Canal do Cliente)."},
  mesesRel:{t:"Meses no relatório", o:"Os meses que já estão no banco.", c:"Atendimentos = todas as conversas do mês. BOT (Resultados) = fila BOT sem atendente (o BOT resolveu sozinho). Também o período coberto (\"incompleto\" quando não vai do dia 1 ao último dia) e se já há números do WhatsApp do mês. Em \"Ver linhas\", a coluna Classificação mostra como cada conversa foi lida: BOT (Resultados); com atendente: Concluído (tem motivo), Cliente parou de responder (sem motivo, mais de 2 h) ou Encerrado pelo cliente (sem motivo, até 2 h); sem atendente: Equipe não atendeu (mais de 2 h) ou Cliente encerrou (até 2 h). Use De – até para ver só alguns meses; a lista mostra 5 por página. Clique no título para ocultar ou mostrar."},
  wppRel:{t:"Meses registrados", o:"Os meses que já têm os números do painel do WhatsApp (Meta) lançados.", c:"Mostra o período do print, mensagens enviadas, recebidas e pagas, o custo em dólar e a cotação. \"Editar\" leva os números do mês de volta para o formulário acima. Use De – até para ver só alguns meses; a lista mostra 5 por página. Clique no título para ocultar ou mostrar."},
  /* ---------- Configurações ---------- */
  enviosRel:{t:"Planilhas enviadas", o:"Histórico de cada arquivo que entrou no sistema.", c:"Mostra o nome do arquivo, quando foi enviado, por quem e quantos protocolos tinha. Para ver as linhas que estão valendo, use \"Ver linhas\" na tabela de meses. Use De – até para filtrar pela data do envio; a lista mostra 5 por página. Clique no título para ocultar ou mostrar."},
  permsRel:{t:"Permissões", o:"O que cada nível pode fazer no sistema.", c:"Ligue ou desligue cada função para Atendente e Supervisora. Administrador sempre pode tudo. A mudança vale na hora para todos e também é conferida pelas regras do banco de dados."}
};
L.INFO = INFO;

const ICO = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.25"/><path d="M10 9v5"/><circle cx="10" cy="6.2" r=".6" class="pt"/></svg>';
L.info = (chave, extra) => {
  const i = INFO[chave]; if(!i) return "";
  return `<button type="button" class="info-i${extra ? " " + extra : ""}" data-ik="${L.esc(chave)}" aria-label="O que é: ${L.esc(i.t || chave)}">${ICO}</button>`;
};

/* balão */
let pop = null, dono = null, fixo = false;
function conteudo(chave){
  const i = INFO[chave]; if(!i) return "";
  // texto seguro + **negrito**; tópicos podem ser funções (metas e números do período) e somem quando voltam vazios
  const fmt = s => L.esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const val = x => typeof x === "function" ? x() : x;
  const c = val(i.c), itens = Array.isArray(c) ? c.map(val).filter(Boolean) : null;
  const calc = itens ? `<ul>${itens.map(x => `<li>${fmt(x)}</li>`).join("")}</ul>` : `<div>${fmt(c || "")}</div>`;
  return `<b class="ip-t">${L.esc(i.t || chave)}</b>${i.o ? `<div class="ip-b"><span>O que mostra</span><p>${fmt(i.o)}</p></div>` : ""}<div class="ip-b ip-c"><span>Como é calculado</span>${calc}</div>`;
}
function abrir(btn, prender){
  if(!pop){ pop = document.createElement("div"); pop.className = "info-pop"; pop.setAttribute("role","tooltip"); pop.id = "infoPop"; document.body.appendChild(pop); }
  pop.innerHTML = conteudo(btn.dataset.ik); pop.hidden = false; dono = btn; fixo = !!prender;
  btn.setAttribute("aria-describedby","infoPop"); btn.classList.add("on");
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  let x = r.left + r.width/2 - w/2, y = r.bottom + 8;
  x = Math.max(8, Math.min(x, innerWidth - w - 8));
  if(y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
  pop.style.left = x + "px"; pop.style.top = y + "px";
}
function fechar(){ if(pop) pop.hidden = true; if(dono){ dono.classList.remove("on"); dono.removeAttribute("aria-describedby"); } dono = null; fixo = false; }

function colocarBotoes(raiz){
  (raiz || document).querySelectorAll("[data-info]").forEach(el => {
    if(el.dataset.infoOk) return; el.dataset.infoOk = 1;
    const k = el.dataset.info; if(!INFO[k]) return;
    const tmp = document.createElement("span"); tmp.innerHTML = L.info(k); const b = tmp.firstChild;
    const painel = el.tagName === "H3" && el.closest(".panel");
    if(painel && !painel.querySelector(":scope > .info-i")){ b.classList.add("info-abs"); painel.appendChild(b); }
    else if(el.tagName === "H2" && el.closest(".head")) el.insertAdjacentElement("afterend", b);
    else el.appendChild(b); // resumo da tabela, títulos da tela Configurações
  });
}
L.colocarInfo = colocarBotoes;

document.addEventListener("click", e => {
  const b = e.target.closest(".info-i");
  if(b){ e.preventDefault(); e.stopPropagation(); if(dono === b && fixo) fechar(); else abrir(b, true); return; }
  if(pop && !pop.hidden && !e.target.closest(".info-pop")) fechar();
}, true);
const fino = matchMedia("(hover:hover) and (pointer:fine)");
document.addEventListener("mouseover", e => { if(!fino.matches || fixo) return; const b = e.target.closest(".info-i"); if(b && b !== dono) abrir(b, false); else if(!b && dono && !e.target.closest(".info-pop")) fechar(); });
document.addEventListener("keydown", e => { if(e.key === "Escape" && pop && !pop.hidden){ const d = dono; fechar(); if(d) d.focus(); } });
document.addEventListener("focusin", e => { const b = e.target.closest && e.target.closest(".info-i"); if(b && !fixo) abrir(b, false); });
addEventListener("scroll", () => { if(dono && !fixo) fechar(); }, {passive:true});
addEventListener("resize", fechar);
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => colocarBotoes()); else colocarBotoes();
})();
