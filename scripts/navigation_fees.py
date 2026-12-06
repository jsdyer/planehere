"""Publish the reviewed scenario even if the current guide changes."""
from datetime import datetime, timezone
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urljoin
from urllib.request import urlopen

INDEX = "https://www.navcanada.ca/en/corporate/service-charges.aspx"
STATUS = "registration/data/nav-fees-status.json"


def download(url):
    with urlopen(url, timeout=25) as response:
        return response.read(8_000_000)


def matches(rates, fetch=download):
    listing = fetch(INDEX).decode()
    links = re.findall(r'href="([^"]+)"[^>]*>\s*Current Guide\s*-', listing, re.I)
    return (len(links) == 1 and urljoin(INDEX, links[0]) == rates["guide"]
            and sha256(fetch(rates["guide"])).hexdigest() == rates["sha256"])


def check(web):
    rates = json.loads((web / "navigation-fees/rates.json").read_text())
    try:
        state = "matched" if matches(rates) else "review"
    except (OSError, ValueError, EOFError) as error:
        print("NAV CANADA retrieval failed", type(error).__name__)
        state = "unavailable"
    if state != "matched":
        print("::warning::Review the NAV CANADA guide. Keeping the dated example.")
    status = dict(day=datetime.now(timezone.utc).date().isoformat(), state=state, sha256=rates["sha256"])
    (web / STATUS).write_text(json.dumps(status, indent=2) + "\n")


def publish(stage, base):
    folder = stage / "navigation-fees"
    rates = json.loads((folder / "rates.json").read_text())
    check = json.loads((stage / STATUS).read_text())
    state = check["state"] if check["sha256"] == rates["sha256"] else "unavailable"
    note = {"matched":"The posted guide matched the reviewed copy",
            "review":"The listing or file changed. Treat these as historical examples",
            "unavailable":"The current guide could not be verified"}[state]
    fields = {key: escape(str(value)) for key, value in rates.items()}
    fields.update(status=f'{note} (check on {escape(check["day"])}).',
                  canonical=f'<link rel="canonical" href="{base}navigation-fees/">' if base else "",
                  rates=json.dumps(rates).replace("<", r"\u003c"))
    path = folder / "index.html"
    path.write_text(re.sub(r'\{\{(\w+)\}\}', lambda m: fields[m[1]], path.read_text()))


if __name__ == "__main__":
    check(Path(__file__).resolve().parents[1] / "web")
