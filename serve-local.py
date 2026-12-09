"""Preview the site locally the way GitHub Pages serves it.

Run from the repo folder:  python3 serve-local.py
Then open http://localhost:8000/admin/

Like GitHub Pages, an address without ".html" serves the matching file, so
/admin/contacts shows admin/contacts.html. Python's plain http.server can't do that,
and the admin pages link without ".html". Only this computer can reach it (127.0.0.1).
Email and contacts on the admin pages only work locally if "http://localhost:8000" is added
to ALLOWED_ORIGINS in the admin Apps Script (admin/apps-script/gmail-draft.gs) and redeployed.
"""
import http.server
import os
import urllib.parse

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def translate_path(self, path):
        local = super().translate_path(path)
        url_path = urllib.parse.urlparse(path).path

        # "/admin/contacts" -> admin/contacts.html, when that file exists.
        if not os.path.exists(local) and not os.path.splitext(url_path)[1] and os.path.isfile(local + ".html"):
            return local + ".html"

        return local


if __name__ == "__main__":
    print(f"Serving {ROOT} at http://localhost:{PORT}/admin/ (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
