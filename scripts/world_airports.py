"""Save the open fields of the AirportMiles airport index for local exploration."""
from datetime import date
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

SOURCE = 'https://airportmiles.com/downloads/airports.json'
OUTPUT = Path(__file__).resolve().parents[1]/'web/world-airports/directory.json'
COLUMNS = ['iata','icao','name','municipality','served_city','region','country','latitude','longitude','elevation_m']


def directory(raw, previous=None):
    if raw['licence'] != 'CC0-1.0' or set(raw['sources']) != {'OurAirports (public domain)', 'Wikidata (CC0)'}:
        raise ValueError('Review airport directory licence')
    day = date.fromisoformat(raw['generated'])
    rows, codes = [], set()
    for a in raw['airports']:
        code = a['iata']
        if (code in codes or not re.fullmatch('[A-Z]{3}', code)
                or not re.fullmatch('[A-Z]{2}',a['country']) or not a['name']
                or not -90 <= a['latitude'] <= 90 or not -180 <= a['longitude'] <= 180
                or not (a['elevation_m'] is None or isinstance(a['elevation_m'],int))):
            raise ValueError('Invalid airport record')
        codes.add(code)
        rows.append([a[k] for k in COLUMNS])
    if previous and (day < date.fromisoformat(previous['generated']) or len(rows) < .95*len(previous['airports'])):
        raise ValueError('Review change in worldwide airport coverage')
    if not rows:
        raise ValueError('No airports')
    return dict(generated=day.isoformat(), source=SOURCE, columns=COLUMNS, airports=sorted(rows))


def main():
    request = Request(SOURCE,headers={'User-Agent':'CoolCode Plane Here (https://coolcode.ca/planehere/)'})
    with urlopen(request,timeout=40) as response:
        raw = json.loads(response.read(6_000_000))
    result = directory(raw,json.loads(OUTPUT.read_text()) if OUTPUT.exists() else None)
    draft = OUTPUT.with_suffix('.tmp')
    draft.write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False)+'\n',encoding='utf-8')
    draft.replace(OUTPUT)
    print(len(result['airports']), 'world airports from', result['generated'])


if __name__ == '__main__':
    main()
