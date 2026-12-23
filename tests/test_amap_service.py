"""Run from the project directory with python -m unittest discover -s tests."""
from io import BytesIO
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit
from email.message import Message

from serve import App, amap_url


class ServiceTests(unittest.TestCase):
    def test_waypoint(self):
        args = dict(operation="driving", key="TESTONLY", origin="116,39",
                    destination="117,39", waypoint="116.5,39.1")
        self.assertEqual(parse_qs(urlsplit(amap_url(args)).query)["waypoints"], ["116.500000,39.100000"])
        with self.assertRaises(ValueError):
            amap_url(dict(args, waypoint="91,999"))

    def test_basemap(self):
        query = dict(operation="basemap", key="TESTONLY", location="116.4,39.9",
                     width=650, height=420, zoom=14, scale=2)
        u = urlsplit(amap_url(query))
        self.assertEqual(u.hostname, "restapi.amap.com")
        self.assertEqual(u.path, "/v3/staticmap")
        self.assertEqual(parse_qs(u.query)["size"], ["650*420"])
        for invalid in [dict(width=1025), dict(height=0), dict(zoom=18), dict(scale=3)]:
            with self.assertRaises(ValueError):
                amap_url({**query, **invalid})

    def test_requests(self):
        for operation in ["walking", "bicycling", "driving"]:
            u = urlsplit(amap_url(dict(operation=operation, key="TESTONLY", origin="116.4,39.9", destination="116.5,39.97")))
            self.assertEqual(u.hostname, "restapi.amap.com")
            self.assertEqual(u.path, "/v5/direction/" + operation)
            self.assertEqual(parse_qs(u.query)["show_fields"], ["cost,polyline"])
        u = urlsplit(amap_url(dict(operation="nearby", category="cafe", key="TESTONLY", location="116.4,39.9")))
        self.assertEqual(u.path, "/v5/place/around")
        self.assertEqual(parse_qs(u.query)["types"], ["050500|050600"])

    def test_invalid_locations(self):
        for location in ["nan,3", "2,inf", "190,0", "0,-91", "116,40&key="]:
            with self.assertRaises(ValueError):
                amap_url(dict(key="TESTONLY", operation="nearby", category="grid", location=location))

    def test_origin_and_mock_upstream(self):
        handler = App.__new__(App)
        handler.server = SimpleNamespace(server_port=8765)
        handler.path = "/amap"
        handler.headers = Message()
        handler.headers["Host"] = "127.0.0.1:8765"
        handler.headers["Content-Type"] = "application/json"
        handler.headers["Origin"] = "https://example.org"
        body = b'{"operation":"nearby","key":"TESTONLY","location":"116.4,39.9","category":"grid"}'
        handler.headers["Content-Length"] = str(len(body))
        handler.rfile = BytesIO(body)
        handler.wfile = BytesIO()
        handler.send_error = Mock()
        handler.send_response = Mock()
        handler.send_header = Mock()
        handler.end_headers = Mock()
        with patch("serve.build_opener") as factory:
            handler.do_POST()
            handler.send_error.assert_called_once_with(403)
            factory.assert_not_called()
            handler.headers.replace_header("Origin", "http://127.0.0.1:8765")
            factory.return_value.open.return_value = BytesIO(b'{"status":"1","pois":[]}')
            handler.do_POST()
            handler.send_response.assert_called_once_with(200)
            self.assertEqual(handler.wfile.getvalue(), b'{"status":"1","pois":[]}')
            body = (b'{"operation":"basemap","key":"TESTONLY","location":"116.4,39.9",'
                    b'"scale":2,"zoom":14,"width":600,"height":400}')
            handler.headers.replace_header("Content-Length", str(len(body)))
            handler.rfile = BytesIO(body)
            handler.wfile = BytesIO()
            upstream = BytesIO(b"\x89PNG\r\n\x1a\n")
            upstream.headers = Message()
            upstream.headers["Content-Type"] = "image/png"
            factory.return_value.open.return_value = upstream
            handler.do_POST()
            handler.send_header.assert_any_call("Content-Type", "image/png")
            self.assertEqual(handler.wfile.getvalue(), b"\x89PNG\r\n\x1a\n")

