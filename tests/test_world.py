import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from world_airports import directory, OUTPUT


class WorldTests(unittest.TestCase):
    def test_reject_duplicate_or_invalid_coordinates_and_unknown_licences(self):
        saved=json.loads(OUTPUT.read_text())
        row=dict(zip(saved['columns'],saved['airports'][0]))
        sample=dict(generated=saved['generated'],licence='CC0-1.0',
                    sources=['OurAirports (public domain)','Wikidata (CC0)'],airports=[row])
        self.assertEqual(directory(sample)['airports'][0],saved['airports'][0])
        for change in [dict(airports=[row,row]),dict(airports=[dict(row,latitude=91)]),
                       dict(licence='unknown'),dict(airports=[])]:
            with self.assertRaises(ValueError):
                directory({**sample,**change})
        with self.assertRaises(ValueError):
            directory(sample,saved)
