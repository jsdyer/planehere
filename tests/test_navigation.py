from hashlib import sha256
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from navigation_fees import INDEX, matches


class GuideTests(unittest.TestCase):
    def test_current_link_and_bytes_must_both_match(self):
        rates = dict(guide="https://www.navcanada.ca/en/example.pdf", sha256=sha256(b"guide").hexdigest())
        data = {INDEX:b'<a href="/en/example.pdf">Current Guide - effective today</a>', rates["guide"]:b"guide"}
        self.assertTrue(matches(rates, data.get))
        data[rates["guide"]] = b"revised"
        self.assertFalse(matches(rates, data.get))
        data[INDEX] = b'<a href="/en/new.pdf">Current Guide - effective today</a>'
        self.assertFalse(matches(rates, data.get))
