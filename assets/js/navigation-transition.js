/* Keep the takeoff visible across same-origin page loads with a shared clock. */
(() => {
  const stylesheet = document.querySelector('link[data-navigation-transition]');
  if (!stylesheet?.sheet) return;

  const siteRoot = new URL('../../', document.currentScript.src);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const arrivalKey = 'portfolio-navigation-flight';
  const duration = 640;
  const giveUpDelay = 15_000;
  // Give the departing page a frame to paint its cover before starting navigation.
  const departureDelay = 42;
  let stopCurrentFlight;
  let navigating = false;

  function isPortfolioPage(url) {
    if (url.origin !== siteRoot.origin || !url.pathname.startsWith(siteRoot.pathname)) return false;
    const relative = url.pathname.slice(siteRoot.pathname.length);
    return !relative || relative === 'index.html' || /^(?:fr|en|paco-showcase)\/(?:[^?#]*\.html)?$/.test(relative);
  }

  function destinationKey(url, context) {
    let path = url.pathname.replace(/\/index\.html$/, '/');
    if (path === siteRoot.pathname) {
      path += context.sessionStorage.getItem('portfolio-language') === 'fr' ? 'fr/' : 'en/';
    }
    return path + url.search;
  }

  function recordArrival(destination, context, startedAt) {
    try {
      context.sessionStorage.setItem(arrivalKey, JSON.stringify({
        destination: destinationKey(destination, context),
        startedAt,
      }));
    } catch (_) {
      // The link remains usable when session storage is unavailable.
    }
  }

  function takeArrival() {
    try {
      const session = window.sessionStorage;
      const arrival = JSON.parse(session.getItem(arrivalKey));
      if (!Number.isFinite(arrival?.startedAt) || Date.now() - arrival.startedAt > giveUpDelay) {
        session.removeItem(arrivalKey);
        return null;
      }
      if (arrival.destination === destinationKey(new URL(location.href), window)) {
        session.removeItem(arrivalKey);
        return arrival;
      }
    } catch (_) {
      // A direct load can play its own animation without a handoff.
    }
    return null;
  }

  function showFlight(targetDocument, startedAt, departing = false) {
    const layer = targetDocument.createElement('div');
    layer.className = 'navigation-takeoff';
    if (departing) layer.classList.add('navigation-takeoff--departing');
    layer.setAttribute('aria-hidden', 'true');
    const elapsed = Math.min(duration, Math.max(0, Date.now() - startedAt));
    layer.style.setProperty('--takeoff-duration', `${duration}ms`);
    layer.style.setProperty('--takeoff-offset', `${-elapsed}ms`);
    layer.innerHTML = `
      <div class="takeoff-stage">
        <div class="takeoff-runway"></div>
        <div class="takeoff-shadow"></div>
        <div class="takeoff-plane">
          <div class="takeoff-tail"></div>
          <div class="takeoff-gear"></div>
          <div class="takeoff-fuselage"></div>
          <div class="takeoff-wing"></div>
          <div class="takeoff-engine"></div>
        </div>
      </div>`;
    targetDocument.body.prepend(layer);
    return () => layer.remove();
  }

  function revealWhenReady(startedAt, reveal) {
    const waitForFlight = () => {
      const remaining = Math.max(0, duration - (Date.now() - startedAt));
      window.setTimeout(reveal, remaining);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', waitForFlight, { once: true });
    } else {
      waitForFlight();
    }
  }

  function followLink(link, destination, targetDocument) {
    // A detached link preserves browser referrer rules without a second tracked click.
    const nativeLink = targetDocument.createElement('a');
    nativeLink.href = destination.href;
    nativeLink.rel = link.rel;
    nativeLink.referrerPolicy = link.relList.contains('noreferrer') ? 'no-referrer' : link.referrerPolicy;
    nativeLink.click();
  }

  function startDeparture(link, destination, targetDocument, sameDocument = false) {
    const context = targetDocument.defaultView;
    const startedAt = Date.now();
    const reveal = showFlight(targetDocument, startedAt, true);
    const continues = !sameDocument && isPortfolioPage(destination);
    if (sameDocument) targetDocument.documentElement.classList.add('takeoff-jump');
    const departure = context.setTimeout(() => {
      if (continues) recordArrival(destination, context, startedAt);
      followLink(link, destination, targetDocument);
    }, sameDocument || continues ? departureDelay : duration);

    function stop() {
      context.clearTimeout(departure);
      context.clearTimeout(cleanup);
      targetDocument.documentElement.classList.remove('takeoff-jump');
      reveal();
      if (context === window) navigating = false;
    }

    // A stalled navigation or a PDF that the browser downloads can leave this page active.
    const cleanup = context.setTimeout(stop, sameDocument ? duration : giveUpDelay);
    return stop;
  }

  function openWithFlight(link, destination) {
    let rules;
    try {
      rules = Array.from(stylesheet.sheet.cssRules, (rule) => rule.cssText).join('\n');
    } catch (_) {
      return false;
    }

    const tab = window.open('about:blank', '_blank');
    if (!tab) return false;

    try {
      tab.opener = null;
      const page = tab.document;
      const meta = page.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1';
      page.head.append(meta);
      page.title = document.documentElement.lang.startsWith('fr') ? 'Chargement…' : 'Loading…';
      const style = page.createElement('style');
      style.textContent = rules;
      page.head.append(style);
      startDeparture(link, destination, page);
    } catch (_) {
      tab.close();
      return false;
    }
    return true;
  }

  const arrival = takeArrival();
  const historyNavigation = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
  if (!historyNavigation && !reducedMotion.matches) {
    if (arrival) document.documentElement.classList.add('takeoff-arrival');
    const startedAt = arrival?.startedAt ?? Date.now();
    const reveal = showFlight(document, startedAt);
    stopCurrentFlight = reveal;
    revealWhenReady(startedAt, reveal);
  }

  window.addEventListener('click', (event) => {
    if (event.defaultPrevented || reducedMotion.matches || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') || link.classList.contains('skip-link')) return;
    const destination = new URL(link.href);
    if (!['http:', 'https:'].includes(destination.protocol)) return;
    if (link.target && !['_self', '_blank'].includes(link.target.toLowerCase())) return;
    if (navigating) {
      event.preventDefault();
      return;
    }

    if (link.target.toLowerCase() === '_blank') {
      if (openWithFlight(link, destination)) event.preventDefault();
      return;
    }

    event.preventDefault();
    stopCurrentFlight?.();
    navigating = true;
    const sameDocument = destination.origin === location.origin &&
      destination.pathname === location.pathname && destination.search === location.search &&
      (destination.hash || link.getAttribute('href').startsWith('#'));
    stopCurrentFlight = startDeparture(link, destination, document, sameDocument);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) stopCurrentFlight?.();
  });
})();
