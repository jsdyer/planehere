"""Build a mark-to-make/model index from Transport Canada's aircraft table."""
import csv
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.request import urlopen
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
SOURCE="https://wwwapps.tc.gc.ca/Saf-Sec-Sur/2/CCARCS-RIACC/download/ccarcsdb.zip"
BASIS="CAR Standard 507.02, 507.03 - Type Certificate"


def select(stream):
    records={}
    count=0
    declared=None
    for row in csv.reader(stream):
        if not row:
            continue
        if len(row)==1 and (trailer:=re.fullmatch(r"(\d+) rows selected\.",row[0].strip())):
            declared=int(trailer[1])
            continue
        if len(row)!=47 or declared is not None:
            raise ValueError("Review changed CCAR aircraft layout")
        count+=1
        mark,make,model=row[0],row[3].strip(),row[4].strip()
        if row[8].strip()!=BASIS or row[38].strip()!="Registered" or not re.fullmatch(r"[FGI][A-Z]{3}",mark):
            continue
        if mark in records or not make or not model:
            raise ValueError("Missing or duplicate type-certified aircraft identity")
        records[mark]=[make,model]
    if count!=declared or not records:
        raise ValueError("Incomplete CCAR export")
    return count,dict(sorted(records.items()))


def save(path,raw):
    with NamedTemporaryFile(dir=path.parent,delete=False) as fp:
        fp.write(raw)
    Path(fp.name).replace(path)


def refresh():
    with urlopen(SOURCE,timeout=90) as response:
        zipdate=parsedate_to_datetime(response.headers["Last-Modified"]).astimezone(timezone.utc)
        with ZipFile(io.BytesIO(response.read())) as archive:
            layout=archive.read("carslayout.txt").decode("latin-1").splitlines()
            for at,field in [(1,"MARK"),(4,"COMMON_NAME"),(5,"MODEL_NAME"),(9,"BASIS_FOR_REGISTRATION"),(39,"REGISTRATION_AUTH_STATUS_E")]:
                if layout[at].split()[1]!=field:raise ValueError("Review changed CCAR field mapping")
            with archive.open("carscurr.txt") as raw:
                count,records=select(io.TextIOWrapper(raw,encoding="latin-1",newline=""))
    body=gzip.compress(json.dumps(records,separators=(",",":"),ensure_ascii=False).encode(),mtime=0)
    target=ROOT/"web/registration/data"
    stamp=lambda d:d.isoformat(timespec="seconds").replace("+00:00","Z")
    status={"checked_at":stamp(datetime.now(timezone.utc)),"source_modified_at":stamp(zipdate),"aircraft_rows":count,
            "records":len(records),"source":SOURCE,"sha256":hashlib.sha256(body).hexdigest()}
    save(target/"marks.json.gz",body)
    save(target/"status.json",(json.dumps(status,indent=2)+"\n").encode())
    print(f"{len(records)} eligible current marks from {count} aircraft rows")


if __name__=="__main__":
    from navigation_fees import check
    refresh()
    check(ROOT / "web")
