// Public website tests. Plain-English descriptions are in tests/README.md.
const { test, expect } = require('@playwright/test');
const pages = require('./pages');

const MENU_LINKS = ['Home', 'Parish History', 'Diocese History', 'Syro-Malabar Church', 'Our Parish Vicar',
  'Bulletins', 'Liturgical Books', 'Sacraments', 'Mass Schedule', 'Ministries', 'Contact'];

// Errors from our own code fail the test; errors from outside services (like the liturgical calendar) don't.
function watchForErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const source = message.location().url || '';
    if (message.type() === 'error' && source.startsWith('http://localhost:8000')) errors.push(message.text());
  });
  return errors;
}

for (const info of pages) {
  test.describe(`${info.path}`, () => {
    test('loads with its title, heading, styles and no errors', async ({ page }) => {
      const errors = watchForErrors(page);
      const response = await page.goto(info.path);
      expect(response.status()).toBe(200);
      await expect(page).toHaveTitle(new RegExp(info.title));
      await expect(page.getByRole('heading', { name: info.heading }).first()).toBeVisible();
      // The site stylesheet loaded if the menu bar is laid out as a header, not plain text.
      const styled = await page.evaluate(() => [...document.styleSheets].some((s) => s.href?.endsWith('/assets/css/site.css') && s.cssRules.length > 0));
      expect(styled).toBe(true);
      await page.waitForLoadState('networkidle');
      expect(errors).toEqual([]);
    });

    test('shows the full menu, with this page highlighted', async ({ page }) => {
      await page.goto(info.path);
      const nav = page.locator('#navbar');
      await expect(nav.getByRole('img', { name: /St. Mary's Syro-Malabar Catholic Church/ })).toBeVisible();
      // Links inside the closed About and Liturgy dropdowns are hidden until opened, so count them by text.
      const linkTexts = await nav.locator('a').evaluateAll((links) => links.map((a) => a.textContent.trim()));
      for (const name of MENU_LINKS) {
        expect(linkTexts, `menu link "${name}"`).toContain(name);
      }
      await expect(nav.locator('a.active', { hasText: info.menu })).toHaveCount(1);
    });

    test('every picture loads', async ({ page }) => {
      await page.goto(info.path);
      await page.waitForLoadState('networkidle');
      // Scroll through so lazy-loaded pictures load too.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); }
      });
      await page.waitForLoadState('networkidle');
      // Wait for each of our pictures to finish loading, then list any that failed.
      const broken = await page.evaluate(async () => {
        const ours = [...document.images].filter((img) => img.src.startsWith(location.origin));
        await Promise.all(ours.map((img) => (img.complete ? null : new Promise((done) => { img.onload = img.onerror = done; }))));
        return ours.filter((img) => img.naturalWidth === 0).map((img) => img.getAttribute('src'));
      });
      expect(broken).toEqual([]);
    });
  });
}

test('every menu link opens a real page', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.locator('#navbar a[href]').evaluateAll((links) => links.map((a) => a.href).filter((h) => h.startsWith(location.origin)));
  expect(hrefs.length).toBeGreaterThanOrEqual(MENU_LINKS.length);
  for (const href of new Set(hrefs)) {
    const response = await request.get(href.split('#')[0]);
    expect(response.status(), href).toBe(200);
  }
});

test.describe('home page', () => {
  test('shows the banner photo', async ({ page, request }) => {
    await page.goto('/');
    const banner = await page.locator('.hero .slide').first().evaluate((el) => getComputedStyle(el).backgroundImage);
    const url = banner.match(/url\("?([^")]+)/)?.[1];
    expect(url).toBeTruthy();
    expect((await request.get(url)).status()).toBe(200);
  });

  test('shows the scrolling announcement from announcements-scroll-homepage.txt', async ({ page, request }) => {
    const fileText = (await (await request.get('/announcements-scroll-homepage.txt')).text()).trim();
    await page.goto('/');
    if (fileText) {
      await expect(page.locator('#announcement-text')).toHaveText(fileText);
    } else {
      await expect(page.locator('#announcements')).toBeHidden();
    }
  });

  test('shows the Holy Qurbana schedule with Sunday times', async ({ page }) => {
    await page.goto('/');
    const schedule = page.locator('#mass-times');
    await expect(schedule.getByRole('heading', { name: 'Holy Qurbana Schedule' })).toBeVisible();
    await expect(schedule.locator('table.schedule-table')).toContainText('Sunday');
    await expect(schedule.locator('table.schedule-table tbody tr')).not.toHaveCount(0);
  });

  test('Mass Schedule in the menu jumps to the schedule', async ({ page }) => {
    await page.goto('/contact');
    await page.locator('#navbar').getByRole('link', { name: 'Mass Schedule', exact: true }).click();
    await expect(page).toHaveURL(/\/#mass-times$/);
    await expect(page.locator('#mass-times')).toBeInViewport();
  });
});

test('every bulletin link opens a PDF', async ({ page, request }) => {
  await page.goto('/about/bulletins');
  const hrefs = await page.locator('a[href^="/bulletins/"]').evaluateAll((links) => links.map((a) => a.href));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    const response = await request.get(href);
    expect(response.status(), href).toBe(200);
    expect(response.headers()['content-type'], href).toContain('pdf');
  }
});

test('contact page has the phone number, email and address', async ({ page }) => {
  await page.goto('/contact');
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible();
  await expect(page.getByText('715 E Arrowood Rd').first()).toBeVisible();
});

test('our parish vicar page shows the clergy photos', async ({ page }) => {
  await page.goto('/about/our-parish-vicar');
  const photos = page.locator('img.vicar-photo');
  expect(await photos.count()).toBeGreaterThan(0);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect(photo).toHaveJSProperty('complete', true);
    expect(await photo.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the menu button opens the menu', async ({ page }) => {
    await page.goto('/');
    const contact = page.locator('#navbar').getByRole('link', { name: 'Contact', exact: true });
    await expect(contact).toBeHidden();
    await page.locator('#navbar .menu-button').click();
    await expect(contact).toBeVisible();
    await contact.click();
    await expect(page).toHaveURL(/\/contact$/);
  });
});

test.describe('old addresses', () => {
  const moved = {
    '/website%20pages/about/parish-history.html': '/about/parish-history',
    '/website%20pages/about/bulletins': '/about/bulletins',
    '/website%20pages/liturgy/sacraments.html': '/liturgy/sacraments',
    '/website%20pages/contact.html': '/contact',
    '/website%20pages/ministries': '/ministries',
  };
  for (const [oldPath, newPath] of Object.entries(moved)) {
    test(`${decodeURIComponent(oldPath)} goes to ${newPath}`, async ({ page }) => {
      await page.goto(oldPath);
      await expect(page).toHaveURL(new RegExp(`${newPath}$`));
    });
  }

  test('.html addresses still work', async ({ request }) => {
    expect((await request.get('/contact.html')).status()).toBe(200);
    expect((await request.get('/about/parish-history.html')).status()).toBe(200);
  });
});

test('an unknown address shows the site\'s own "page not found" page', async ({ page }) => {
  const response = await page.goto('/this-page-does-not-exist');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('heading', { name: "We couldn't find that page" })).toBeVisible();
  await expect(page.locator('#navbar').getByRole('link', { name: 'Home', exact: true })).toBeVisible();
});

test('the logo that weekly emails use is still at its old address', async ({ request }) => {
  const response = await request.get('/images/navbarImage.png');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
});

test('backend files are not published', async ({ request }) => {
  for (const path of ['/apps-script/Code.gs', '/firebase/firestore.rules', '/scripts/serve-local.py', '/README.md', '/package.json']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
