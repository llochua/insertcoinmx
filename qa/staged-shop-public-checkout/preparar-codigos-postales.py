#!/usr/bin/env python3
"""Genera CSV local para importar en shop_live.postal_locations. No conecta a producción."""
import argparse
import csv
import re
import unicodedata
import zipfile
from pathlib import Path

def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def read_source(p):
    if zipfile.is_zipfile(p):
        with zipfile.ZipFile(p) as z:
            names = [n for n in z.namelist() if n.lower().endswith(".txt")]
            if len(names) != 1:
                raise ValueError("Se esperaba un único TXT nacional")
            return z.read(names[0])
    return p.read_bytes()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("catalogo", type=Path)
    parser.add_argument("salida", type=Path)
    args = parser.parse_args()
    raw = read_source(args.catalogo)
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin1")
    rows = {}
    for line in text.splitlines():
        p = line.split("|")
        if len(p) < 6 or not re.fullmatch(r"[0-9]{5}", p[0]):
            continue
        city, state = norm(p[3]), norm(p[4])
        if city and state:
            rows[(p[0], city, state)] = (p[3].strip(), p[4].strip())
    if len(rows) < 20000 or len({x[2] for x in rows}) != 32:
        raise ValueError("El catálogo no parece nacional o está incompleto")
    with args.salida.open("x", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(("postal_code", "municipality", "state", "municipality_name", "state_name"))
        w.writerows(k + rows[k] for k in sorted(rows))
    print(f"{len(rows)} tuplas; archivo local generado. No publicar el catálogo.")

if __name__ == "__main__":
    main()
