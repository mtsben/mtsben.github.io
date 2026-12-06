/* Load Microsoft Clarity only after explicit consent to session replay. */
(function () {
  "use strict";

  const siteRoot = new URL("../../", document.currentScript.src);
  const config = window.PORTFOLIO_ANALYTICS_CONFIG || {};
  const projectId = config.projectId || "";
  const enabled = /^[a-z0-9]+$/.test(projectId)
    && window.location.hostname === config.hostname;
  const storageKey = "portfolio-clarity-consent-v1";
  const consentLifetime = 180 * 24 * 60 * 60 * 1000;
  let memoryConsent = null;
  let useMemoryConsent = false;
  let started = false;
  let banner;
  let settingsButton;
  let privacyLink;
  let forceOpen = false;

  const copy = {
    fr: {
      title: "Statistiques et rejeu de session",
      description: "Avec votre accord, Microsoft Clarity utilise des cookies pour mesurer les visites et reconstituer votre navigation sur le portfolio (pages vues, clics et défilement). Cela m’aide à améliorer le site. Votre choix est conservé 6 mois. Vous pouvez continuer à naviguer si vous refusez.",
      accept: "Accepter", reject: "Refuser", settings: "Choix des cookies",
      privacy: "Confidentialité", close: "Fermer",
      accepted: "Vous avez accepté les statistiques et le rejeu de session.",
      rejected: "Vous avez refusé les statistiques et le rejeu de session.",
      pending: "Microsoft Clarity attend votre accord.",
      inactive: "Microsoft Clarity est désactivé."
    },
    en: {
      title: "Visitor statistics and session replay",
      description: "With your permission, Microsoft Clarity uses cookies to measure visits and replay how you browse the portfolio (pages viewed, clicks and scrolling). This helps me improve the site. Your choice is saved for 6 months. You can continue browsing if you decline.",
      accept: "Accept", reject: "Decline", settings: "Cookie choices",
      privacy: "Privacy", close: "Close",
      accepted: "You have accepted visitor statistics and session replay.",
      rejected: "You have declined visitor statistics and session replay.",
      pending: "Microsoft Clarity is waiting for your permission.",
      inactive: "Microsoft Clarity is disabled."
    }
  };

  function language() {
    return document.documentElement.lang.startsWith("fr") ? "fr" : "en";
  }

  function readConsent() {
    let consent = memoryConsent;
    try {
      if (!useMemoryConsent) consent = JSON.parse(window.localStorage.getItem(storageKey));
    } catch (_) { /* Keep the choice in memory when storage is unavailable. */ }
    if (!consent || consent.version !== 1 || !Number.isFinite(consent.expiresAt)
      || consent.expiresAt <= Date.now()
      || !["accepted", "rejected"].includes(consent.choice)) return null;
    return consent;
  }

  function hasConsent() {
    return enabled && readConsent()?.choice === "accepted";
  }

  function clearCookies(pattern) {
    document.cookie.split(";").forEach(function (cookie) {
      const name = cookie.trim().split("=")[0];
      if (!pattern.test(name)) return;
      ["", "; domain=" + window.location.hostname]
        .forEach(function (domain) {
          document.cookie = name + "=; Max-Age=0; path=/; SameSite=Lax" + domain;
        });
    });
  }

  function stopTracking() {
    if (started) {
      window.clarity("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });
    }
    clearCookies(/^_(?:clck|clsk)$/);
    if (started) {
      // Unload the recorder, including its cookieless mode, after withdrawal.
      window.location.reload();
    }
  }

  function startTracking() {
    if (started || !hasConsent()) return;
    started = true;
    window.clarity = window.clarity || function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    window.clarity("consentv2", { analytics_Storage: "granted", ad_Storage: "denied" });
    window.clarity("set", "site_language", language());
    const tag = document.createElement("script");
    tag.async = true;
    tag.src = "https://www.clarity.ms/tag/" + projectId;
    document.head.appendChild(tag);
  }

  function choose(choice) {
    memoryConsent = { version: 1, choice: choice, expiresAt: Date.now() + consentLifetime };
    try { window.localStorage.setItem(storageKey, JSON.stringify(memoryConsent)); }
    catch (_) { useMemoryConsent = true; }
    forceOpen = false;
    if (choice === "accepted") startTracking();
    else stopTracking();
    refresh();
    settingsButton.focus({ preventScroll: true });
  }

  function refresh() {
    const labels = copy[language()];
    privacyLink.textContent = labels.privacy;
    privacyLink.href = new URL(language() === "fr" ? "fr/privacy.html" : "en/privacy.html", siteRoot).href;
    if (!enabled) {
      document.querySelectorAll("[data-analytics-status]")
        .forEach(function (node) { node.textContent = labels.inactive; });
      return;
    }
    const consent = readConsent();
    banner.querySelector("h2").textContent = labels.title;
    banner.querySelector("p").textContent = labels.description;
    banner.querySelector("[data-analytics-accept]").textContent = labels.accept;
    banner.querySelector("[data-analytics-reject]").textContent = labels.reject;
    const notice = banner.querySelector("a");
    notice.textContent = labels.privacy;
    notice.href = privacyLink.href;
    const close = banner.querySelector("[data-analytics-close]");
    close.textContent = labels.close;
    close.hidden = !consent;
    settingsButton.textContent = labels.settings;
    const languageDialogOpen = document.body.classList.contains("language-dialog-open");
    banner.hidden = languageDialogOpen || (!forceOpen && !!consent);
    settingsButton.setAttribute("aria-expanded", String(!banner.hidden));
    document.querySelectorAll("[data-analytics-status]").forEach(function (node) {
      node.textContent = !consent ? labels.pending
        : consent.choice === "accepted" ? labels.accepted : labels.rejected;
    });
    document.querySelectorAll("[data-analytics-preferences]").forEach(function (node) {
      node.hidden = false;
    });
  }

  function init() {
    const footer = document.querySelector(".sidebar-footer, .footer-bottom") || document.body;
    const controls = document.createElement("div");
    controls.className = "analytics-controls";
    privacyLink = document.createElement("a");
    controls.appendChild(privacyLink);
    footer.appendChild(controls);
    if (enabled) {
      clearCookies(/^_ga(?:_|$)/);
      settingsButton = document.createElement("button");
      settingsButton.type = "button";
      settingsButton.dataset.analyticsPreferences = "";
      settingsButton.setAttribute("aria-controls", "analytics-consent");
      controls.appendChild(settingsButton);
      banner = document.createElement("section");
      banner.id = "analytics-consent";
      banner.className = "analytics-consent";
      banner.setAttribute("aria-labelledby", "analytics-consent-title");
      banner.hidden = true;
      banner.innerHTML = '<h2 id="analytics-consent-title"></h2><p></p>'
        + '<div class="analytics-actions"><button type="button" data-analytics-reject></button>'
        + '<button type="button" data-analytics-accept></button></div>'
        + '<div class="analytics-details"><a></a><button type="button" data-analytics-close hidden></button></div>';
      document.body.appendChild(banner);
      banner.querySelector("[data-analytics-accept]").addEventListener("click", function () { choose("accepted"); });
      banner.querySelector("[data-analytics-reject]").addEventListener("click", function () { choose("rejected"); });
      banner.querySelector("[data-analytics-close]").addEventListener("click", function () {
        forceOpen = false;
        refresh();
        settingsButton.focus({ preventScroll: true });
      });
      document.addEventListener("click", function (event) {
        if (!(event.target instanceof Element)) return;
        if (event.target.closest("[data-analytics-preferences]")) {
          forceOpen = true;
          refresh();
          banner.querySelector("[data-analytics-reject]").focus({ preventScroll: true });
          return;
        }
        if (!started || !hasConsent()) return;
        const link = event.target.closest("a[href]");
        if (!link) return;
        const url = new URL(link.href, window.location.href);
        if (url.protocol === "mailto:") {
          window.clarity("event", "contact_click");
        } else if (url.origin === window.location.origin && /\.pdf$/i.test(url.pathname)) {
          const isCV = url.pathname.includes("/documents/resume/");
          const eventName = isCV ? (link.id === "resume-open" ? "cv_open" : "cv_download") : "report_download";
          window.clarity("event", eventName);
          if (isCV) {
            const cvLanguage = url.pathname.match(/-(fr|en)\.pdf$/i)?.[1];
            if (cvLanguage) window.clarity("set", "cv_language", cvLanguage);
          }
        }
      });
      const synchronizeConsent = function () {
        if (hasConsent()) startTracking();
        else stopTracking();
        refresh();
      };
      window.addEventListener("storage", function (event) {
        if (event.key === storageKey || event.key === null) synchronizeConsent();
      });
      window.addEventListener("pageshow", synchronizeConsent);
      window.setInterval(synchronizeConsent, 60000);
      if (hasConsent()) startTracking();
      else stopTracking();
    }
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    refresh();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
}());
