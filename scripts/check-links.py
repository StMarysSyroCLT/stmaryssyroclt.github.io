"""Check that every link, image, script and stylesheet in site/ points at a file that exists.

Run from the repo folder:  python3 scripts/check-links.py
Exits with an error listing each broken link. Links to other websites, email and phone
links, and links built by JavaScript are not checked.
"""
import html.parser
import os
import re
import sys
import urllib.parse

SITE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site")
SKIP = re.compile(r"^(https?:|mailto:|tel:|data:|javascript:|#|\$\{)", re.I)


class LinkParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("href", "src", "action") and value:
                self.links.append((self.getpos()[0], value))
            if name == "content" and value and "url=" in value.lower():
                self.links.append((self.getpos()[0], value.split("=", 1)[1].strip()))


def resolves(page_dir, link):
    path = urllib.parse.unquote(urllib.parse.urlparse(link).path)
    if not path:
        return True
    target = os.path.join(SITE, path.lstrip("/")) if path.startswith("/") else os.path.join(page_dir, path)
    target = os.path.normpath(target)
    if os.path.isdir(target):
        return os.path.isfile(os.path.join(target, "index.html"))
    return os.path.isfile(target) or os.path.isfile(target + ".html")


def css_links(text):
    return [(text.count("\n", 0, m.start()) + 1, m.group(1)) for m in re.finditer(r"url\(\s*['\"]?([^'\")]+)", text)]


broken = []
for folder, _, files in os.walk(SITE):
    for name in files:
        path = os.path.join(folder, name)
        if name.endswith(".html"):
            parser = LinkParser()
            with open(path, encoding="utf-8") as f:
                parser.feed(f.read())
            links = parser.links
        elif name.endswith(".css"):
            with open(path, encoding="utf-8") as f:
                links = css_links(f.read())
        else:
            continue
        for line, link in links:
            if not SKIP.match(link) and not resolves(folder, link):
                broken.append(f"{os.path.relpath(path, SITE)}:{line}  {link}")

if broken:
    print("Broken links:\n  " + "\n  ".join(broken))
    sys.exit(1)
print("All links in site/ point at existing files.")
