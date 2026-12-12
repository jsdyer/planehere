from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import airport_traffic as traffic


def rows():
    return [dict(REF_DATE="2026-09",UOM="Number",SCALAR_FACTOR="units",VALUE=val,
                 STATUS=".." if val=="" else "", COORDINATE=f"1.123.{i}",VECTOR=f"v456{i}",
                 Airports="A, Example", **{"Class of operation":field})
            for i,(field,val) in enumerate(zip(traffic.FIELDS,["55","55",""]),1)]


class AirportTraffic(unittest.TestCase):
    def read(self, data):
        return traffic.read_rows(data,"2026-12-01T00:00:00Z")

    def test_missing_local_count_stays_missing_and_aggregate_is_excluded(self):
        records=rows()+[dict(r,Airports="Total, all airports") for r in rows()]
        airports=self.read(records)["airports"]
        self.assertEqual(len(airports),1)
        self.assertEqual(airports[0]["id"],"123")
        self.assertEqual(airports[0]["values"],[[55,55,None]])

    def test_reject_invalid_inputs(self):
        for data in ([], rows()[:-1], rows()+rows(), rows()+[dict(r,REF_DATE="2026-07") for r in rows()],
                     [dict(rows()[0],UOM="Kilograms"), *rows()[1:]],
                     [dict(rows()[0],SCALAR_FACTOR="thousands"), *rows()[1:]],
                     [*rows()[:2], dict(rows()[2],STATUS="",VALUE="14")]):
            with self.assertRaises(ValueError):
                self.read(data)

    def test_complete_edition_and_no_historical_regression(self):
        d=json.loads((traffic.OUTPUT/"traffic.json").read_text())
        self.assertEqual(traffic.validate(d,d),json.loads((traffic.OUTPUT/"status.json").read_text()))
        for airport in d["airports"]:
            self.assertEqual(len(airport["values"]),len(d["months"]))
            self.assertEqual(len(airport["vectors"]),3)
        truncated=deepcopy(d)
        truncated["airports"].pop()
        with self.assertRaises(ValueError):
            traffic.validate(truncated,d)
        truncated=deepcopy(d)
        truncated["months"].pop()
        with self.assertRaises(ValueError):
            traffic.validate(truncated,d)
