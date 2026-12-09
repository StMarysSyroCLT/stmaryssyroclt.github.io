"""Preview the site locally the way GitHub Pages serves it.

Run from the repo folder:  python3 scripts/serve-local.py
Then open http://localhost:8000/ (or http://localhost:8000/admin/)

It serves the site/ folder, like GitHub Pages:
- an address without ".html" serves the matching file (/about/parish-history -> about/parish-history.html);
- an address that doesn't exist shows site/404.html.
Only this computer can reach it (127.0.0.1).

Email and contacts on the admin pages only work locally if "http://localhost:8000" is added
to ALLOWED_ORIGINS in the admin Apps Script (apps-script/Code.gs) and redeployed.
"""
import http.server
import os
import urllib.parse

PORT = 8000
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def translate_path(self, path):
        local = super().translate_path(path)
        url_path = urllib.parse.urlparse(path).path

        # "/about/parish-history" -> about/parish-history.html, when that file exists.
        if not os.path.exists(local) and not os.path.splitext(url_path)[1] and os.path.isfile(local + ".html"):
            return local + ".html"

        return local

    def send_error(self, code, message=None, explain=None):
        # Show the site's own 404 page, like GitHub Pages does.
        page = os.path.join(ROOT, "404.html")
        if code == 404 and os.path.isfile(page):
            with open(page, "rb") as f:
                body = f.read()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)
            return
        super().send_error(code, message, explain)


if __name__ == "__main__":
    print(f"Serving {ROOT} at http://localhost:{PORT}/ (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
