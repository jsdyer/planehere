"""Build an offline civil airliner directory from the reviewed FAA records."""
from html import escape
from register_page import register_page
from navigation_fees import publish
import json
from pathlib import Path
import xml.etree.ElementTree as ET


def metres(feet):
    return f"{feet * .3048:.1f}"


def size_rows(entries):
    rows = []
    for code, aircraft in entries:
        span = "–".join(metres(value) for value in aircraft["spanFt"])
        rows.append(f'<tr id="{escape(code)}"><th scope="row">{escape(code)}</th><td>{escape(aircraft["name"])}</td>'
                    f'<td>{aircraft["engines"]} · {escape(aircraft["engine"])}</td><td>{metres(aircraft["lengthFt"])}</td><td>{span}</td></tr>')
    return ('<div class="size-table"><table><caption>FAA reference dimensions in metres</caption>'
            '<thead><tr><th scope="col">Code</th><th scope="col">Aircraft model</th><th scope="col">Engines</th>'
            '<th scope="col">Length (m)</th><th scope="col">Wingspan (m)</th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div>')


def page(title, description, content, prefix, url):
    canonical = f'<link rel="canonical" href="{url}">' if url else ""
    return f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · CoolCode</title><meta name="description" content="{escape(description, quote=True)}">{canonical}<link rel="stylesheet" href="{prefix}style.css"></head>
<body><header class="masthead"><a class="brand" href="https://coolcode.ca/">CoolCode</a><a href="{prefix}">Plane Here</a></header>
<main class="type-guide"><h1>{escape(title)}</h1><p>{escape(description)}</p>{content}</main></body></html>'''


def build_guides(stage, tool):
    catalogue = json.loads((stage / "airliners.json").read_text())
    base = ("https://coolcode.ca" + tool["url"]) if tool["source"] == "https://github.com/jsdyer/" + tool["id"] else ""
    directory = stage / "aircraft-types"
    directory.mkdir()
    groups = catalogue["groups"]
    aircraft = catalogue["types"]
    source = f'<p>Source: <a href="{escape(catalogue["source"])}">FAA Aircraft Characteristics Database</a>, {escape(catalogue["edition"])} edition. Dimensions describe representative models. A range shows the FAA’s different published spans for wingtip configurations. Dimensions are converted from feet and rounded to 0.1 m.</p>'
    routes = ["", "aircraft-types/"]
    links = []
    for slug, group in groups.items():
        items = [(code, model) for code, model in aircraft.items() if model["group"] == slug]
        if not items:
            raise ValueError("Aircraft type group is empty: " + slug)
        route = f"aircraft-types/{slug}/"
        routes.append(route)
        destination = directory / slug
        destination.mkdir()
        content = size_rows(items) + source + '<p><a href="../">Compare two aircraft or browse other type codes</a></p>'
        (destination / "index.html").write_text(page(group["title"], group["description"], content, "../../", base + route if base else ""), encoding="utf8")
        links.append(f'<li><a href="./{slug}/">{escape(group["title"])}</a> · {len(items)} codes</li>')
    controls = '''<section id="compare" hidden><h2>Compare two airliners</h2><div class="pair"><label>First aircraft <select id="first-type"></select></label><label>Second aircraft <select id="second-type"></select></label></div><div id="comparison" aria-live="polite"></div><a id="share-types">Link to this comparison</a></section>'''
    content = controls + '<p><a href="../navigation-fees/">How does aircraft weight affect navigation fees?</a></p>' + f'<section><h2>Browse by family</h2><ul>{"".join(links)}</ul></section>' + '<section id="lookup-types"><h2>Find an aircraft code or model</h2><label id="search-types" hidden>Code or model name <input type="search" id="type-query" placeholder="e.g. Dash 8, 737 or E295"></label><p id="type-count" role="status"></p>' + size_rows(aircraft.items()) + '</section>' + source + '<script type="module" src="../compare-types.mjs"></script>'
    desc = f'Look up {len(aircraft)} common civil airliner type codes and compare model length, wingspan and engine count.'
    (directory / "index.html").write_text(page("Civil airliner type codes and size comparison", desc, content, "../", base + routes[1] if base else ""), encoding="utf8")
    register_page(stage,base,page)
    publish(stage, base)
    routes.extend(["registration/", "navigation-fees/", "airport-traffic/"])
    if base:
        sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
        for route in routes:
            ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = base + route
        ET.ElementTree(sitemap).write(stage / "sitemap.xml", encoding="utf-8", xml_declaration=True)
