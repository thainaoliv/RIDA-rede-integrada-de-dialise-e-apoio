"""Monta site-para-hostgator.zip com o conteúdo de site/.

Em cada publicação, todos os endereços de CSS e JavaScript ganham ?v=<data e hora>,
nas páginas e dentro dos scripts. Para o navegador, é um arquivo novo: ele não usa
uma cópia antiga guardada (cache). O mesmo arquivo recebe sempre o mesmo endereço,
para não ser carregado duas vezes.

Uso, na pasta do projeto:  python python/publicar.py
"""
import pathlib
import re
import time
import zipfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SITE = RAIZ / "site"
SAIDA = RAIZ / "site-para-hostgator.zip"

# Páginas: src="js/x.js" e href="css/x.css" (a pasta vendor/ não muda e fica de fora)
NA_PAGINA = re.compile(r'((?:src|href)=")((?:js|css)/[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"')
# Scripts: from "./x.js" e import("./x.js")
NO_SCRIPT = re.compile(r'((?:from\s+|import\s*\(\s*)")(\./[^"?]+\.js)(?:\?v=[^"]*)?"')


def com_versao(texto: str, sufixo: str, regra: re.Pattern) -> str:
    return regra.sub(lambda m: f'{m.group(1)}{m.group(2)}?v={sufixo}"', texto)


def guardar(z: zipfile.ZipFile, nome: str, conteudo: bytes, data: tuple) -> None:
    # Permissão 644: o dono lê e escreve, os outros só leem. O servidor web da
    # HostGator lê como outro usuário; com 600 ele não consegue e responde 403.
    info = zipfile.ZipInfo(nome, date_time=data)
    info.external_attr = 0o100644 << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    z.writestr(info, conteudo)


def main() -> None:
    versao = time.strftime("%Y%m%d%H%M")
    # Todos os arquivos com a hora desta montagem. O servidor diz ao navegador se a página
    # mudou pela data do arquivo; com a data antiga da edição, ele respondia "não mudou" e o
    # navegador ficava com a página velha, que chamava os scripts velhos.
    agora = time.localtime()[:6]
    with zipfile.ZipFile(SAIDA, "w", zipfile.ZIP_DEFLATED) as z:
        for arquivo in sorted(SITE.rglob("*")):
            if not arquivo.is_file():
                continue
            nome = arquivo.relative_to(SITE).as_posix()  # barra normal, como a HostGator espera
            if arquivo.suffix == ".html":
                conteudo = com_versao(arquivo.read_text(encoding="utf-8"), versao, NA_PAGINA).encode("utf-8")
            elif arquivo.suffix == ".js" and nome.startswith("js/"):
                conteudo = com_versao(arquivo.read_text(encoding="utf-8"), versao, NO_SCRIPT).encode("utf-8")
            else:
                conteudo = arquivo.read_bytes()
            guardar(z, nome, conteudo, agora)
    print(f"{SAIDA.name}: {len(zipfile.ZipFile(SAIDA).namelist())} arquivos, versão {versao}")


if __name__ == "__main__":
    main()
