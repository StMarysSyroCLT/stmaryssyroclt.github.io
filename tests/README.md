# Website tests

These tests open the website in a real browser (Chrome, run by [Playwright](https://playwright.dev)) and check that visitors see what they should. They run on every pull request and again before each deploy. If any fails, the change doesn't go live.

## What's checked, in plain English

### Every public page

These pages are listed in `tests/pages.js`: Home, Parish History, Diocese History, Syro-Malabar Church, Our Parish Vicar, Bulletins, Liturgical Books, Sacraments, Ministries and Contact. On each one:

1. **The page opens.** It isn't missing or broken.
2. **It has the right title and heading.** For example, the Contact page says "Contact Us".
3. **It looks right.** The site's styling loads, so it isn't plain unformatted text.
4. **There are no errors in our own code.** Errors from outside services, like the liturgical calendar, are ignored.
5. **The full menu is there.** The logo plus Home, Parish History, Diocese History, Syro-Malabar Church, Our Parish Vicar, Bulletins, Liturgical Books, Sacraments, Mass Schedule, Ministries and Contact.
6. **The menu highlights the page you're on.**
7. **Every picture loads.** No broken-image icons.

### The menu

8. **Every menu link opens a real page.**
9. **On a phone, the menu button opens the menu**, and tapping a link goes to that page.
10. **"Mass Schedule" in the menu jumps to the schedule** on the home page, from any page.

### Home page

11. **The big banner photo loads.**
12. **The scrolling announcement shows exactly what's in `site/announcements-scroll-homepage.txt`.** If the file is empty, the bar is hidden.
13. **The Holy Qurbana schedule is shown**, with Sunday times.

### Other pages

14. **Bulletins: every bulletin link opens a real PDF.**
15. **Contact: the phone number, email and street address are there.**
16. **Our Parish Vicar: every clergy photo loads.**

### Addresses

17. **Old addresses still work.** Links like `/website pages/contact.html` go to the new pages.
18. **Addresses ending in `.html` still work**, for example `/contact.html`.
19. **A mistyped address shows our own "page not found" page**, with the menu, instead of GitHub's error page.
20. **The logo that weekly emails use is still at its old address** (`/images/navbarImage.png`), so emails already sent keep showing it.
21. **Behind-the-scenes files aren't on the website:** the Apps Script code, the Firebase rules, the helper scripts, this README and the test setup.

### Admin pages (without signing in)

22. **The admin login page opens** and shows the "Sign in with Google" button.
23. **New Announcement, Preview & Send and DL / Contacts send signed-out visitors to the login page.** Nobody can see them without signing in.
24. **Admin pages go blank if another website tries to show them inside a frame.** This protects against tricks that get you to click things on a hidden admin page.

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

Add it to `tests/pages.js` with its address, title, main heading and menu label. Every per-page check above then covers it automatically.
