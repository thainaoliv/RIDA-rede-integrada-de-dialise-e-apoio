"""Mede quantos dos 12 avisos a IA leu certo (ESPECIFICACAO 6).

Uso:
  python python/medir_ia.py          compara site/dados/leituras-gravadas.json com o gabarito
  python python/medir_ia.py --ler    pede à IA a leitura dos avisos que faltam, grava o arquivo e compara
  python python/medir_ia.py --ler --tudo   lê de novo os 12, mesmo os que já foram lidos

Com --ler, a chave da IA vem da variável GEMINI_API_KEY ou é pedida na hora, sem aparecer
na tela. Ela nunca é gravada em arquivo. Só o texto de cada aviso vai para a IA, com as
mesmas instruções que site/api/aviso.php usa (site/dados/pedido-ia.json).
"""
import getpass
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "site" / "dados"
GRAVADAS = DADOS / "leituras-gravadas.json"
ENDERECO = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"
RISCOS = ("agua", "energia", "chuva", "estrada", "nenhum")
DIAS = ("segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo")
LIMITE_DO_SITE = 15  # segundos que site/api/aviso.php espera
ESPERA = 60          # segundos que este script espera: aqui só importa obter leituras reais
TENTATIVAS = 3       # quando a IA está cheia (503, 429) ou demora


def ler_json(arquivo):
    return json.loads(arquivo.read_text(encoding="utf-8"))


def problema(leitura, texto, cidades):
    """Mesma conferência de site/api/leitura.php. Devolve o motivo da recusa ou None."""
    if not isinstance(leitura, dict):
        return "a resposta não é um objeto JSON"
    risco = leitura.get("risco")
    if risco not in RISCOS:
        return "risco fora da lista"
    if risco != "nenhum":
        lidas = leitura.get("cidades")
        if not isinstance(lidas, list) or not lidas:
            return "nenhuma cidade da rede"
        fora = [c for c in lidas if c not in cidades]
        if fora:
            return f"cidade fora da rede: {fora[0]}"
        if leitura.get("inicio") is None:
            return "falta o início"
        for campo in ("inicio", "fim"):
            m = leitura.get(campo)
            if m is None:
                continue
            if not isinstance(m, dict) or m.get("dia") not in DIAS:
                return f"dia da semana inválido em {campo}"
            hora = m.get("hora")
            if isinstance(hora, bool) or not isinstance(hora, (int, float)) or not 0 <= hora <= 24:
                return f"hora fora de 0 a 24 em {campo}"
    trechos = leitura.get("trechos")
    if not isinstance(trechos, list) or not 1 <= len(trechos) <= 4:
        return "são precisos de 1 a 4 trechos"
    for t in trechos:
        if not isinstance(t, str) or not t.strip() or t.strip() not in texto:
            return f"trecho que não está no texto do aviso: {str(t)[:40]}"
    return None


def momento(m):
    return None if m is None else (m["dia"], float(m["hora"]))


def comparar(leitura, gabarito):
    """Diz, campo por campo, se a leitura bate com o gabarito. Trechos não entram: não têm gabarito."""
    nenhum = leitura["risco"] == "nenhum"
    return {
        "risco": leitura["risco"] == gabarito["risco"],
        "cidades": sorted([] if nenhum else leitura["cidades"]) == sorted(gabarito["cidades"]),
        "inicio": (None if nenhum else momento(leitura["inicio"])) == momento(gabarito["inicio"]),
        "fim": (None if nenhum else momento(leitura.get("fim"))) == momento(gabarito["fim"]),
    }


def perguntar(texto, pedido, cidades, chave, modelo):
    corpo = {
        "systemInstruction": {"parts": [{"text": pedido["instrucoes"].replace("{cidades}", ", ".join(cidades))}]},
        "contents": [{"role": "user", "parts": [{"text": texto}]}],
        "generationConfig": {
            "temperature": 0,
            "responseMimeType": "application/json",
            "responseJsonSchema": pedido["esquema"],
        },
    }
    req = urllib.request.Request(
        ENDERECO.format(modelo),
        data=json.dumps(corpo, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": chave},
    )
    with urllib.request.urlopen(req, timeout=ESPERA) as r:
        dados = json.load(r)
    partes = dados["candidates"][0]["content"]["parts"]
    return json.loads("".join(p["text"] for p in partes if "text" in p and not p.get("thought")))


def detalhe_do_erro(e):
    try:
        return json.load(e)["error"]["message"]
    except Exception:
        return ""


def ler_um(aviso, pedido, cidades, chave, modelo):
    """Tenta até TENTATIVAS vezes. Devolve (leitura, segundos) ou (None, motivo)."""
    motivo = ""
    for tentativa in range(1, TENTATIVAS + 1):
        if tentativa > 1:
            print(f"   {motivo[:70]}. Tentando de novo em {10 * (tentativa - 1)} s...", flush=True)
            time.sleep(10 * (tentativa - 1))
        inicio = time.monotonic()
        try:
            leitura = perguntar(aviso["texto"], pedido, cidades, chave, modelo)
            return leitura, round(time.monotonic() - inicio, 1)
        except urllib.error.HTTPError as e:
            detalhe = detalhe_do_erro(e)
            if e.code in (401, 403) or (e.code == 400 and "API key" in detalhe):
                sys.exit("A chave foi recusada pela IA. Nada foi gravado.")
            motivo = f"erro {e.code}: {detalhe[:200]}"
            if e.code not in (429, 500, 503, 504):
                break  # erro no pedido: tentar de novo não adianta
        except Exception as e:  # sem conexão, demora, resposta que não é JSON
            motivo = f"{type(e).__name__}: {str(e)[:200]}"
    return None, motivo


def ler_todos(avisos, cidades, tudo):
    pedido = ler_json(DADOS / "pedido-ia.json")
    modelo = pedido["modelo"]
    antes = ler_json(GRAVADAS) if GRAVADAS.exists() else {}
    # Guarda o que já foi lido com o mesmo modelo; o resto é pedido de novo.
    leituras = {} if tudo or antes.get("modelo") != modelo else dict(antes.get("leituras", {}))
    tempos = {k: v for k, v in antes.get("tempos", {}).items() if k in leituras}
    faltam = [a for a in avisos if a["id"] not in leituras]
    if not faltam:
        print("Todos os avisos já foram lidos. Para ler de novo: --ler --tudo\n")
        return
    chave = os.environ.get("GEMINI_API_KEY") or getpass.getpass("Cole a chave da IA (não aparece na tela) e aperte Enter: ")
    chave = chave.strip()
    if not chave:
        sys.exit("Sem chave, não dá para ler. Nada foi gravado.")
    print(f"Faltam {len(faltam)} de {len(avisos)} avisos.")
    falhas = {}
    for a in faltam:
        print(f"Lendo {a['id']}...", flush=True)
        leitura, resultado = ler_um(a, pedido, cidades, chave, modelo)
        if leitura is None:
            falhas[a["id"]] = resultado
        else:
            leituras[a["id"]], tempos[a["id"]] = leitura, resultado
        time.sleep(4)  # espaço entre os pedidos, para não passar do limite do plano gratuito
    if not leituras:
        sys.exit("A IA não leu nenhum aviso. Nada foi gravado. Motivos:\n" + "\n".join(f"  {k}: {v}" for k, v in falhas.items()))
    ordem = [a["id"] for a in avisos]
    GRAVADAS.write_text(json.dumps({
        "sobre": "Plano B da tela Avisos. Leituras reais da IA, feitas por python/medir_ia.py --ler. Não editar à mão.",
        "modelo": modelo,
        "lidas_em": date.today().isoformat(),
        "leituras": {k: leituras[k] for k in ordem if k in leituras},
        "tempos": {k: tempos[k] for k in ordem if k in tempos},
        "falhas": falhas,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nGravado em {GRAVADAS.relative_to(RAIZ)}.\n")


def medir(avisos, cidades):
    if not GRAVADAS.exists():
        sys.exit("Ainda não há leituras gravadas. Rode: python python/medir_ia.py --ler")
    g = ler_json(GRAVADAS)
    print(f"Modelo: {g['modelo']}. Lido em {g['lidas_em']}.\n")
    certos, campos = 0, {"risco": 0, "cidades": 0, "inicio": 0, "fim": 0}
    for a in avisos:
        leitura = g["leituras"].get(a["id"])
        if leitura is None:
            print(f"{a['id']}  sem leitura ({g.get('falhas', {}).get(a['id'], 'não lido')})")
            continue
        motivo = problema(leitura, a["texto"], cidades)
        if motivo:
            print(f"{a['id']}  recusada na conferência: {motivo}")
            continue
        r = comparar(leitura, a["gabarito"])
        for k, ok in r.items():
            campos[k] += ok
        tudo = all(r.values())
        certos += tudo
        erros = ", ".join(k for k, ok in r.items() if not ok)
        tempo = g.get("tempos", {}).get(a["id"])
        print(f"{a['id']}  {'certo' if tudo else 'errado em: ' + erros}" + (f"  ({tempo} s)" if tempo is not None else ""))
    n = len(avisos)
    print(f"\nAvisos lidos certos (risco, cidades, início e fim): {certos} de {n}")
    print("Por campo: " + ", ".join(f"{k} {v} de {n}" for k, v in campos.items()))
    tempos = g.get("tempos", {}).values()
    if tempos:
        print(f"Responderam em até {LIMITE_DO_SITE} s (o limite do site): {sum(t <= LIMITE_DO_SITE for t in tempos)} de {len(tempos)} leituras com tempo anotado")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    avisos = ler_json(DADOS / "avisos.json")
    cidades = sorted({c["cidade"] for c in ler_json(DADOS / "rede.json")["clinicas"]})
    if "--ler" in sys.argv:
        ler_todos(avisos, cidades, "--tudo" in sys.argv)
    medir(avisos, cidades)
