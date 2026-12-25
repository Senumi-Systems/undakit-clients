#!/usr/bin/env python3
"""Crawl a published storefront HTML response and follow its product links."""
from html.parser import HTMLParser
import sys
from urllib.error import HTTPError
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

USER_AGENT = "HojaDiscoverabilityAudit/1.0"


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title_open = False
        self.title = []
        self.text = []
        self.links = []
        self.meta = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.title_open = True
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "meta" and (attrs.get("name") in {"description", "twitter:title", "twitter:description"} or attrs.get("property", "").startswith("og:")):
            self.meta.append(attrs)

    def handle_endtag(self, tag):
        if tag == "title":
            self.title_open = False

    def handle_data(self, data):
        if self.title_open:
            self.title.append(data)
        if data.strip():
            self.text.append(data.strip())


def fetch(url):
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"})
    try:
        with urlopen(request, timeout=15) as response:
            body = response.read(1_000_000).decode("utf-8", "replace")
            return response.status, response.headers.get("Content-Type", ""), body
    except HTTPError as error:
        return error.code, error.headers.get("Content-Type", ""), error.read(1_000_000).decode("utf-8", "replace")


def main(home):
    parsed_home = urlparse(home)
    status, content_type, body = fetch(home)
    parser = PageParser()
    parser.feed(body)
    print(f"{status} {content_type} {home} title={''.join(parser.title).strip()!r}")
    same_host_products = []
    for link in parser.links:
        candidate = urljoin(home, link)
        parsed = urlparse(candidate)
        if parsed.netloc == parsed_home.netloc and parsed.path.startswith("/products/"):
            same_host_products.append(candidate)
    if not same_host_products:
        print("NO_PRODUCT_LINKS_IN_HTML")
        return 0 if status == 200 else 1
    for product_url in dict.fromkeys(same_host_products):
        product_status, product_type, product_body = fetch(product_url)
        product_parser = PageParser()
        product_parser.feed(product_body)
        text = " ".join(product_parser.text)
        print(f"{product_status} {product_type} {product_url} title={''.join(product_parser.title).strip()!r} name_in_html={'Safaricom Credit' in text} price_in_html={'KSh 95' in text}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1] if len(sys.argv) > 1 else "https://airtime.mradiafrica.com/"))
