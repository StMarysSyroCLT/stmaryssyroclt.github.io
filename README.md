# St. Mary's Syro-Malabar Catholic Church, Charlotte

The parish website, live at **https://stmarysyroclt.org**, plus the admin pages used to prepare and send the weekly announcement email.

It's a plain HTML, CSS and JavaScript site with no build step, published by GitHub Pages.

## Folders

| Folder | What it is | Published? |
| --- | --- | --- |
| `site/` | Everything on the website | Yes: this is the website |
| `site/about/`, `site/liturgy/` | Public pages (`/about/parish-history`, …) | Yes |
| `site/assets/` | Shared CSS, JavaScript and the menu (`partials/navbar.html`) | Yes |
| `site/images/`, `site/bulletins/` | Photos and bulletin PDFs | Yes |
| `site/admin/` | Admin pages (sign-in required) | Yes |
| `site/website pages/` | Redirects from the site's old addresses | Yes |
| `apps-script/` | Copy of the Google Apps Script that sends email and manages the DL | No |
| `firebase/` | Copy of the Firestore security rules | No |
| `scripts/` | Local preview server and link checker | No |
| `tests/` | Browser tests: what they check is in `tests/README.md` | No |
| `.github/workflows/` | Publishing and checks | No |

Page addresses leave out `.html`: `site/about/parish-history.html` is served at `/about/parish-history`. Links inside the site use root-relative paths (`/images/…`, `/assets/…`).

## Previewing locally

```bash
python3 scripts/serve-local.py
```

Then open http://localhost:8000/. To check every link points at a real file:

```bash
python3 scripts/check-links.py
```

## Publishing

Merging into `main` publishes the site. The **Deploy site** workflow runs three jobs, shown as three boxes under the Actions tab: **test** (link check and website tests), then **build** (packages `site/`), then **deploy** (publishes it). Pull requests get the same checks, so a problem shows up before merging. To run the tests yourself, see `tests/README.md`.

Changes go through a pull request, so someone can look at them before they're live.

## Common edits

- **Homepage scrolling announcement:** edit `site/announcements-scroll-homepage.txt`.
- **Add a bulletin:**
  1. Upload the PDF to `site/bulletins/`.
  2. Add a link in `site/about/bulletins.html`, encoding spaces and symbols in the file name, for example `/bulletins/Weekly%20Schedule%20%2806%3A01%3A2026%20-%2006%3A07%3A2026%29.pdf`.
- **Menu:** edit `site/assets/partials/navbar.html`, and its backup copy at the top of `site/assets/js/site.js`, used if the menu file can't load.

## Admin pages

`/admin/` signs in with Google through Firebase. Only accounts listed in the Firestore `adminAllowlist` collection get in.

### Email and contacts (Apps Script)

The weekly email and the DL / Contacts page use the **v1.1 Admin Page Gmail** Apps Script project, owned by `secretary@stmarysyroclt.org`. `apps-script/` is a copy of it. Changes there do nothing until they're applied in Apps Script:

1. Paste `apps-script/Code.gs` into the project's `Code.gs`. If `apps-script/appsscript.json` changed, paste it too (Project Settings → Show "appsscript.json").
2. **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy.** Saving alone doesn't update the live script. The web app URL (in `site/admin/js/gmail-draft-config.js`) stays the same.
3. If the permissions in `appsscript.json` changed, Google doesn't ask again on its own:
   1. Remove the app's access for the secretary account at https://myaccount.google.com/connections.
   2. Open the web app URL while signed in as the secretary, and approve.

The script only replies to the site's own addresses (`ALLOWED_ORIGINS`). To test the admin pages locally, temporarily add `"http://localhost:8000"` there and redeploy.

### Firestore rules

`firebase/firestore.rules` is a copy of the rules in the Firebase console (Firestore → Rules). Keep the two in step when either changes.
