const currentPath = window.location.pathname;
const pathPrefix = currentPath.includes('/website%20pages/about/') || currentPath.includes('/website%20pages/liturgy/')
  ? '../../'
  : currentPath.includes('/website%20pages/')
    ? '../'
    : '';

const navbarFallback = `
<header class="site-header">
  <a class="site-brand" data-href="./" href="./" aria-label="St. Mary's Syro-Malabar Catholic Church home">
    <img data-src="images/navbarImage.png" src="images/navbarImage.png" alt="St. Mary's Syro-Malabar Catholic Church">
  </a>
  <input class="menu-checkbox" type="checkbox" id="menu-toggle" aria-label="Open navigation menu">
  <label class="menu-button" for="menu-toggle"><span></span><span></span><span></span></label>
  <nav class="site-nav" aria-label="Main navigation">
    <a data-page="home" data-href="./" href="./">Home</a>
    <details class="nav-dropdown">
      <summary>About</summary>
      <div class="dropdown-menu">
        <a data-page="parish-history" data-section="about" data-href="website%20pages/about/parish-history" href="website%20pages/about/parish-history">Parish History</a>
        <a data-page="diocese-history" data-section="about" data-href="website%20pages/about/diocese-history" href="website%20pages/about/diocese-history">Diocese History</a>
        <a data-page="syro-malabar-church" data-section="about" data-href="website%20pages/about/syro-malabar-church" href="website%20pages/about/syro-malabar-church">Syro-Malabar Church</a>
        <a data-page="our-parish-vicar" data-section="about" data-href="website%20pages/about/our-parish-vicar" href="website%20pages/about/our-parish-vicar">Our Parish Vicar</a>
        <a data-page="bulletins" data-section="about" data-href="website%20pages/about/bulletins" href="website%20pages/about/bulletins">Bulletins</a>
      </div>
    </details>
    <details class="nav-dropdown">
      <summary>Liturgy</summary>
      <div class="dropdown-menu">
        <a data-page="liturgical-books" data-section="liturgy" data-href="website%20pages/liturgy/liturgical-books" href="website%20pages/liturgy/liturgical-books">Liturgical Books</a>
        <a data-page="sacraments" data-section="liturgy" data-href="website%20pages/liturgy/sacraments" href="website%20pages/liturgy/sacraments">Sacraments</a>
      </div>
    </details>
    <a data-href="./#mass-times" href="./#mass-times">Mass Schedule</a>
    <a data-page="ministries" data-href="website%20pages/ministries" href="website%20pages/ministries">Ministries</a>
    <a data-page="contact" data-href="website%20pages/contact" href="website%20pages/contact">Contact</a>
    <a class="nav-button" href="https://stthomas.parishon.net/charlotte/site/login" target="_blank" rel="noopener noreferrer">Parish On Net</a>
  </nav>
</header>`;

async function loadNavbar() {
  const navbarMount = document.getElementById('navbar');

  if (!navbarMount) {
    return;
  }

  try {
    const response = await fetch(`${pathPrefix}navbar.html`);

    if (!response.ok) {
      throw new Error('Navbar file could not be loaded.');
    }

    navbarMount.innerHTML = await response.text();
  } catch {
    navbarMount.innerHTML = navbarFallback;
  }

  navbarMount.querySelectorAll('[data-href]').forEach((link) => {
    link.setAttribute('href', `${pathPrefix}${link.dataset.href}`);
  });

  navbarMount.querySelectorAll('[data-src]').forEach((image) => {
    image.setAttribute('src', `${pathPrefix}${image.dataset.src}`);
  });

  const currentPage = document.body.dataset.page;
  const currentSection = document.body.dataset.section;

  navbarMount.querySelectorAll('[data-page]').forEach((link) => {
    if (link.dataset.page === currentPage) {
      link.classList.add('active');
      link.closest('.nav-dropdown')?.classList.add('active');
    }
  });

  if (currentSection) {
    const sectionMenu = navbarMount.querySelector(`[data-section="${currentSection}"]`)?.closest('.nav-dropdown');
    sectionMenu?.classList.add('active');
  }

  initNavbarDropdowns(navbarMount);
}

function initNavbarDropdowns(navbarMount) {
  const dropdowns = navbarMount.querySelectorAll('.nav-dropdown');

  dropdowns.forEach((dropdown) => {
    dropdown.addEventListener('toggle', () => {
      if (!dropdown.open) {
        return;
      }

      dropdowns.forEach((otherDropdown) => {
        if (otherDropdown !== dropdown) {
          otherDropdown.removeAttribute('open');
        }
      });
    });
  });

  document.addEventListener('click', (event) => {
    if (navbarMount.contains(event.target)) {
      return;
    }

    dropdowns.forEach((dropdown) => {
      dropdown.removeAttribute('open');
    });
  });
}

function initRevealAnimations() {
  const revealItems = document.querySelectorAll('.reveal');

  if (!('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
    return;
  }

  const revealOnScroll = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealOnScroll.unobserve(entry.target);
      }
    });
  }, {
    rootMargin: '0px 0px -8% 0px',
    threshold: 0.01
  });

  revealItems.forEach((item) => {
    revealOnScroll.observe(item);
  });
}

async function loadAnnouncementText() {
  const announcementText = document.getElementById('announcement-text');
  const announcementTicker = document.getElementById('announcements');

  if (!announcementText) {
    return;
  }

  try {
    const response = await fetch(`${pathPrefix}announcements-scroll-homepage.txt?v=${Date.now()}`, {
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Announcement file could not be loaded.');
    }

    const text = (await response.text()).trim();

    if (text) {
      announcementText.textContent = text;
    } else {
      announcementTicker?.setAttribute('hidden', '');
    }
  } catch {
    announcementTicker?.setAttribute('hidden', '');
  }
}

function loadSyroCalendarScript() {
  const scriptSrc = 'https://syrocalendar.com/API/SyroCalendar.min.1.0.2.js';

  if (window.__syroCalendarScriptPromise) {
    return window.__syroCalendarScriptPromise;
  }

  const existingScript = document.querySelector(`script[src="${scriptSrc}"]`);

  window.__syroCalendarScriptPromise = new Promise((resolve, reject) => {
    if (window.SyroCalendar_GetEvents_TableForm) {
      resolve();
      return;
    }

    const script = existingScript || document.createElement('script');
    const loadingTimeout = window.setTimeout(() => {
      reject(new Error('SyroCalendar script timed out.'));
    }, 10000);

    script.addEventListener('load', () => {
      window.clearTimeout(loadingTimeout);
      script.dataset.syroCalendarLoaded = 'true';
      resolve();
    }, { once: true });

    script.addEventListener('error', () => {
      window.clearTimeout(loadingTimeout);
      reject(new Error('SyroCalendar script could not be loaded.'));
    }, { once: true });

    if (!existingScript) {
      script.src = scriptSrc;
      script.async = true;
      document.head.appendChild(script);
    } else if (script.dataset.syroCalendarLoaded === 'true') {
      window.clearTimeout(loadingTimeout);
      resolve();
    }
  });

  return window.__syroCalendarScriptPromise;
}

function initSyroCalendarWidgets() {
  const readingsWidget = document.getElementById('SyroCalendar_LiturgicalReadings_Eng');
  const eventsWidget = document.getElementById('SyroCalendar_Events_TableForm');

  if (!readingsWidget && !eventsWidget) {
    return;
  }

  const unavailableText = 'Liturgical information is currently unavailable.';
  const widgetLoadTimeout = 20000;
  const widgets = [readingsWidget, eventsWidget].filter(Boolean);
  const initialTextByWidget = new Map();

  widgets.forEach((widget) => {
    initialTextByWidget.set(widget, widget.textContent.trim());
    widget.classList.add('is-loading');
  });

  const hasLoadedContent = (widget) => {
    const text = widget.textContent.trim();
    return text && text !== initialTextByWidget.get(widget) && text !== unavailableText;
  };

  const showUnavailable = (widget) => {
    if (!widget || hasLoadedContent(widget)) {
      return;
    }

    widget.classList.remove('is-loading');
    widget.classList.add('syro-widget-error');
    widget.textContent = unavailableText;
  };

  widgets.forEach((widget) => {
    const observer = new MutationObserver(() => {
      if (hasLoadedContent(widget)) {
        widget.classList.remove('is-loading', 'syro-widget-error');
        observer.disconnect();
      }
    });

    observer.observe(widget, {
      childList: true,
      characterData: true,
      subtree: true
    });
  });

  loadSyroCalendarScript()
    .then(() => {
      if (window.FetchData) {
        window.FetchData();
      }

      if (window.SyroCalendar_GetEvents_TableForm) {
        window.SyroCalendar_GetEvents_TableForm();
      } else {
        showUnavailable(eventsWidget);
      }

      window.setTimeout(() => {
        widgets.forEach(showUnavailable);
      }, widgetLoadTimeout);
    })
    .catch(() => {
      widgets.forEach(showUnavailable);
    });
}

loadNavbar();
initRevealAnimations();
loadAnnouncementText();
initSyroCalendarWidgets();
