#!/usr/bin/env python3
"""Minimal Cloud and Engine APIs for the published-store Docker smoke test."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import sys
from urllib.parse import urlsplit


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/cloud/public/storefronts/resolve":
            self.reply(200, {"tenant_id": "site-smoke", "slug": "airtime"})
        elif path.endswith("/Storefront%20Settings"):
            self.reply(200, {"data": [{
                "business_name": "Airtime QA",
                "storefront_slug": "airtime",
                "hero_title": "Buy Airtime",
                "hero_description": "Choose airtime",
                "status": "published",
            }]})
        elif path.endswith("/Storefront%20Product"):
            self.reply(200, {"data": [{
                "name": "row-1",
                "product_id": "p1",
                "product_name": "Safaricom Credit",
                "description": "Credit for your phone",
                "available": 1,
                "pack_sizes_json": [{
                    "id": "bamba-100",
                    "label": "Bamba 100",
                    "price": 95,
                    "available": True,
                }],
            }]})
        elif path.endswith("/Customer%20Flow"):
            self.reply(200, {"data": [{
                "name": "flow-row-1",
                "flow_id": "order-flow",
                "flow_version": 1,
                "flow_type": "product_order",
                "title": "Place an order",
                "description": "Tell us where to reach you.",
                "fields_json": [{"id": "contact_phone", "label": "Phone", "type": "phone", "required": True}],
            }]})
        else:
            self.reply(404, {"error": "not_found", "path": self.path})

    def reply(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        pass


port = int(sys.argv[1]) if len(sys.argv) > 1 else 18089
ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
