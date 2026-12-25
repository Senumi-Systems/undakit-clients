#!/usr/bin/env python3
"""Verify the built Hoja container routes and public HTML responses."""
import os
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser

port = os.environ.get("HOJA_SMOKE_HTTP_PORT", "18088")
base = f"http://127.0.0.1:{port}"


class CrawlParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.text = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href", "")
            if href.startswith("/products/"):
                self.links.append(href)

    def handle_data(self, data):
        if data.strip():
            self.text.append(data.strip())


def get(host, path, expected, user_agent="HojaAuditCrawler/1.0"):
    request = urllib.request.Request(base + path, headers={"Host": host, "User-Agent": user_agent})
    try:
        response = urllib.request.urlopen(request, timeout=3)
        status, content_type, body = response.status, response.headers.get("Content-Type", ""), response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        status, content_type, body = error.code, error.headers.get("Content-Type", ""), error.read().decode("utf-8", "replace")
    assert status == expected, f"{host}{path}: status {status}, expected {expected}: {body[:180]!r}"
    print(f"{host}{path}: {status} {content_type} ({len(body)} bytes)")
    return content_type, body


for _ in range(40):
    try:
        get("app.mradiafrica.com", "/", 200)
        break
    except Exception:
        time.sleep(0.25)
else:
    raise SystemExit("container did not become ready")

_, app_html = get("app.mradiafrica.com", "/", 200)
assert "Hoja by Undakit" in app_html
_, apex_html = get("mradiafrica.com", "/", 200)
assert "Hoja by Undakit" in apex_html

_, store_html = get("airtime.mradiafrica.com", "/", 200)
assert "<title>Airtime QA</title>" in store_html
assert 'rel="canonical" href="http://airtime.mradiafrica.com/"' in store_html
assert 'property="og:title" content="Airtime QA"' in store_html
assert "Safaricom Credit" in store_html and "KSh 95" in store_html
assert "Amount charged: KSh 95" in store_html
assert 'id="hoja-ssr-storefront"' in store_html and '"tenant_id":"site-smoke"' in store_html
assert '"flow_id":"order-flow"' in store_html
assert "/assets/" in store_html

# A small crawler follows the product link found in the homepage HTML and
# checks that its detail page is also crawlable without executing JavaScript.
home_crawler = CrawlParser()
home_crawler.feed(store_html)
assert home_crawler.links, "crawler did not find a product link in the store HTML"
product_type, product_crawl_html = get("airtime.mradiafrica.com", home_crawler.links[0], 200)
product_crawler = CrawlParser()
product_crawler.feed(product_crawl_html)
parsed_text = " ".join(product_crawler.text)
assert "Safaricom Credit" in parsed_text and "KSh 95" in parsed_text
print(f"CRAWL: home 200; followed {home_crawler.links[0]} -> product 200; parsed product name and KSh 95")

product_path = "/products/safaricom-credit--p1"
_, product_html = get("shop.example.com", product_path, 200)
assert "<title>Safaricom Credit | Airtime QA</title>" in product_html
assert 'property="og:type" content="product"' in product_html
assert "Bamba 100" in product_html and "Amount charged: KSh 95" in product_html and "Available" in product_html
assert "shop.example.com/products/safaricom-credit--p1" in product_html
assert 'id="hoja-ssr-storefront"' in product_html

content_type, robots = get("shop.example.com", "/robots.txt", 200)
assert "text/plain" in content_type and "Sitemap: http://shop.example.com/sitemap.xml" in robots
content_type, sitemap = get("shop.example.com", "/sitemap.xml", 200)
assert "application/xml" in content_type and "http://shop.example.com/" in sitemap
assert "http://shop.example.com/products/safaricom-credit--p1" in sitemap

for path in ("/unknown-one", "/products/missing--p0", "/anything/deeper/not-found"):
    _, missing = get("shop.example.com", path, 404)
    assert "Airtime QA" in missing and "Browse the store" in missing

content_type, preview = get("shop.example.com", "/_hoja-preview.svg?product=p1", 200)
assert "image/svg+xml" in content_type and "Safaricom Credit" in preview and "Airtime QA" in preview
print("PASS: app/apex SPA, published/custom-domain SSR, product detail, robots, sitemap, three branded 404s, and generated preview SVG")
