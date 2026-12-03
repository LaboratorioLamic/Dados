"""Gera dados/dados_atendimento.json direto de uma pasta de planilhas (.xlsx), sem usar o navegador.
Mesmas regras do js/leitura.js. Precisa de: pip install openpyxl
Uso: python ferramentas/xlsx_para_json.py <pasta_com_xlsx> [mensagens_whatsapp.csv] [saida.json]
Protocolo repetido em mais de um arquivo: vale o do último arquivo em ordem alfabética.
"""
import sys, os, re, glob, csv, json, datetime, warnings
warnings.filterwarnings("ignore")
from openpyxl import load_workbook
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def mins(s):
    m = re.match(r"\s*(\d+)\s*d,\s*(\d+)\s*hrs?\s*e\s*(\d+)\s*m", str(s or ""))
    return int(m[1]) * 1440 + int(m[2]) * 60 + int(m[3]) if m else None
def data(s):
    if isinstance(s, datetime.datetime): return s
    try: return datetime.datetime.strptime(str(s).strip(), "%d/%m/%Y %H:%M")
    except ValueError: return None
def nome(u):
    if u is None or str(u).strip() == "": return None
    u = str(u).strip()
    if u.upper() in ("TI",) or "LABORAT" in u.upper(): return "Sistema / TI"
    return " ".join(p.capitalize() for p in u.split())
def fila(f):
    if f is None or str(f).strip() == "": return "Não escolheu opção"
    return re.sub(r"[^\w\sÀ-ÿ,+./-]", "", str(f)).strip().rstrip(".").strip()
def canal(c):
    c = str(c or "")
    return "Instagram" if "instagram" in c.lower() else "WhatsApp" if "whatsapp" in c.lower() else (c or "Outro")

def ler(pasta):
    regs, fontes = {}, {}
    for f in sorted(glob.glob(os.path.join(pasta, "*.xlsx"))):
        ws = load_workbook(f, read_only=True, data_only=True).worksheets[0]
        it = ws.iter_rows(values_only=True); cab = [str(c).strip() if c else "" for c in next(it)]
        ix = {}
        for i, c in enumerate(cab): ix.setdefault(c, i)
        n = 0
        for r in it:
            if not r or len(r) <= ix["Protocolo"] or not r[ix["Protocolo"]]: continue
            g = lambda k: r[ix[k]] if k in ix and ix[k] < len(r) else None
            ab = data(g("Data Abertura"))
            if not ab: continue
            av = g("Avaliação"); av = int(float(av)) if isinstance(av, (int, float)) or (isinstance(av, str) and av.strip().isdigit()) else None
            mo = g("Motivo de conclusão")
            regs[str(g("Protocolo")).strip()] = [ab.strftime("%Y-%m-%d"), ab.hour, nome(g("Usuário")), fila(g("Fila")), canal(g("Conexão")),
                str(g("Status") or "").strip(), av, mins(g("Tempo Atendimento")), str(mo).strip() if mo else None]
            n += 1
        fontes[os.path.basename(f)] = n
    return regs, fontes

def compactar(regs):
    dic = {k: [] for k in ("atendente", "fila", "canal", "status", "motivo")}; pos = {k: {} for k in dic}
    def idx(k, v):
        if v is None: return -1
        if v not in pos[k]: pos[k][v] = len(dic[k]); dic[k].append(v)
        return pos[k][v]
    arr = sorted(regs.items(), key=lambda kv: (kv[1][0], kv[1][1]))
    return {"campos": ["data", "hora", "atendente", "fila", "canal", "status", "avaliacao", "tempo_min", "motivo", "protocolo"], "dic": dic,
            "linhas": [[r[0], r[1], idx("atendente", r[2]), idx("fila", r[3]), idx("canal", r[4]), idx("status", r[5]), r[6], r[7], idx("motivo", r[8]), p] for p, r in arr]}

def mensagens(csvp):
    out = []
    if not csvp or not os.path.exists(csvp): return out
    for r in csv.DictReader(open(csvp, encoding="utf-8"), delimiter=";"):
        n = lambda k: float(str(r[k]).replace(",", ".")) if r.get(k) not in (None, "") else None
        out.append(dict(mes=r["mes"], inicio=r["inicio"], fim=r["fim"], enviadas=n("mensagens_enviadas"), entregues=n("mensagens_entregues"),
            recebidas=n("mensagens_recebidas"), pagas=n("mensagens_pagas"), usd=n("custo_usd"), cotacao=n("cotacao_brl"),
            marketing=n("entregues_marketing"), servico=n("entregues_servico"), gratuitas=n("mensagens_gratuitas"),
            pagMkt=n("pagas_marketing"), pagSrv=n("pagas_servico"), usdMkt=n("custo_marketing_usd"), usdSrv=n("custo_servico_usd"), fonte=r.get("fonte")))
    return out

if __name__ == "__main__":
    pasta = sys.argv[1]
    csvp = sys.argv[2] if len(sys.argv) > 2 else None
    saida = sys.argv[3] if len(sys.argv) > 3 else os.path.join(RAIZ, "dados", "dados_atendimento.json")
    regs, fontes = ler(pasta)
    d = compactar(regs)
    d.update(gerado_em=datetime.date.today().isoformat(), fontes=fontes, mensagens=mensagens(csvp),
             metas={"nota": 4.75, "taxa": 20, "tma": 90, "semAt": 10, "msgAt": 10})
    json.dump(d, open(saida, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("protocolos:", len(regs), "| arquivos:", fontes, "| salvo em", saida)
