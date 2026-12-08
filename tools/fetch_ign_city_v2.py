"""
Extracteur IGN BD TOPO (WFS data.geopf.fr, BBOX en ordre lon,lat) pour la V2.
Écrit uniquement dans public/data_v2/city/ sans modifier public/data/ de la V1.
"""
import json
import urllib.parse
import urllib.request
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parents[1] / "public" / "data_v2" / "city"
# Emprise élargie Sanguinet / Nord du lac (lon_min, lat_min, lon_max, lat_max)
BBOX_LON_LAT = "-1.19,44.43,-1.05,44.54"


def fetch_wfs_count(type_name: str) -> dict:
    params = urllib.parse.urlencode({
        "SERVICE": "WFS",
        "VERSION": "2.0.0",
        "REQUEST": "GetFeature",
        "TYPENAMES": type_name,
        "OUTPUTFORMAT": "application/json",
        "SRSNAME": "EPSG:4326",
        "BBOX": f"{BBOX_LON_LAT},EPSG:4326",
        "COUNT": "2000",
    })
    url = f"https://data.geopf.fr/wfs/ows?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Sanguinet3D-V2/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    summary = {"bbox_lon_lat": BBOX_LON_LAT, "layers": {}}
    for layer in ("BDTOPO_V3:batiment", "BDTOPO_V3:zone_de_vegetation", "BDTOPO_V3:troncon_de_route"):
        try:
            fc = fetch_wfs_count(layer)
            feats = fc.get("features", [])
            out_file = OUT_DIR / f"{layer.split(':')[1]}.geojson"
            out_file.write_text(json.dumps(fc), encoding="utf-8")
            summary["layers"][layer] = len(feats)
            print(f"[OK] {layer}: {len(feats)} entités -> {out_file}")
        except Exception as exc:
            summary["layers"][layer] = f"error: {exc}"
            print(f"[WARN] {layer}: {exc}")

    (OUT_DIR / "manifest.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
