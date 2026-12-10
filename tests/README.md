# Website tests

These tests open the website in a real browser (Chrome, run by [Playwright](https://playwright.dev)) and check that visitors see what they should. They run on every pull request and again before each deploy. If any fails, the change doesn't go live.

## What's checked, and why

Each test protects something a parishioner, volunteer or the secretary relies on. Broken links to files are caught separately, by the link check (`scripts/check-links.py`), so the tests don't repeat it.

### Every public page

These pages are listed in `tests/pages.js`: Home, Parish History, Diocese History, Syro-Malabar Church, Our Parish Vicar, Bulletins, Liturgical Books, Sacraments, Ministries and Contact.

| Check | Why it matters |
| --- | --- |
| **The page opens, with the right title and heading** | People and Google find pages by these, and the title is what shows in search results and browser tabs. Catches a missing page, or the wrong content after an edit. |
| **The page is styled** | An unstyled page looks broken and untrustworthy. Catches a moved or renamed stylesheet. |
| **No errors from our own code** | One mistake in the shared script breaks the menu and the announcement on every page at once. Errors from outside services, like the liturgical calendar, are ignored. |
| **The full menu is there** (logo, Home, the About and Liturgy pages, Mass Schedule, Ministries, Contact) | The menu is the only way around the site. Catches the shared menu failing to load, or a page dropped from it. |
| **Every picture loads** | Broken images look neglected, and the clergy photos matter to parishioners. Catches renamed or deleted photos. |

### Menu

| Check | Why it matters |
| --- | --- |
| **On a phone, the menu button opens the menu**, and a link in it works | Most visitors are on phones, where the menu is hidden behind this button. Without it, they're stuck on the first page they land on. |
| **"Mass Schedule" jumps to the schedule** on the home page | Mass times are the most-wanted information on the site, and this is the menu's shortcut to them. |

### Home page

| Check | Why it matters |
| --- | --- |
| **The banner photo loads** | It's the first impression. The per-page picture check can't see it, because it's a background image. |
| **The scrolling announcement matches `site/announcements-scroll-homepage.txt`** (hidden if the file is empty) | Volunteers edit this file each week and expect it on the home page. Catches edits that never appear. |
| **The Holy Qurbana schedule shows Sunday times** | The weekly schedule is the core information visitors come for. Catches the table being deleted or emptied by mistake. |

### Contact page

| Check | Why it matters |
| --- | --- |
| **The phone number, email and street address are there** | People need to reach the parish, sometimes urgently, for sacraments or pastoral care. Catches contact details lost in an edit. |

### Addresses

| Check | Why it matters |
| --- | --- |
| **Old addresses** (like `/website pages/contact.html`) **go to the new pages** | Google results, bookmarks and links shared in messages still use them. |
| **A mistyped address shows our own "page not found" page**, with the menu | A lost visitor gets a way back into the site instead of a dead end. |
| **The logo the weekly emails use is still at `/images/navbarImage.png`** | Every email ever sent loads the logo from that exact address. The link check wouldn't notice a rename, because the site would just link to the new name, but every past email would show a broken image. |
| **Behind-the-scenes files aren't on the website** (Apps Script code, Firebase rules, helper scripts, READMEs, test setup) | Keeps how the email and contacts tools work out of public view. Catches the publishing setup reverting to publishing the whole repo. |

### Admin pages (without signing in)

| Check | Why it matters |
| --- | --- |
| **The login page opens with the "Sign in with Google" button** | Without it, nobody can prepare or send the weekly email. |
| **New Announcement, Preview & Send and DL / Contacts send signed-out visitors to the login page** | This is the only gate in front of the email and contacts tools. |
| **Admin pages go blank if another website shows them inside a frame** | Protects against tricks that get a signed-in admin to click buttons on a hidden admin page. |

## What isn't checked automatically

These need a real Google account or real email, so check them by hand after admin changes:

- Signing in, and the allowlist that decides who gets in.
- Creating an announcement and the schedule picture.
- Preview & Send: the pop-up, editing, and actually sending the email.
- DL / Contacts: loading, adding, editing and removing people. These change the secretary account's real Google Contacts.
- The liturgical calendar on the home page, which comes from an outside website.
- How things look, beyond "it loaded". The tests don't compare screenshots.

## Running them on your computer

You need Node.js. Then, the first time:

```bash
npm install
```

```bash
npx playwright install chromium
```

After that, to run them:

```bash
npm test
```

This starts the local preview server by itself, runs every test, and lists what passed or failed.

## Adding a page

Add it to `tests/pages.js` with its address, title and main heading. Every per-page check above then covers it automatically.
