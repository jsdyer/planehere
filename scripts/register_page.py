from html import escape
import gzip
import hashlib
import json
from pathlib import Path


def register_page(stage,base,page):
    output=stage/"registration"
    status=json.loads((output/"data/status.json").read_text())
    raw=(output/"data/marks.json.gz").read_bytes()
    marks=json.loads(gzip.decompress(raw))
    if len(marks)!=status["records"] or hashlib.sha256(raw).hexdigest()!=status["sha256"]:
        raise ValueError("Register data and status disagree")
    sample=marks.get("FGEI")
    example=(f'<p>In this edition <a href="./#mark=C-FGEI">C-FGEI</a> has common make <strong>{escape(sample[0])}</strong> and model <strong>{escape(sample[1])}</strong>.</p>' if sample else "")
    body=f"""<section><h2>Enter a Canadian mark</h2><form id="register-form"><label>Aircraft registration <input id="mark" type="search" placeholder="C-FGEI" maxlength="15" required></label><button>Look up mark</button></form><p id="receipt" role="status" aria-live="polite"></p>{example}</section>
<section><h2>Register coverage</h2><p>This edition contains {status['records']:,} C-F, C-G and C-I marks from Transport Canada aircraft rows marked Registered and type-certified. The make is the register’s common name. Amateur-built, former military and other registration categories fall outside the selection. A callsign or a flight number alone cannot identify a registered aircraft.</p>
<p>The federal download was last modified {escape(status['source_modified_at'])}. Plane Here checked it {escape(status['checked_at'])}. Searches run locally against the downloaded mark, make and model fields.</p><p><a href="https://wwwapps.tc.gc.ca/Saf-Sec-Sur/2/CCARCS-RIACC/DDZip.aspx?lang=eng">Transport Canada register download and documentation</a> · <a href="../aircraft-types/">Compare common civil airliner type codes</a></p></section><script type="module" src="./app.mjs"></script>"""
    (output/"index.html").write_text(page("Look up a Canadian civil aircraft registration","Enter an exact mark to read the aircraft make and model from a dated Canadian Civil Aircraft Register extract.",body,"../",base+"registration/" if base else ""),encoding="utf8")
