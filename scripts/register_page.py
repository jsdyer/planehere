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
    body=f"""<p data-coolcode-commitments><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>
<section class="register-card"><h2>Find a tail number</h2><p>Enter the letters with or without the hyphen. If you only saw part of the mark, try the first three letters, such as <a href="./#mark=C-FG">C-FG</a>.</p><form id="register-form"><label>Aircraft registration <input id="mark" type="search" placeholder="C-FGEI" maxlength="15" required autocomplete="off" spellcheck="false" autocapitalize="characters"></label><button class="primary">Look up mark</button></form><p id="receipt" role="status" aria-live="polite"></p><a id="share-mark" hidden>Link to this registration</a><ul id="matches"></ul>{example}<small>Searches run in your browser. A link to a result includes its mark. This extract covers {len(marks):,} registrations and was checked {escape(status['checked_at'][:10])} UTC.</small><noscript><p>Enable JavaScript to search here, or use the Transport Canada download below.</p></noscript></section>
<section><h2>Register coverage</h2><p>This edition contains {status['records']:,} C-F, C-G and C-I marks from Transport Canada aircraft rows marked Registered and type-certified. The make is the register’s common name. Amateur-built, former military and other registration categories fall outside the selection. A callsign or a flight number alone cannot identify a registered aircraft.</p>
<p>The federal download was last modified {escape(status['source_modified_at'])}. Plane Here checked it {escape(status['checked_at'])}. Searches run locally against the downloaded mark, make and model fields.</p><p><a href="https://wwwapps.tc.gc.ca/Saf-Sec-Sur/2/CCARCS-RIACC/DDZip.aspx?lang=eng">Transport Canada register download and documentation</a> · <a href="../aircraft-types/">Compare common civil airliner type codes</a></p></section><script type="module" src="./app.mjs"></script>"""
    (output/"index.html").write_text(page("Canadian aircraft registration lookup","Search C-F, C-G and C-I tail numbers to find the make and model in a dated extract of Transport Canada’s Civil Aircraft Register.",body,"../",base+"registration/" if base else ""),encoding="utf8")
