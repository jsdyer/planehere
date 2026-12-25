# Plane Here

Identify nearby aircraft from community ADS-B observations. Choose a Canadian city viewpoint or arbitrary coordinates; compare callsigns, direction, distance, aircraft type, altitude and each position's actual observation time.

The public interface is a static GitHub Pages app at **https://coolcode.ca/planehere/**. Its read-only Cloudflare gateway is in `services/gateway.js`. Aircraft data is from [adsb.lol](https://www.adsb.lol/) under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The map uses OpenStreetMap and vendored Leaflet (licence in `web/vendor/LEAFLET-LICENSE`).

<!-- coolcode:guide -->
Open Airport traffic and compare Langley with Vancouver International. Switch from all movements to local share to see why training and low approaches can change the comparison. Choose Compare years and try Langley and Halifax. Just eight movements separated them from January through October 2019. Switch to local share to see the difference in activity.
Compare the reported types in your filtered list with two saved December 2026 examples. A type can suggest a common use, but the observations cannot establish the purpose of a trip.
Toronto opens with nearby aircraft already requested. To change areas or use a saved viewpoint, choose Find aircraft. The list shows aircraft nearest first; bearing points from you toward the reported position, while track describes the aircraft's movement. Area observations may be cached for five minutes, and positions older than 15 minutes are hidden. Barometric altitude is not height above your building. Coverage is incomplete; this is a discovery tool, not aviation navigation.

Follow a linked civil airliner model to read its FAA dimensions, or compare two type codes by length, wingspan and engine count. City viewpoints include every Canadian province and territory. Canadian registration marks link to the Transport Canada register.
Enter a full mark or its first three letters in the registration lookup. Choose a match to see the common make and model in the weekly Transport Canada extract and share the exact mark. A flight callsign alone cannot supply a mark.
Compare NAV CANADA charges by route and jet weight. Reverse a cross-border flight to see why the Canadian departure fee disappears. These dated examples run locally and are independent of nearby aircraft observations.
<!-- /coolcode:guide -->

## What is included

- Optional device location or editable latitude/longitude, with 10/25/50 nautical-mile radii.
- Aircraft map and accessible list, nearest first, with callsign, registration and type filters. If every matching position is on the ground, a button above the map shows how many are hidden and reveals them without another request.
- Feet/knots or metres/km/h, bearing, track, individual position age and exact timestamp.
- Explicitly saved viewpoint in local browser storage, with a forget control.
- CSV export of the currently visible observation, including source and licence. Export is a derived data extract under ODbL; source attributes are preserved.
- Shared five-minute area cache, atomic daily request budget, concurrent-fetch lease and upstream cooldown.
- No route guesses: missing callsigns, model codes, registration or altitude are marked as unreported.

The page never manufactures sample aircraft when the source is unavailable. A first visit requests the public default area once using the shared cache. Change defaultPlace in web/config.json to choose another configured city. A saved personal viewpoint takes precedence and waits for Find aircraft before a lookup. There is no automatic device location request or background polling. Editing either coordinate immediately clears the previous list, map pins and export, even while the new value is incomplete. Finish the edit to move the map and select Find aircraft to load observations. Failed refreshes at the same viewpoint leave any prior in-tab observation visible with its original dates. Old positions disappear according to the configured age limit.

## Airliner reference and city viewpoints

The [civil airliner directory](https://coolcode.ca/planehere/aircraft-types/) lists 42 reviewed civil type codes from the [FAA Aircraft Characteristics Database](https://www.faa.gov/airports/engineering/aircraft_char_database), October 2024 workbook. The English model names clarify capitalization and selected trade names. Dimensions describe the representative models in the workbook. Each code may be shared by multiple variants. Wingspan ranges preserve both wingtip configurations where the FAA publishes two values. The directory is available without aircraft coverage or location permission. Its comparison URL contains only the two aircraft type codes.

To revise the reference, review the FAA workbook linked on the source page and update `web/airliners.json` with the edition, manufacturer/model, ICAO type designator, engine class and count, length in feet and distinct published wingspans in feet. Each entry's group must exist in the same file. The normal offline build generates the family tables, directory and project sitemap. A card with an unlisted code keeps the source's raw identifier.

The 13 added city reference points in `web/config.json` come from Natural Resources Canada's Canadian Geographical Names Database. The `source` member of each new preset identifies the individual official record. These are city reference points, not named observation facilities. The four earlier local viewpoints remain selectable. Airport passenger history is linked separately through Terminal Pulse.

## Key expiry and anonymous access

An adsb.lol key is **optional**. Official [API documentation](https://www.adsb.lol/docs/open-data/api), checked 2026-12-25, lists:

| Access | Published allowance |
| --- | --- |
| No key | 500 requests per day per IP |
| Anonymous key | 30-day key, 500 requests/day |
| Adhoc key | 1,000 requests/day; requested through their form |
| Feeder key | 7,200 requests/day and 2 GB/day |

A key showing one month's validity appears consistent with the anonymous-key tier; that is not proof of the account's actual tier. This app does not require monthly key replacement to use the documented no-key mode. Free access is best effort.

Plane Here defaults to the public no-key tier. The daily local budget and shared five-minute cache still apply. If activating a longer-lived key, configure `ADSBLOL_API_KEY` as a **Secret** on the existing CoolCode Worker, never in GitHub or browser source. No new DB binding or manual database migration is required. The gateway reuses `gateway_cache` and `gateway_budget` and creates them if missing.

Optional plain Worker variables:

| Name | Default | Meaning |
| --- | --- | --- |
| `PLANEHERE_AUTH_MODE` | `anonymous` | Choose `anonymous` for the public tier, `key` for strict credentials, or `auto` for optional credentials. Auto uses a configured key, retries a 401 or an explicit invalid/expired-key 403 anonymously once, then rests the key for one hour. |
| `PLANEHERE_DAILY_LIMIT` | `450` | Shared upstream attempts per UTC day, including failed/authentication-retry attempts. Keep 450 for anonymous/30-day access. Raise only when the actual account tier supports it. |

In `anonymous` mode, an existing key is ignored. Existing installations that depend on a keyed quota must explicitly select `key` or `auto` when upgrading. Verify an uncached response by checking `data.access_mode` and `data.source_at`. An empty aircraft list can be a valid current observation. In strict `key` mode, failed authentication never falls back. **429 responses never cause a switch to anonymous access.** The provider's `Retry-After` establishes a shared pause for all areas. Anonymous attempts also have an independent 450/day cap even if a higher keyed allowance is configured. Quotas are D1-atomic, not per-isolate counters. Cloudflare may share egress IPs with unrelated callers, so provider limits can still be reached before the local cap.

## Worker integration

`planehereApiHandle(request, env, ctx)` handles:

```text
GET /api/planehere/nearby?lat=44.65&lon=-63.58&radius=25
```

It returns the existing gateway shape `{status?, body, headers?}`. The combined Worker must dispatch this route before its general unknown-endpoint handler and apply its normal CORS/JSON response handling. Only `https://coolcode.ca` is accepted as a browser Origin. Requests without Origin remain usable by public HTTP clients.

The module's three exported functions can be imported for tests. For the dashboard-pasteable combined Worker, remove the `export` keywords during assembly; names are prefixed to avoid collisions. The frontend's service base is `web/config.json`. Do not paste a key into that file.

Plane Here rounds the centre to 0.1° and requests a common 60 nautical mile circle from [ADSB.lol’s current endpoint](https://api.adsb.lol/api/openapi.json) at `/v2/point/{lat}/{lon}/60`. The provider deprecated the older path recorded in the historical `docs/source-check.json` sample. Nearby visitors and all three user radii can share the same result. Exact distance/radius filtering happens in the browser. Each miss has a 20-second D1 lease. Response size and aircraft counts are bounded. Cached rows are limited to 128 for Plane Here; SQL cleanup is scoped to its own prefixes and does not delete other tools' data. Source time older than 15 minutes is rejected rather than relabelled fresh.

Changes to `services/gateway.js` need a reviewed combined Worker deployment. GitHub Pages publication alone cannot update that API. Sync the adapter into `services/cloudflare-visitor/planehere-gateway.js` in the CoolCode hub, record the source digest in `app-owned-modules.json`, then regenerate and verify the combined Worker as documented in its README.

## Privacy

The browser does not send exact visitor coordinates to the lookup service: it rounds them to one decimal place before requesting an area from CoolCode, which calls adsb.lol. Coordinates are not added to the page URL. Opening the page loads map tiles from OpenStreetMap; map requests reveal the viewed area. Optional device location requires browser permission. A saved viewpoint retains exact coordinates in `coolcode:planehere:viewpoint` on this browser only; Forget saved viewpoint removes it.

No account, cookie or saved aircraft history is required. CSV export is local. Public data responses contain aircraft coordinates, never visitor identifiers or API keys. The shared CoolCode aggregate-open counter excludes tool inputs and query parameters.

## Airport traffic

[Compare two Canadian airports](https://coolcode.ca/planehere/airport-traffic/?a=5100&b=169&metric=share&month=2026-09). September 2026 shows 2,140 local movements out of 4,934 for Langley (43.4%) and 46 out of 26,335 for Vancouver International (0.2%). Initial takeoffs and final landings are itinerant movements. Local activity includes circuits and missed approaches. An airport can have a higher local share while handling fewer movements. A movement count cannot tell you how many passengers or different aircraft used the airport.

[Compare January through October each year](https://coolcode.ca/planehere/airport-traffic/?a=5100&b=21&metric=total&month=2019-10#years). In 2019 Langley had 69,565 movements and Halifax Stanfield had 69,573 in that period. Of those movements, 40,900 were local in Langley (58.8%) and 5,106 in Halifax (7.3%). Change the end month to December to compare complete calendar years. The selected year follows the monthly chart. When the new cutoff has yet to arrive in the selected year, the comparison highlights the latest year that contains that month.

Each annual row sums the same months from January through the selected month. A missing input leaves the corresponding measure blank. Local share uses the sum of local movements divided by the sum of all movements. The annual CSV contains periods through available cutoff months, all three source vector IDs per airport, the table link and the check time. Use the monthly CSV to inspect its inputs.

Adapted from Statistics Canada, [Table 23-10-0296-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2310029601) under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/terms-conditions/open-licence). This does not constitute an endorsement by Statistics Canada of this product. See the [movement definitions](https://www.statcan.gc.ca/en/statistical-programs/document/2715_D1_T9_V3) and [monthly source CSV archive](https://www150.statcan.gc.ca/n1/tbl/csv/23100296-eng.zip).

The weekly check imports every individual airport and every published month, excluding summary geographies. It retains the three original source vectors for each airport. Missing counts remain unavailable, including when itinerant and total happen to match. Airports without a reported value are excluded from that month's selected ranking. Equal values share a rank. Year-over-year differences compare the selected calendar month to the same month a year earlier. Source revisions arrive with the next complete release. Earlier editions remain in repository history.

Opening Airport traffic requests only the public comparison files and shared site assets. The ranking search, quiz and CSV generation run locally. The comparison URL stores the two official airport IDs, month and measure. Quiz pairings use reported totals with no ties. The nearby ADS-B view is separate. The weekly check for monthly airport traffic figures saves no aircraft identifiers.

OpenSky usage is subject to a [prior written licence for operational access](https://opensky-network.org/about/terms-of-use). No credential, authentication call or OpenSky data is part of this collector. Publication of airport statistics uses the public monthly source independently.

## Expand or customize

[World airports](https://coolcode.ca/planehere/world-airports/?a=YVR&b=GLA) compares Vancouver with Glasgow. Type Edinburgh or Scotland in either box, inspect the distance and elevation, or choose **Compare runways**. The distance follows a great circle with a mean Earth radius of 6,371.0088 km. The line does not imply a scheduled flight. Nearby suggestions use the closest other airport in the directory.

- [AirportMiles API](https://airportmiles.com/api) supplies the [open airport directory](https://airportmiles.com/downloads/airports.json) from OurAirports (public domain) and Wikidata (CC0). The weekly traffic job runs `python3 scripts/world_airports.py`. It keeps the saved file and emits a workflow warning if that refresh fails. The directory date appears above the search boxes.
- All searches run locally. The runway button requests `https://airportmiles.com/api/v1/airports/{iata}.json` for each airport once per page session, without credentials. Only OurAirports runway IDs, lengths and surfaces are displayed. Missing lengths are excluded. No flight or passenger data is imported from these profiles. The map uses [Natural Earth public-domain land outlines, 1:110m](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/).
- Set `worldExamples` in `web/airport-traffic/config.json` to pairs of distinct three-letter IATA codes in the saved directory. Set `iata` for verified Canadian aircraft links. The `terminalPulse` entries map Statistics Canada aircraft IDs to exact passenger airport names with provinces. Maintain the reverse entries in Terminal Pulse’s `web/config.json`. These counts have different units and periods, so they cannot directly measure passengers per flight.


To change the example in Compare years, edit `historyExample` with two different airport IDs, a descriptive label and an available `YYYY-MM` month. The comparison calculates the difference from the saved data. Change the starter pairs in `web/airport-traffic/config.json`. Use the airport ID from `web/airport-traffic/data/traffic.json`, the second part of the source COORDINATE. Set a label, two different IDs in `a` and `b`, and a metric of `total`, `itinerant`, `local` or `share`. The first entry is the default. Every airport in the source is selectable independently of this list.

`refresh-traffic.yml` checks for new monthly figures each Thursday at 16:38 UTC and also supports **Actions → Refresh airport traffic → Run workflow** on main. It validates the source, commits the public counts, coverage and world directory files, then requests the normal tested Pages publication. For a local refresh run `python3 scripts/airport_traffic.py`, `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v`, `python3 scripts/build.py` and `python3 tests/browser_smoke.py`. Review the data and push to main. A malformed or truncated source fails before replacing the previous edition. A missing or old report may reflect the publisher's release schedule. The check timestamp in `airport-traffic/data/status.json` is separate from the latest month.



The type breakdown counts each identifier in the current filtered list once. Unknowns stay in the denominator. See `web/type-mix.mjs` for the category rules. Review FAA Order JO 7360.1K and the local airliner guide before adding a civil designator. The guide match takes precedence. Other reported codes remain visible.

The dated examples at `#type-mix` are separate from current observations. `web/type-example.json` preserves aggregate counts, times and source links. To add a sample, capture a response from the linked public endpoint, apply `visibleAircraft` at retrieval time with the named preset and its documented radius, then count the reported aircraft type codes. Store only totals by code, place, source and timestamp. Keep the original examples, review dates in the page and guide, and run the tests and build before publishing. Changing categories can change group labels for saved examples. The raw counts remain available.


For [navigation fees](https://coolcode.ca/planehere/navigation-fees/), edit web/navigation-fees/rates.json. Use Appendix C routes with symmetric enroute distance, no oceanic component and a listed Canadian departure airport. A zero endpoint deduction represents a US airport. Check B.5, D and Appendix B before updating rates, examples and the static answer in index.html. Record the guide URL, effective date and PDF SHA-256. Update the expected cents and browser examples in tests, run python3 scripts/navigation_fees.py, the Python and Node suites, scripts/build.py and tests/browser_smoke.py, then publish through main.

The weekly register job also checks the current guide link and PDF digest. It saves a separate day and status in web/registration/data/nav-fees-status.json. A changed or unavailable source keeps the reviewed edition online with a warning until verified. A match confirms file identity only. No tariff is automatically inferred from a replacement document.


Edit `web/config.json` to add a new preset without changing application code:

```json
{"id":"victoria","name":"Victoria waterfront","lat":48.4215,"lon":-123.3691}
```

Append it to `presets`; optionally change `defaultPlace` to `victoria`. Any valid global coordinates are accepted independently of the starter list. `defaultRadiusNm` is 10, 25 or 50. `positionMaxAgeSeconds` defaults to 900 and must be 30–3600; the documentation/UI should be updated if this changes. The gateway currently rejects source snapshots older than 900 seconds regardless of the browser's setting. No source refresh is needed for preset changes: run checks and push to `main` to publish.

Live ADS-B lookups run only on visitor action. If another visitor is already refreshing the same area, a lookup retries once after the indicated short wait (up to 10 seconds). Provider pauses and other errors require a manual retry. A local timer updates the displayed ages without polling the provider.

GitHub Actions checks the [Canadian aircraft register](.github/workflows/refresh-register.yml) and [airport traffic](.github/workflows/refresh-traffic.yml) each Thursday. The weekly [schedule guard](.github/workflows/schedule-guard.yml) covers both workflows and itself. Operational monitoring should probe the page and the gateway configuration/availability without spending the aircraft allowance on frequent unnecessary live requests.

## Check and publish

Python 3.12+ and Node 24+ are sufficient for app/build tests; there are no npm runtime dependencies.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
```

The existing **Browser tool · Check and publish** workflow tests at a project subpath in Chromium and deploys successful `main` builds. GitHub Pages source must be **GitHub Actions**. It publishes only `dist/`; the API module and any private files cannot enter the static site. Pull requests check/build without deploying.

The browser smoke uses clearly synthetic network fixtures only inside the test harness. It checks loading, filtering, errors, export, optional saved location, safe rendering and mobile layout. Production contains no fixture results. Gateway tests run actual SQLite SQL using Node's built-in SQLite module and cover expired-key fallback, shared caching, atomic quotas, simultaneous misses, 429 cooldown and stale-source rejection.

## Source references

- [adsb.lol API and limits](https://www.adsb.lol/docs/open-data/api)
- [adsb.lol interactive API](https://api.adsb.lol/docs)
- [Adhoc key request](https://www.adsb.lol/request)
- [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/)
- [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/)

See `docs/source-check.json` for a recorded keyless endpoint check. It records only public status/schema/count evidence; no key or personal location is included.

## Canadian registration lookup

[Look up an exact Canadian civil mark](https://coolcode.ca/planehere/registration/). Partial searches show up to 20 matches in alphabetical order. Enter more letters to narrow them. The result link carries the mark in a URL fragment. The bounded extract reads just mark, common make and model from registered, type-certified C-F, C-G and C-I rows of the finite Transport Canada aircraft table. It excludes the separate owner file, expired and cancelled registrations, home-built and other registration bases. It stores no aircraft positions, ownership, addresses, serial numbers or movements.

Run `python scripts/refresh_register.py` to check the official ZIP, its aircraft record layout and trailer count and generate the compact mark table and independent `registration/data/status.json`. The weekly collector runs Thursdays at 10:17 UTC and dispatches the Pages build. A missing mark can reflect the bounded scope or a source change.
