"""Prepara as camadas do Toril GIS para o atlas web não comercial."""
import argparse
import hashlib
from math import cos, radians
import json
from pathlib import Path
from zipfile import ZipFile

from shapely import affinity, line_merge, union_all
from shapely.geometry import Point, mapping, shape
from shapely.ops import substring

SNAPSHOT = "2026-12-13_3"
ORIGEM = "https://downloads.geospatial-grimoire.com/toril-gis/"
URL = f"{ORIGEM}packages/{SNAPSHOT}/toril-gis-geojson.zip"
SHA256 = "0aab875a06014027abfbed7ac756d2570b85ab5ce8182023c32c2aba2e6d4d32"
CAMADAS = {
    "coastlines_pg": ("terra", .009),
    "srf_nat_lakes_pg": ("lago", .003),
    "srf_nat_land_cover_pg": ("vegetacao", .008),
    "srf_nat_rivers_ln": ("rio", .004),
    "srf_civ_pathways_ln": ("estrada", .002),
    "srf_civ_populated_places_pt": ("cidade", 0),
    "srf_con_named_regions_pg": ("regiao", 0),
}
NOMES = {
    "Red Larch": ("larico-vermelho", "Larício Vermelho"),
    "Bargewright Inn": ("estalagem-bargewright", "Estalagem Bargewright"),
    "Goldenfields": ("campos-dourados", "Campos Dourados"),
    "Waterdeep": ("aguas-profundas", "Águas Profundas"),
    "Triboar": ("triboar", "Triboar"), "Westbridge": ("westbridge", "Westbridge"),
    "Yartar": ("yartar", "Yartar"), "Amphail": ("amphail", "Amphail"),
    "Elturel": ("elturel", "Elturel"), "Daggerford": ("daggerford", "Daggerford"),
    "Scornubel": ("scornubel", "Scornubel"), "Triel": ("triel", "Triel"),
    "Soubar": ("soubar", "Soubar"), "Rassalantar": ("rassalantar", "Rassalantar"),
    "Way Inn": ("way-inn", "Way Inn"), "The Way Inn": ("way-inn", "Way Inn"), "Boareskyr Bridge": ("ponte-boareskyr", "Ponte Boareskyr"),
    "Dragonspear Castle": ("regiao-dragonspear-castle", "Região de Dragonspear Castle"),
    "Airspur": ("airspur", "Airspur"), "Athkatla": ("athkatla", "Athkatla"),
}
TRADUCOES = {
    "Long Road": "Estrada Longa", "Cairn Road": "Estrada dos Marcos de Pedra",
    "Dessarin River": "Rio Dessarin", "Dessarin Valley": "Vale do Dessarin",
    "Sumber Hills": "Colinas Sumber", "Sword Coast": "Costa da Espada",
}
# Referências públicas citadas no prólogo. Homônimos não são associados por
# semelhança de nome: "The Winding River" não é o Winding Water de Boareskyr.
FEICOES_NOMEADAS = {
    ("rio", "River Dessarin"): ("rio-dessarin", "Rio Dessarin", ["River Dessarin", "Dessarin River"]),
    ("rio", "Chionthar River"): ("rio-chionthar", "Rio Chionthar", ["Chionthar River", "River Chionthar"]),
    ("estrada", "Long Road"): ("estrada-longa", "Estrada Longa", ["Long Road"]),
    ("estrada", "Cairn Road"): ("estrada-cairn", "Estrada Cairn", ["Cairn Road", "Estrada dos Marcos de Pedra"]),
    ("estrada", "Evermoor Way"): ("evermoor-way", "Evermoor Way", ["Evermoor Road"]),
    ("estrada", "Evermoor Road"): ("evermoor-way", "Evermoor Way", ["Evermoor Road"]),
    ("estrada", "Trade Way"): ("trade-way", "Trade Way", []),
}

def arredondar(x):
    return round(x, 6) if isinstance(x, float) else [arredondar(i) for i in x]

def feicao(geom, **prop):
    geometria = mapping(geom)
    return dict(type="Feature", geometry=dict(
        type=geometria["type"], coordinates=arredondar(geometria["coordinates"])), properties=prop)

def arquivo_json(destino, dados):
    destino.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

def enviar_camadas(zip_path, destino):
    saida, localidades, estradas, indice = [], {}, {}, []
    feicoes_nomeadas = {}
    with ZipFile(zip_path) as z:
        membro = {Path(n).stem: n for n in z.namelist() if n.endswith(".geojson")}
        for id_, (tipo, tolerancia) in CAMADAS.items():
            dados = json.loads(z.read(membro[id_]))
            for f in dados["features"]:
                p = f["properties"]
                if not f["geometry"] or p.get("is_visible") == False:
                    continue
                classe = p.get("feature_class") or ""
                if "Tunnel" in classe:
                    continue
                nome = p.get("name_en") or ""
                if nome == "unnamed":
                    nome = ""
                g = shape(f["geometry"])
                if g.is_empty:
                    continue
                if tolerancia:
                    g = g.simplify(tolerancia, preserve_topology=True)
                if tipo == "terra" and g.area < .00015:
                    continue
                importancia = p.get("feature_rank") or 5
                if tipo == "regiao":
                    if not nome:
                        continue
                    g = g.representative_point()
                id_local = ""
                if tipo == "cidade":
                    if not nome:
                        continue
                    g = g.geoms[0] if g.geom_type == "MultiPoint" else g
                    id_local, traducao = NOMES.get(nome, ("", nome))
                    ponto = arredondar(g.coords[0])
                    if id_local:
                        localidades[id_local] = ponto
                    indice.append(dict(nome=traducao, alias=nome, coordinates=ponto, tipo=classe, campanha=id_local))
                    nome = traducao
                if tipo == "estrada" and nome:
                    estradas.setdefault(nome, []).append(g)
                ref = FEICOES_NOMEADAS.get((tipo, nome))
                nome_mapa = TRADUCOES.get(nome, nome)
                atributos = {}
                if ref:
                    ident, nome_mapa, aliases = ref
                    atributos["ref"] = ident
                    feicoes_nomeadas.setdefault(ident, (nome_mapa, aliases, tipo, []))[3].append(g)
                saida.append(feicao(g, tipo=tipo, nome=nome_mapa, classe=classe, importancia=importancia, campanha=id_local, **atributos))
        # O relevo está nas regiões naturais, fora da camada de regiões nomeadas.
        # Importar apenas a feição pública usada na campanha, sem pontos de encontro.
        for f in json.loads(z.read(membro["srf_nat_land_regions_pg"]))["features"]:
            p = f["properties"]
            if p.get("name_en") != "Sumber Hills" or not f["geometry"] or p.get("is_visible") is False:
                continue
            g = shape(f["geometry"]).simplify(.006, preserve_topology=True)
            if g.is_empty:
                continue
            ident, nome = "colinas-sumber", TRADUCOES["Sumber Hills"]
            saida.append(feicao(g, tipo="relevo-regional", nome=nome, ref=ident))
            saida.append(feicao(g.representative_point(), tipo="rotulo-relevo", nome=nome))
            feicoes_nomeadas[ident] = (nome, ["Sumber Hills"], "relevo", [g])
        # Marcos deste itinerário, sem importar o catálogo de ruínas ou encontros.
        for f in json.loads(z.read(membro["srf_civ_important_sites_pt"]))["features"]:
            nome = f["properties"].get("name_en")
            if nome not in ("Boareskyr Bridge", "Dragonspear Castle", "Way Inn", "The Way Inn") or not f["geometry"]:
                continue
            g = shape(f["geometry"])
            if g.is_empty:
                continue
            g = g.geoms[0] if g.geom_type == "MultiPoint" else g
            id_local, traducao = NOMES[nome]
            if id_local not in localidades:
                localidades[id_local] = arredondar(g.coords[0])
                indice.append(dict(nome=traducao, alias=nome, coordinates=localidades[id_local], tipo="Marco", campanha=id_local))
    # Na transição de detalhe, a planta substitui a geometria regional no
    # entorno imediato da âncora. Não ligar extremidades incompatíveis.
    x, y = localidades["larico-vermelho"]
    recorte = affinity.scale(Point(x, y).buffer(.0075), xfact=1 / cos(radians(y)), yfact=1, origin=(x, y))
    limpas = []
    aproximacoes = {}
    for f in saida:
        props = f["properties"]
        if props["tipo"] != "estrada":
            limpas.append(f)
            continue
        g = shape(f["geometry"])
        if not g.intersects(recorte):
            limpas.append(f)
            continue
        for parte, tipo in [(g.difference(recorte), "estrada"), (g.intersection(recorte), "aproximacao")]:
            sub = parte.geoms if hasattr(parte, "geoms") else [parte]
            for l in sub:
                if l.geom_type != "LineString" or l.is_empty:
                    continue
                limpas.append(feicao(l, **{**props, "tipo": tipo}))
                if tipo != "aproximacao":
                    continue
                nome = props["nome"]
                if nome not in ("Estrada Longa", "Estrada Cairn", "Kheldell Path", "Larch Path"):
                    continue
                # Usar as pontas do recorte para que o encaixe bata com a
                # geometria continental publicada em superficie.geojson.
                r = list(l.coords)
                for ponta, interior in [(r[0], r[1]), (r[-1], r[-2])]:
                    if recorte.boundary.distance(Point(ponta)) >= .000002:
                        continue
                    lado = ("norte" if ponta[1] > y else "sul") if nome == "Estrada Longa" else {
                        "Estrada Cairn":"leste", "Kheldell Path":"oeste", "Larch Path":"nordeste",
                    }[nome]
                    aproximacoes[lado] = dict(borda=arredondar(ponta), rumo=arredondar(interior))
    saida = limpas
    pontos_de_rota = {**localidades}
    # A passagem pela região não equivale a uma visita ao castelo.
    # O ponto de referência é o entroncamento publicado com a Trade Way.
    if estradas.get("Trade Way") and estradas.get("Dragonspear Castle Approach"):
        intersecao = union_all(estradas["Trade Way"]).intersection(union_all(estradas["Dragonspear Castle Approach"]))
        pontos = [intersecao] if intersecao.geom_type == "Point" else list(getattr(intersecao, "geoms", []))
        pontos = [p for p in pontos if p.geom_type == "Point" and not p.is_empty]
        if pontos:
            ref = Point(localidades["regiao-dragonspear-castle"])
            pontos_de_rota["regiao-dragonspear-castle"] = arredondar(min(pontos,key=lambda p:p.distance(ref)).coords[0])
    # O registro situa a parada em Fort Tamal na área da ponte, não em uma coordenada de alojamento.
    pontos_de_rota["fort-tamal"] = localidades["ponte-boareskyr"]
    vias = {}
    for orig, fim, nomes_estrada in [
        ("triboar", "westbridge", ["Long Road"]),
        ("westbridge", "larico-vermelho", ["Long Road"]),
        ("amphail", "larico-vermelho", ["Long Road"]),
        ("estalagem-bargewright", "larico-vermelho", ["Cairn Road", "Dessarin Road"]),
        ("yartar", "triboar", ["Evermoor Way", "Evermoor Road"]),
        ("scornubel", "triel", ["Trade Way"]),
        ("triel", "soubar", ["Trade Way"]),
        ("soubar", "fort-tamal", ["Trade Way"]),
        ("regiao-dragonspear-castle", "way-inn", ["Trade Way"]),
        ("way-inn", "daggerford", ["Trade Way"]),
        ("daggerford", "aguas-profundas", ["Trade Way"]),
        ("aguas-profundas", "rassalantar", ["Long Road"]),
        ("rassalantar", "amphail", ["Long Road"]),
    ]:
        if orig not in pontos_de_rota or fim not in pontos_de_rota:
            continue
        if orig == "regiao-dragonspear-castle" and pontos_de_rota[orig] == localidades[orig]:
            continue
        a, b = Point(pontos_de_rota[orig]), Point(pontos_de_rota[fim])
        for nome in nomes_estrada:
            caminhos = estradas.get(nome)
            if not caminhos:
                continue
            u = line_merge(union_all(caminhos))
            partes = [u] if u.geom_type == "LineString" else u.geoms
            aptos = [l for l in partes if l.distance(a) <= .018 and l.distance(b) <= .018]
            if not aptos:
                continue
            linha = min(aptos, key=lambda l: l.distance(a) + l.distance(b))
            sub = substring(linha, linha.project(a), linha.project(b))
            if sub.geom_type == "LineString":
                vias[f"{orig}/{fim}"] = arredondar(sub.coords)
                break
    destino.mkdir(parents=True, exist_ok=True)
    arquivo_json(destino/"superficie.geojson", dict(type="FeatureCollection", features=saida))
    arquivo_json(destino/"indice.json", dict(snapshot=SNAPSHOT, localidades=localidades, pontos_de_rota={k:v for k,v in pontos_de_rota.items() if localidades.get(k)!=v}, lugares=indice, vias=vias, aproximacoes=aproximacoes, feicoes=[
        dict(id=ident, nome=nome, aliases=aliases, tipo=tipo, limites=arredondar(union_all(geometrias).bounds))
        for ident, (nome, aliases, tipo, geometrias) in sorted(feicoes_nomeadas.items())
    ]))
    print(f"{len(saida)} feições; {len(indice)} lugares; vias: {', '.join(vias)}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pacote", type=Path, help=f"Arquivo publicado em {URL}")
    parser.add_argument("--destino", type=Path, default=Path(__file__).resolve().parents[1] / "geografia/toril")
    args = parser.parse_args()
    if hashlib.sha256(args.pacote.read_bytes()).hexdigest() != SHA256:
        parser.error("o arquivo não corresponde ao manifesto da versão fixada")
    enviar_camadas(args.pacote, args.destino)
