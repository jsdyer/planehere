"""Test Plane Here at a project subpath using explicit synthetic API fixtures."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import gzip
import json
import shutil
import tempfile
import threading
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "planehere")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                page = browser.new_page(viewport={"width": 1280, "height": 1000}, accept_downloads=True)
                errors, calls = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))
                now = datetime.now(timezone.utc)
                sample = {"fetched_at": now.isoformat(), "data": {"source_at": now.isoformat(), "aircraft": [
                    {"hex":"aaaaaa","lat":44.66,"lon":-63.59,"callsign":"TEST123","registration":"C-TEST","aircraft_type":"E295","position_at":(now-timedelta(seconds=5)).isoformat(),"altitude_ft":12000,"speed_knots":250,"track_deg":90,"on_ground":False},
                    {"hex":"bbbbbb","lat":44.67,"lon":-63.6,"callsign":"<img src=x>","registration":None,"aircraft_type":None,"position_at":(now-timedelta(seconds=10)).isoformat(),"altitude_ft":None,"speed_knots":0,"track_deg":None,"on_ground":True}
                ]}}
                fail = {"enabled": False}
                def api(route):
                    calls.append(route.request.url)
                    if "lat=43.7" in route.request.url:
                        toronto = json.loads(json.dumps(sample))
                        toronto["data"]["aircraft"] = [dict(sample["data"]["aircraft"][0],lat=43.7,lon=-79.4,callsign="TORONTO")]
                        route.fulfill(json=toronto)
                        return
                    route.fulfill(status=503 if fail["enabled"] else 200, content_type="application/json", body=json.dumps({"error":{"message":"Source resting for test"}} if fail["enabled"] else sample))
                page.route("**/api/planehere/nearby?*", api)
                page.route("https://tile.openstreetmap.org/**", lambda route: route.abort())
                page.goto(f"http://127.0.0.1:{server.server_port}/planehere/")
                page.wait_for_function("!document.getElementById('refresh').disabled")
                page.click('#mix-example summary')
                page.wait_for_function("document.getElementById('mix-saved').textContent.includes('5 of 11')")
                page.click('#mix-example summary')
                page.get_by_role("button",name="TORONTO",exact=True).wait_for()
                assert len(calls)==1 and "lon=-79.4" in calls[0]
                assert page.input_value("#place")=="toronto"
                page.select_option("#place","halifax")
                page.click("#save-place")
                page.reload()
                page.wait_for_function("!document.getElementById('refresh').disabled")
                assert page.input_value("#place")=="custom" and len(calls)==1
                calls.clear()
                page.locator("#refresh").click()
                page.wait_for_function("document.getElementById('count').textContent === '1 aircraft'")
                assert 'lat=44.6' in calls[0] and 'lon=-63.6' in calls[0]
                assert page.get_by_role("button", name="TEST123", exact=True).count() == 1
                assert page.locator("#ground-option").is_hidden()
                page.locator("#filter").fill("bbbbbb")
                expect(page.locator("#ground-option")).to_have_text("Show 1 aircraft on the ground")
                assert page.locator("#count").inner_text() == "0 aircraft"
                page.locator("#ground-option").click()
                assert page.locator("#ground").is_checked() and page.locator("#ground-option").is_hidden()
                assert page.locator("#count").inner_text() == "1 aircraft" and len(calls)==1
                page.locator("#filter").fill("")
                assert page.locator("#count").inner_text() == "2 aircraft"
                assert 'Unknown type' in page.inner_text('#mix-live')
                assert '1 of 2' in page.inner_text('#mix-live')
                assert page.locator(".aircraft-card img").count() == 0
                page.locator("#filter").fill("E295")
                assert page.locator("#count").inner_text() == "1 aircraft"
                assert 'Unknown type' not in page.inner_text('#mix-live')
                page.locator("#units").select_option("metric")
                assert "3,658 m" in page.locator(".aircraft-card").inner_text()
                with page.expect_download() as download_info:
                    page.locator("#export").click()
                assert download_info.value.suggested_filename.startswith("planehere-")
                fail["enabled"] = True
                page.locator("#refresh").click()
                page.wait_for_function("document.getElementById('status').textContent.includes('Source resting')")
                assert page.locator("#count").inner_text() == "1 aircraft"
                page.locator("#save-place").click()
                assert page.evaluate("localStorage.getItem('coolcode:planehere:viewpoint')")
                page.locator("#forget-place").click()
                assert page.evaluate("localStorage.getItem('coolcode:planehere:viewpoint')") is None
                page.locator("#filter").fill("E195-E2")
                assert page.locator("#count").inner_text() == "1 aircraft"
                assert page.get_by_role("link",name="Embraer E195-E2",exact=True).count() == 1
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width":390,"height":844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                assert page.locator("#place option[value=iqaluit]").count() == 1
                # An incomplete or invalid edit must immediately retire old results,
                # including map pins and CSV, without waiting for blur or a new lookup.
                page.fill("#lat", "")
                assert page.locator(".aircraft-card, .aircraft-pin").count() == 0
                assert page.locator("#export").is_disabled()
                assert page.locator("#place").input_value() == "custom"
                assert "previous viewpoint" in page.inner_text("#view-title")
                page.fill("#lat", "100")
                page.press("#lat", "Tab")
                assert "Latitude must" in page.inner_text("#status")
                page.fill("#lat", "44.65")
                page.press("#lat", "Tab")
                assert page.inner_text("#view-title") == "Your viewpoint"
                assert len(calls) == 2
                fail["enabled"] = False
                page.click("#refresh")
                page.wait_for_selector(".aircraft-card")
                assert page.locator("#export").is_enabled()
                def busy(route):
                    route.fulfill(status=429, headers={"Retry-After":"1","Access-Control-Expose-Headers":"Retry-After"},
                                  json={"error":{"code":"refresh_in_progress","message":"Area busy"}})
                page.route("**/api/planehere/nearby?*",busy,times=1)
                page.click("#refresh")
                page.get_by_text("Checking once more",exact=False).wait_for()
                page.wait_for_function("!document.querySelector('#refresh').disabled")
                assert len(calls)==4 and "Observations loaded" in page.inner_text("#status")
                page.route("**/api/planehere/nearby?*",busy,times=1)
                page.click("#refresh")
                page.get_by_text("Checking once more",exact=False).wait_for()
                page.fill("#lat","45")
                page.wait_for_timeout(1200)
                assert len(calls)==4 and page.locator("#export").is_disabled()
                page.get_by_role("link",name="Look up or compare airliner type codes").click()
                page.wait_for_selector("#compare")
                page.fill("#type-query","Dash 8")
                assert page.locator("#type-count").inner_text() == "4 matching types"
                page.fill("#type-query","no matching model")
                assert page.locator("#type-count").inner_text() == "0 matching types"
                page.select_option("#first-type","B738")
                page.select_option("#second-type","B38M")
                assert "Boeing 737 MAX 8" in page.locator("#comparison").inner_text()
                share = page.locator("#share-types").get_attribute("href")
                page.goto(share)
                page.wait_for_selector("#compare")
                assert page.input_value("#first-type") == "B738" and page.input_value("#second-type") == "B38M"
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                marks=json.loads(gzip.decompress((ROOT/"web/registration/data/marks.json.gz").read_bytes()))
                mark,fields=next(iter(marks.items()))
                page.goto(page.url.split("aircraft-types/")[0]+"registration/#mark=C-"+mark)
                page.wait_for_function("model=>document.querySelector('#receipt').textContent.includes(model)",arg=fields[1])
                page.locator("#mark").fill("C-"+mark[:2])
                page.locator("#register-form button").click()
                option=page.locator("#matches a").first
                selected=option.inner_text().split(" · ")[0]
                option.click()
                page.wait_for_function("mark=>document.querySelector('#receipt').textContent.includes(mark)",arg=selected)
                assert page.locator("#share-mark").is_visible()
                page.locator("#mark").fill("ACA123")
                page.get_by_role("button",name="Look up mark").click()
                assert "callsigns" in page.locator("#receipt").inner_text()
                for width in (320, 1200):
                    page.set_viewport_size({"width":width, "height":900})
                    page.goto(f"http://127.0.0.1:{server.server_port}/planehere/navigation-fees/")
                    assert page.locator("#total").inner_text() == "$2,433.62"
                    page.locator("#route").select_option(index=1)
                    page.locator("#direction").select_option("back")
                    assert page.locator("#total").inner_text() == "$47.46"
                    page.locator("#weight").fill("7.5")
                    assert page.locator("#total").inner_text() == ""
                    page.locator("#weight").fill("100")
                    assert page.locator("#total").inner_text() == "$54.62"
                    page.locator("#reset").click()
                    assert page.locator("#total").inner_text() == "$47.46"
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                start_count = len(calls)
                for width in (320,1280):
                    page.set_viewport_size({"width":width,"height":900})
                    page.goto(f"http://127.0.0.1:{server.server_port}/planehere/airport-traffic/?a=5100&b=169&month=2026-09")
                    page.wait_for_selector("#activity")
                    page.click('a[href="#years"]')
                    page.click('#year-example a')
                    page.wait_for_selector('#year-rows tr.selected')
                    assert 'month=2019-10#years' in page.url
                    assert '69,565' in page.inner_text('#year-rows tr.selected')
                    assert '69,573' in page.inner_text('#year-rows tr.selected')
                    assert '8 more movements' in page.inner_text('#year-finding')
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.locator('#years').screenshot(path=str(screenshots / f"years-{width}.png"))
                    page.select_option('#year-metric','share')
                    assert page.input_value('#metric')=='share'
                    assert '58.8%' in page.inner_text('#year-rows tr.selected')
                    assert '7.3%' in page.inner_text('#year-rows tr.selected')
                    with page.expect_download() as download:
                        page.click('#year-download')
                    assert '"2019-01","2019-10","69565","28665","40900","58.8"' in download.value.path().read_text()
                    page.select_option('#cutoff','12')
                    assert 'month=2019-12' in page.url
                    page.click('#year-rows a:text("2020")')
                    page.wait_for_selector('#activity')
                    assert 'month=2020-12#choices' in page.url
                    page.goto(f"http://127.0.0.1:{server.server_port}/planehere/airport-traffic/?a=5100&b=169&month=2026-09")
                    page.wait_for_selector("#activity")
                    passenger=page.locator("#passenger-link a").get_attribute('href')
                    assert "airport=annual-Langley" in passenger and "against=annual-Vancouver" in passenger
                    assert "4,934" in page.inner_text("#summary-a")
                    assert "26,335" in page.inner_text("#summary-b")
                    page.select_option("#metric","share")
                    assert "43.4%" in page.inner_text("#summary-a")
                    assert "0.2%" in page.inner_text("#summary-b")
                    assert page.locator("#chart path").count()==2
                    page.locator("#cursor").press("ArrowLeft")
                    assert "month=2026-08" in page.url
                    page.click("#newer")
                    page.fill("#filter","abbotsford")
                    page.click("#into-b")
                    page.locator(".rank-row").first.click()
                    assert page.input_value("#b")=="1"
                    page.reload()
                    page.wait_for_selector("#activity")
                    assert page.input_value("#b")=="1"
                    assert page.input_value("#metric")=="share"
                    with page.expect_download() as download:
                        page.click("#download")
                    assert "Langley" in download.value.path().read_text()
                    page.click("#play")
                    page.click("#play")
                    assert page.inner_text("#play")=="Play history"
                    page.click("#another")
                    page.locator("#answers button").first.click()
                    assert "recorded" in page.inner_text("#outcome")
                    assert page.is_visible("#inspect")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    page.screenshot(path=str(screenshots / f"traffic-{width}.png"),full_page=True)
                profiles=[]
                def runway(route):
                    code=route.request.url.split('/')[-1].split('.')[0].upper()
                    profiles.append(code)
                    route.fulfill(json={"airport":{"iata":code,"runways":[{"ids":"01/19","lengthM":3200 if code=='YVR' else 2500}]}})
                page.route("https://airportmiles.com/**",runway)
                for width in (320,1280):
                    profiles.clear()
                    page.set_viewport_size({"width":width,"height":900})
                    page.goto(f"http://127.0.0.1:{server.server_port}/planehere/world-airports/")
                    page.wait_for_selector('#activity')
                    assert 'GLA' in page.inner_text('#distance')
                    page.fill('#b','edinburg')
                    page.press('#b','Enter')
                    assert 'b=EDI' in page.url
                    assert not profiles
                    page.click('#runways')
                    page.wait_for_selector('#result li')
                    assert '700 m' in page.inner_text('#result')
                    assert sorted(profiles)==['EDI','YVR']
                    page.click('#imperial')
                    assert 'mi' in page.inner_text('#distance')
                    page.click('#swap')
                    page.reload()
                    page.wait_for_selector('#activity')
                    assert 'a=EDI' in page.url and page.is_checked('#imperial')
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    page.screenshot(path=str(screenshots / f"world-{width}.png"),full_page=True)
                assert len(calls)==start_count
                assert not errors, errors
                browser.close()
            print("Plane Here browser checks passed: source fixture, filtering, map/list, privacy, export, errors and mobile layout")
        finally:
            server.shutdown()

if __name__ == "__main__": main()
