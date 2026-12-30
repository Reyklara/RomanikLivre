"""Gera dados-offline.js: uma cópia de todos os arquivos .json do app dentro de um arquivo .js.

Por quê: abrindo o index.html com dois cliques (endereço file://), o navegador bloqueia o
fetch() dos arquivos .json. Um <script src="..."> continua funcionando, então o app lê os
dados daqui quando está em file://. Com servidor (http://), o app continua usando os .json.

Rode de novo SEMPRE que mudar algum arquivo em dados/ ou conteudo/:
    python gerar_offline.py
"""
import json
from pathlib import Path

PASTA = Path(__file__).resolve().parent
ARQUIVOS = sorted(PASTA.glob("dados/*.json")) + sorted(PASTA.glob("conteudo/*.json"))

dados = {}
for arquivo in ARQUIVOS:
    caminho = arquivo.relative_to(PASTA).as_posix()  # ex.: "dados/lang.json"
    dados[caminho] = json.loads(arquivo.read_text(encoding="utf-8"))

saida = PASTA / "dados-offline.js"
saida.write_text(
    "// Gerado por gerar_offline.py. Não edite à mão: edite os .json e rode o script de novo.\n"
    "window.ROMANIK_OFFLINE = " + json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + ";\n",
    encoding="utf-8",
)
print(f"{saida.name}: {len(dados)} arquivos, {saida.stat().st_size // 1024} KB")
for caminho in dados:
    print("  -", caminho)
