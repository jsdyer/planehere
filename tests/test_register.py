import csv
from io import StringIO
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_register import select,BASIS

class RegisterTests(unittest.TestCase):
    def test_projection_excludes_cancelled_other_registration_bases_and_private_fields(self):
        def row(mark="GABC",basis=BASIS,status="Registered"):
            r=["unpublished"]*47
            for k,v in [(0,mark),(3,"Sample"),(4,"Test"),(8,basis),(38,status)]:r[k]=v
            return r
        stream=StringIO()
        csv.writer(stream).writerows([row(),row("GDEF",status="Registration Cancelled"),row("FGHI",basis="Amateur Built"),["3 rows selected."]])
        stream.seek(0)
        self.assertEqual(select(stream),(3,{"GABC":["Sample","Test"]}))
        with self.assertRaises(ValueError):select(StringIO("incomplete\n"))
