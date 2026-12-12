"""Fetch and compact the complete StatsCan monthly movement table. No API key."""
import csv
from datetime import datetime, timezone
from io import BytesIO, TextIOWrapper
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "web/airport-traffic/data"
SOURCE = "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2310029601"
DOWNLOAD = "https://www150.statcan.gc.ca/n1/tbl/csv/23100296-eng.zip"
FIELDS = ("Total, itinerant and local movements", "Itinerant movements", "Local movements")
MAX_ARCHIVE = 12_000_000


def read_rows(rows, stamp):
    meta = {}
    data = {}
    periods = set()
    for r in rows:
        field = r["Class of operation"]
        name = " ".join(r["Airports"].split())
        if field not in FIELDS or name.startswith("Total,"):
            continue
        period = r["REF_DATE"]
        slot = FIELDS.index(field)
        if (r["UOM"] != "Number" or r["SCALAR_FACTOR"] != "units"
                or not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", period) or period > stamp[:7]
                or not re.fullmatch(r"v\d+", r["VECTOR"])
                or not re.fullmatch(r"1\.\d+\." + str(slot+1), r["COORDINATE"])
                or not name or len(name) > 180):
            raise ValueError("Unrecognized airport, month or unit")
        key = r["COORDINATE"].split(".")[1]
        periods.add(period)
        entry = meta.setdefault(key, dict(id=key, name=name, vectors=[None]*len(FIELDS)))
        if entry["name"] != name or entry["vectors"][slot] not in (None, r["VECTOR"]):
            raise ValueError("Airport identity changed within the table")
        entry["vectors"][slot] = r["VECTOR"]
        point = data.setdefault((key, period), {})
        if slot in point:
            raise ValueError("Duplicate monthly measurement")
        if r["STATUS"] in ("..", "...", "x", "F") and not r["VALUE"]:
            point[slot] = None
        elif r["STATUS"] == "" and r["VALUE"].isdigit():
            point[slot] = int(r["VALUE"])
        else:
            raise ValueError("Unexpected value or quality marker")
    months = sorted(periods)
    dates = [int(p[:4])*12+int(p[-2:]) for p in months]
    if not dates or dates[-1]-dates[0]+1 != len(dates):
        raise ValueError("Incomplete month coverage")
    airports = sorted(meta.values(), key=lambda a:a["name"])
    for airport in airports:
        if not all(airport["vectors"]):
            raise ValueError("Missing source vectors")
        values = []
        for month in months:
            point = data.get((airport["id"], month), {})
            if point and len(point) != len(FIELDS):
                raise ValueError("Partial monthly row")
            total, itinerant, local = (point.get(i) for i in range(3))
            if None not in (total, itinerant, local) and total != itinerant+local:
                raise ValueError("Movement counts do not reconcile")
            values.append([total, itinerant, local])
        airport["values"] = values
    return dict(source=SOURCE, download=DOWNLOAD, checked_at=stamp,
                months=months, airports=airports)


def parse(raw, stamp):
    with ZipFile(BytesIO(raw)) as archive:
        info = archive.getinfo("23100296.csv")
        if info.file_size > 100_000_000:
            raise ValueError("Unexpected data size")
        with archive.open(info) as csv_file:
            rows = csv.DictReader(TextIOWrapper(csv_file, encoding="utf-8-sig", newline=""))
            return read_rows(rows, stamp)


def validate(result, previous):
    airports = result["airports"]
    months = result["months"]
    if len(airports) < 100 or not months or months[0] != "2019-01":
        raise ValueError("Unexpected data coverage")
    reporting = sum(a["values"][-1][0] is not None for a in airports)
    if reporting < 90:
        raise ValueError("Too few current reports")
    if previous:
        current_ids = {a["id"] for a in airports}
        if months[:len(previous["months"])] != previous["months"] or any(
                a["id"] not in current_ids for a in previous["airports"]):
            raise ValueError("Source would remove airports or time periods")
    return dict(checked_at=result["checked_at"], first=months[0], latest=months[-1],
                airports=len(airports), reporting=reporting, source=SOURCE)


def main():
    request = Request(DOWNLOAD, headers={"User-Agent":"PlaneHere/1.0 (+https://coolcode.ca/planehere/)"})
    with urlopen(request, timeout=75) as response:
        raw = response.read(MAX_ARCHIVE+1)
    if len(raw) > MAX_ARCHIVE:
        raise ValueError("Unexpected archive size")
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    result = parse(raw, stamp)
    path = OUTPUT / "traffic.json"
    status = validate(result, json.loads(path.read_text()) if path.exists() else None)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, value in (("traffic",result),("status",status)):
        draft = OUTPUT / (name+".tmp")
        draft.write_text(json.dumps(value, ensure_ascii=False, separators=(",",":"))+"\n",encoding="utf-8")
        draft.replace(OUTPUT / (name+".json"))
    print(status)


if __name__ == "__main__":
    main()
