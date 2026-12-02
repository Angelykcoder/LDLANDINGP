import { articles as blogArticles } from "../content/articles.mjs";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const baseUrl = process.env.TEST_URL || "http://127.0.0.1:8765";
const chromePath = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9333;
const profile = mkdtempSync(join(tmpdir(), "waled-browser-qa-"));
const chrome = spawn(chromePath, [
  "--headless=new",
  "--disable-gpu",
  "--disable-dev-shm-usage",
  "--no-sandbox",
  "--remote-allow-origins=*",
  "--disable-crash-reporter",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "about:blank"
], { stdio: "ignore" });

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForDebugger() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return;
    } catch {
      // Chrome todavía está iniciando.
    }
    await delay(100);
  }
  throw new Error("Chrome no habilitó el puerto de depuración.");
}

async function openTarget(url) {
  const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: "PUT" });
  if (!response.ok) throw new Error(`No se pudo abrir ${url}.`);
  return response.json();
}

async function createClient(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  const errors = [];
  let id = 0;

  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.text || "Excepción JavaScript");
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errors.push(message.params.entry.text);
    }
  });

  function send(method, params = {}) {
    id += 1;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  }

  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  return { socket, send, errors };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  return result.result.value;
}

async function inspectViewport(client, width, height) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 768
  });
  await client.send("Page.navigate", { url: `${baseUrl}/` });
  await delay(500);

  const layout = await evaluate(client, `(() => {
    const viewport = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll("body *")].filter((element) => {
      const style = getComputedStyle(element);
      if (style.position === "fixed" || style.position === "absolute") return false;
      if (element.closest(".hero-waves")) return false;
      const rect = element.getBoundingClientRect();
      return rect.right > viewport + 1 || rect.left < -1;
    }).slice(0, 10).map((element) => ({
      tag: element.tagName,
      className: element.className || "",
      left: Math.round(element.getBoundingClientRect().left),
      right: Math.round(element.getBoundingClientRect().right)
    }));
    return {
      viewport,
      scrollWidth: document.documentElement.scrollWidth,
      offenders,
      title: document.title,
      heading: document.querySelector("h1")?.textContent.trim()
    };
  })()`);

  let menu = null;
  if (width <= 672) {
    menu = await evaluate(client, `(async () => {
      const toggle = document.querySelector(".nav-toggle");
      const nav = document.querySelector("#site-nav");
      toggle.click();
      await new Promise((resolve) => setTimeout(resolve, 220));
      const openStyle = getComputedStyle(nav);
      const openRect = nav.getBoundingClientRect();
      const opened = toggle.getAttribute("aria-expanded") === "true"
        && nav.classList.contains("is-open")
        && openStyle.visibility === "visible"
        && openStyle.opacity === "1"
        && openStyle.pointerEvents !== "none"
        && openRect.height > 0;
      const firstLinkFocused = document.activeElement === nav.querySelector("a");
      const articlesLinkPresent = Boolean(nav.querySelector('a[href="articulos/"]'));
      const openLabel = toggle.querySelector("[data-menu-label]")?.textContent.trim();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 220));
      const closedStyle = getComputedStyle(nav);
      const closed = toggle.getAttribute("aria-expanded") === "false"
        && !nav.classList.contains("is-open")
        && closedStyle.visibility === "hidden"
        && document.activeElement === toggle;
      return { opened, closed, firstLinkFocused, articlesLinkPresent, openLabel };
    })()`);
  }

  return { width, height, ...layout, menu };
}

let exitCode = 0;
try {
  await waitForDebugger();
  const target = await openTarget(`${baseUrl}/`);
  const client = await createClient(target.webSocketDebuggerUrl);
  const sizes = [[375, 900], [390, 844], [768, 1024], [1024, 900], [1366, 900], [1440, 900], [1920, 1080]];
  const results = [];
  for (const [width, height] of sizes) results.push(await inspectViewport(client, width, height));
  const zoomResults = [];
  for (const width of [1800, 1600, 1440, 1309, 1152, 960, 720]) zoomResults.push(await inspectViewport(client, width, 900));

  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await client.send("Page.navigate", { url: `${baseUrl}/legal/` });
  await delay(400);
  const legal = await evaluate(client, `({
    title: document.title,
    documentCount: document.querySelectorAll(".legal-document").length,
    internalNotesHidden: !document.body.innerText.includes("Pendientes antes de aprobación definitiva") && !document.body.innerText.includes("Estas versiones sustituyen los textos públicos anteriores") && !document.body.innerText.includes("DOCUMENTOS DE REFERENCIA PENDIENTES DE REVISIÓN JURÍDICA Y CONTABLE"),
    scrollWidth: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  })`);

  await client.send("Page.navigate", { url: `${baseUrl}/` });
  await delay(400);
  const presentationFrame = await evaluate(client, `(() => {
    const frame = document.querySelector(".approach-visual iframe");
    return {
      present: Boolean(frame),
      src: frame?.getAttribute("src"),
      loading: frame?.loading,
      title: frame?.title,
      allow: frame?.allow
    };
  })()`);
  const privacyBeforeConsent = await evaluate(client, `({
    externalRequests: performance.getEntriesByType("resource").map((entry) => entry.name).filter((url) => !url.startsWith(location.origin)),
    localStorageItems: localStorage.length,
    sessionStorageItems: sessionStorage.length,
    cookies: document.cookie
  })`);
  await client.send("Page.navigate", { url: `${baseUrl}/articulos/google-workspace-para-docentes/` });
  await delay(400);
  const videoConsent = await evaluate(client, `(() => {
    const embed = document.querySelector("[data-video-embed]");
    const button = embed?.querySelector(".video-consent__load");
    const consentRequired = Boolean(embed && !embed.querySelector("iframe"));
    const oldConsentText = document.body.innerText.includes("Cargar presentación en video")
      || document.body.innerText.includes("El contenido de YouTube solo se carga cuando eliges reproducirlo.");
    button?.click();
    const frame = embed?.querySelector("iframe");
    return {
      privacyEnhanced: frame?.src.startsWith("https://www.youtube-nocookie.com/embed/") || false,
      title: frame?.title,
      consentRequired,
      oldConsentText
    };
  })()`);
  await client.send("Page.navigate", { url: `${baseUrl}/` });
  await delay(400);
  const siteChecks = await evaluate(client, `(async () => {
    const faviconLinks = [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')];
    const faviconResponses = await Promise.all(faviconLinks.map(async (link) => ({
      href: link.getAttribute("href"),
      status: (await fetch(link.href)).status
    })));
    const individualTab = document.querySelector('[data-plan-category="individual"]');
    individualTab.click();
    const individualPanel = document.querySelector('[data-plan-panel="individual"]');
    const institutionalPanel = document.querySelector('[data-plan-panel="institutional"]');
    const planSwitcher = {
      individualSelected: individualTab.getAttribute("aria-selected") === "true",
      individualVisible: !individualPanel.hidden,
      institutionalHidden: institutionalPanel.hidden,
      individualCards: individualPanel.querySelectorAll(".plan-card").length,
      prices: [...individualPanel.querySelectorAll(".plan-card__price")].map((element) => element.textContent.trim())
    };
    const localFragmentLinks = [...document.querySelectorAll('a[href^="#"]')];
    const digitalSection = document.querySelector("#soluciones-digitales");
    const digitalTab = document.querySelector('[data-plan-category="digital-products"]');
    digitalTab.click();
    const digitalPanel = document.querySelector('[data-plan-panel="digital-products"]');
    const digitalCards = digitalSection ? [...digitalSection.querySelectorAll(".digital-product-card")] : [];
    digitalSection?.scrollIntoView({ block: "center" });
    await Promise.all(digitalCards.map((card) => {
      const image = card.querySelector("img");
      image.loading = "eager";
      return image.decode();
    }));
    await new Promise((resolve) => setTimeout(resolve, 500));
    const digitalLinks = digitalCards.map((card) => card.querySelector("[data-whatsapp-message]"));
    return {
      faviconResponses,
      planSwitcher,
      digitalProducts: {
        cardCount: digitalCards.length,
        tabVisible: digitalTab.getAttribute("aria-selected") === "true" && !digitalPanel.hidden,
        cardsVisible: digitalCards.length === 2 && digitalCards.every((card) => {
          const rect = card.getBoundingClientRect();
          const style = getComputedStyle(card);
          return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0;
        }),
        imagesLoaded: digitalCards.every((card) => {
          const image = card.querySelector("img");
          return image && image.complete && image.naturalWidth > 0;
        }),
        afterPlans: Boolean(document.querySelector("#planes")?.compareDocumentPosition(digitalSection) & Node.DOCUMENT_POSITION_FOLLOWING),
        beforeFaq: Boolean(digitalSection?.compareDocumentPosition(document.querySelector("#preguntas")) & Node.DOCUMENT_POSITION_FOLLOWING),
        labels: digitalLinks.map((link) => link?.textContent.trim()),
        messageKeys: digitalLinks.map((link) => link?.getAttribute("data-whatsapp-message")),
        messagesAvailable: digitalLinks.every((link) => link && Boolean(window.LD.config.whatsappMessages[link.getAttribute("data-whatsapp-message")])),
        noPricesOrFeatures: digitalCards.every((card) => !card.querySelector(".plan-card__price, .plan-card__features") && !/Q\s?\d|\$\s?\d|usuarios|almacenamiento|módulos/i.test(card.textContent)),
        whatsappFallback: digitalLinks.every((link) => link?.href === window.LD.config.whatsappWebUrl && link.target === "_blank"),
        revealAnimations: digitalCards.every((card) => getComputedStyle(card).animationName.includes("plan-card-enter") || matchMedia("(prefers-reduced-motion: reduce)").matches),
        commercialNumberConfigured: Boolean(window.LD.config.whatsappNumber)
      },
      faqCorrected: document.body.textContent.includes("Un certificado privado de capacitación emitido por WALED INNOVATION S.A. al cumplir los requisitos de aprobación."),
      whatsappLinksValid: [...document.querySelectorAll("[data-whatsapp]")].every((link) => link.href.startsWith("https://web.whatsapp.com/") && link.target === "_blank"),
      socialLinks: [...document.querySelectorAll(".contact__channels a")].slice(1).map((link) => link.href),
      fragmentsValid: localFragmentLinks.every((link) => document.getElementById(link.getAttribute("href").slice(1))),
      descriptionMentionsGuatemala: document.querySelector('meta[name="description"]')?.content.includes("Guatemala") || false,
      netlifyForm: (() => {
        const form = document.querySelector('form[name="consulta-contacto"]');
        const phone = form?.elements.namedItem("telefono");
        if (phone) phone.value = "+502 5555-5555";
        const phoneIncluded = form ? new FormData(form).get("telefono") === "+502 5555-5555" : false;
        const phoneValid = phone ? phone.checkValidity() : false;
        if (phone) phone.value = "teléfono inválido";
        const phoneRejectsInvalid = phone ? !phone.checkValidity() : false;
        return {
          present: Boolean(form),
          method: form?.method,
          action: form?.getAttribute("action"),
          netlify: form?.getAttribute("data-netlify"),
          honeypot: form?.getAttribute("netlify-honeypot"),
          namedFields: form ? [...form.elements].map((field) => field.name).filter(Boolean) : [],
          invalidWhenEmpty: form ? !form.checkValidity() : false,
          phoneIncluded,
          phoneValid,
          phoneRejectsInvalid
        };
      })()
    };
  })()`);


  const blogPages = [];
  const archiveViewports = [];
  mkdirSync(new URL("../tmp/browser-smoke/", import.meta.url), { recursive: true });
  for (const [width, height, name] of [[1440, 900, "blog-desktop.png"], [1024, 900, "blog-1024.png"], [768, 900, "blog-768.png"], [375, 812, "blog-375.png"]]) {
    await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    await client.send("Page.navigate", { url: `${baseUrl}/articulos/` });
    await delay(300);
    await evaluate(client, `(async () => {
      const images = [...document.images];
      for (const image of images) image.loading = "eager";
      await Promise.all(images.map((image) => image.decode()));
      await document.fonts.ready;
    })()`);
    const screenshot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(new URL(`../tmp/browser-smoke/${name}`, import.meta.url), Buffer.from(screenshot.data, "base64"));
    archiveViewports.push(await evaluate(client, `(() => ({
      width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      columns: getComputedStyle(document.querySelector(".article-grid")).gridTemplateColumns.split(" ").length,
      cards: document.querySelectorAll("[data-article-card]").length,
      searchWidth: Math.round(document.querySelector(".articles-search").getBoundingClientRect().width)
    }))()`));
  }
  await client.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await client.send("Page.navigate", { url: `${baseUrl}/articulos/` });
  await delay(350);
  const archive = await evaluate(client, `(async () => {
    const images = [...document.images];
    const initiallyLazy = images.every((image) => image.loading === "lazy" && image.width === 480 && image.height === 270);
    for (const image of images) image.loading = "eager";
    const imagesLoaded = (await Promise.allSettled(images.map((image) => image.decode()))).every((result) => result.status === "fulfilled");
    const search = document.querySelector("[data-article-search]");
    const chips = [...document.querySelectorAll("[data-article-category]")];
    const presence = chips.find((chip) => chip.textContent.trim() === "Presencia digital");
    presence?.click();
    const categoryFilter = presence?.getAttribute("aria-pressed") === "true"
      && document.querySelectorAll("[data-article-card]:not([hidden])").length === 1;
    search.value = "sin resultados codex";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const noResults = !document.querySelector("[data-article-empty]").hidden
      && document.querySelector("[data-article-empty]").textContent.includes("No se encontraron artículos");
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    chips.find((chip) => chip.textContent.trim() === "Todos")?.click();
    const allRestored = document.querySelectorAll("[data-article-card]:not([hidden])").length === ${blogArticles.length}
      && document.querySelector("[data-article-empty]").hidden;
    const header = document.querySelector(".articles-header");
    const searchRect = search.getBoundingClientRect();
    const logoRect = header.querySelector(".articles-header__brand").getBoundingClientRect();
    const footer = document.querySelector(".articles-footer");
    const footerSocial = [...footer.querySelectorAll(".articles-footer__social a")];
    const footerLinks = [...footer.querySelectorAll(".articles-footer__links a")].map((link) => link.textContent.trim());
    const columns = getComputedStyle(document.querySelector(".article-grid")).gridTemplateColumns.split(" ").length;
    const cardLinks = [...document.querySelectorAll(".article-card__link")];
    const destinations = cardLinks.map((link) => new URL(link.href).pathname);
    const localLinks = [...document.querySelectorAll('main a[href]')].filter((link) => new URL(link.href).origin === location.origin);
    const linksAvailable = (await Promise.all([...new Set(localLinks.map((link) => link.href.split("#")[0]))].map((url) => fetch(url))))
      .every((response) => response.ok);
    return {
      h1: document.querySelectorAll("h1").length,
      heading: document.querySelector("h1")?.textContent.trim(),
      cardCount: cardLinks.length,
      categories: chips.map((chip) => chip.textContent.trim()),
      columns,
      destinations,
      labels: cardLinks.every((link) => link.getAttribute("aria-label")?.startsWith("Leer artículo")),
      responsiveImages: images.every((image) => image.srcset.includes("480w") && image.srcset.includes("960w")),
      altText: images.every((image) => image.alt.trim()),
      initiallyLazy, imagesLoaded, linksAvailable,
      categoryFilter, noResults, allRestored,
      searchLabel: document.querySelector('label[for="article-search"]')?.textContent.includes("Buscar artículos"),
      searchFullWidth: searchRect.width >= 280,
      logoCentered: Math.abs((logoRect.left + logoRect.width / 2) - (innerWidth / 2)) < 2,
      footerHeight: footer.getBoundingClientRect().height,
      socialLabels: footerSocial.map((link) => link.getAttribute("aria-label")),
      footerLinks,
      fits: document.documentElement.scrollWidth === document.documentElement.clientWidth
    };
  })()`);
  await client.send("Page.navigate", { url: `${baseUrl}/articulos/google-workspace-para-docentes/` });
  await delay(350);
  await evaluate(client, `(async () => { for (const image of document.images) image.loading = "eager"; await Promise.all([...document.images].map((image) => image.decode())); })()`);
  const articleScreenshot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(new URL("../tmp/browser-smoke/article-video.png", import.meta.url), Buffer.from(articleScreenshot.data, "base64"));  for (const width of [320, 1440]) {
    await client.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    for (const path of ["", ...blogArticles.map(({ slug }) => `${slug}/`)]) {
      await client.send("Page.navigate", { url: `${baseUrl}/articulos/${path}` });
      await delay(250);
      const page = await evaluate(client, `(async () => {
        const images = [...document.images];
        for (const image of images) image.loading = "eager";
        const imagesLoaded = (await Promise.allSettled(images.map((image) => image.decode())))
          .every((result) => result.status === "fulfilled");
        const icons = [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')];
        const iconsAvailable = (await Promise.all(icons.map((icon) => fetch(icon.href))))
          .every((response) => response.ok && response.headers.get("content-type")?.startsWith("image/"));
        const links = [...document.querySelectorAll('main a[href]')].filter((link) => new URL(link.href).origin === location.origin);
        const linkTargets = [...new Set(links.map((link) => link.href.split("#")[0]))];
        const linksAvailable = (await Promise.all(linkTargets.map((url) => fetch(url))))
          .every((response) => response.ok);
        const video = document.querySelector(".article-video iframe");
        const cardLinks = [...document.querySelectorAll(".article-card__link")];
        const viewport = document.documentElement.clientWidth;
        return {
          encoding: document.characterSet,
          h1: document.querySelectorAll("h1").length,
          cardCount: cardLinks.length,
          labels: cardLinks.every((link) => link.getAttribute("aria-label")?.startsWith("Leer")),
          columns: document.querySelector(".article-grid") ? getComputedStyle(document.querySelector(".article-grid")).gridTemplateColumns.split(" ").length : 0,
          cardDestinations: cardLinks.map((link) => new URL(link.href).pathname),
          responsiveImages: [...document.querySelectorAll(".article-card img")].every((image) => image.srcset.includes("480w") && image.srcset.includes("960w")),
          altText: images.filter((image) => image.closest("main")).every((image) => image.alt.trim()),
          imagesLoaded, iconsAvailable, iconCount: icons.length, linksAvailable,
          logo: document.querySelector(".blog-header img")?.getAttribute("src").endsWith("/img/marca-waled-logo-horizontal.svg"),
          fits: document.documentElement.scrollWidth === viewport,
          video: video ? video.loading === "lazy" && video.src === "https://www.youtube-nocookie.com/embed/iAxIAK0i0DI"
            && video.title.includes("Google Classroom") && video.getBoundingClientRect().right <= viewport
            && !document.querySelector(".video-consent__load") : null,
          back: document.querySelector(".article__back")?.getAttribute("href"),
          planLinks: document.querySelectorAll('.article-cta a[href="../../#planes"]').length
        };
      })()`);
      blogPages.push({ width, path, ...page });
    }
  }
  const blogFailed = blogPages.some((page) => page.encoding !== "UTF-8" || page.h1 !== 1
    || !page.altText || !page.imagesLoaded || !page.iconsAvailable || page.iconCount !== 5
    || !page.linksAvailable || !page.logo || !page.fits
    || (page.path ? page.back !== "../" || page.planLinks !== 2
      : page.cardCount !== blogArticles.length || !page.labels || !page.responsiveImages || page.columns !== (page.width < 768 ? 1 : page.width >= 1200 ? 4 : 2) || page.cardDestinations.some((path, index) => !path.endsWith(`/${blogArticles[index].slug}/`)))
    || page.video !== null);

  await client.send("Page.navigate", { url: `${baseUrl}/gracias/` });
  await delay(250);
  const thanks = await evaluate(client, `({
    heading: document.querySelector("h1")?.textContent.trim(),
    robots: document.querySelector('meta[name="robots"]')?.content,
    homeLink: document.querySelector('.content-page__back')?.getAttribute("href")
  })`);

  await client.send("Page.navigate", { url: `${baseUrl}/404.html` });
  await delay(250);
  const notFound = await evaluate(client, `({
    title: document.title,
    heading: document.querySelector("h1")?.textContent.trim(),
    homeLink: document.querySelector('a[href="/"]')?.getAttribute("href"),
    faviconCount: document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').length
  })`);

  const failures = results.filter((result) => result.scrollWidth > result.viewport || result.offenders.length || (result.menu && (!result.menu.opened || !result.menu.closed || !result.menu.firstLinkFocused || !result.menu.articlesLinkPresent || result.menu.openLabel !== "Cerrar")));
  const zoomFailed = zoomResults.some((result) => result.scrollWidth > result.viewport || result.offenders.length > 0);
  if (
    legal.documentCount !== 6
    || !legal.internalNotesHidden
    || legal.scrollWidth > legal.viewport
    || !presentationFrame.present
    || presentationFrame.src !== "https://www.youtube-nocookie.com/embed/Bn04VnK-qAE?rel=0&modestbranding=1"
    || presentationFrame.loading !== "lazy"
    || !presentationFrame.title.includes("WALED Innovations")
    || !presentationFrame.allow.includes("clipboard-write")
    || privacyBeforeConsent.externalRequests.length
    || privacyBeforeConsent.localStorageItems
    || privacyBeforeConsent.sessionStorageItems
    || privacyBeforeConsent.cookies
    || !videoConsent.privacyEnhanced
    || !videoConsent.consentRequired
    || !videoConsent.title.includes("Google Classroom")
    || videoConsent.oldConsentText
    || siteChecks.faviconResponses.length !== 5
    || siteChecks.faviconResponses.some((response) => response.status !== 200)
    || !siteChecks.planSwitcher.individualSelected
    || !siteChecks.planSwitcher.individualVisible
    || !siteChecks.planSwitcher.institutionalHidden
    || siteChecks.planSwitcher.individualCards !== 3
    || siteChecks.planSwitcher.prices.join(",") !== "Q175,Q275,Q375"
    || siteChecks.digitalProducts.cardCount !== 2
    || !siteChecks.digitalProducts.tabVisible
    || !siteChecks.digitalProducts.cardsVisible
    || !siteChecks.digitalProducts.imagesLoaded
    || !siteChecks.digitalProducts.afterPlans
    || !siteChecks.digitalProducts.beforeFaq
    || siteChecks.digitalProducts.labels.join(",") !== "Solicitar cotización,Solicitar información"
    || siteChecks.digitalProducts.messageKeys.join(",") !== "schoolWebsite,moodlePlatform"
    || !siteChecks.digitalProducts.messagesAvailable
    || !siteChecks.digitalProducts.noPricesOrFeatures
    || !siteChecks.digitalProducts.whatsappFallback
    || !siteChecks.digitalProducts.revealAnimations
    || !siteChecks.faqCorrected
    || !siteChecks.whatsappLinksValid
    || siteChecks.socialLinks.length !== 3
    || !siteChecks.fragmentsValid
    || !siteChecks.descriptionMentionsGuatemala
    || !siteChecks.netlifyForm.present
    || siteChecks.netlifyForm.method !== "post"
    || siteChecks.netlifyForm.action !== "/gracias/"
    || siteChecks.netlifyForm.netlify !== "true"
    || siteChecks.netlifyForm.honeypot !== "bot-field"
    || !["form-name", "bot-field", "nombre", "correo", "telefono", "institucion", "mensaje"].every((name) => siteChecks.netlifyForm.namedFields.includes(name))
    || !siteChecks.netlifyForm.invalidWhenEmpty
    || !siteChecks.netlifyForm.phoneIncluded
    || !siteChecks.netlifyForm.phoneValid
    || !siteChecks.netlifyForm.phoneRejectsInvalid
    || blogFailed
    || archive.h1 !== 1
    || archive.heading !== "Artículos y recursos"
    || archive.cardCount !== blogArticles.length
    || archive.categories.join("|") !== ["Todos", "Estrategia educativa", "Desarrollo profesional", "Herramientas prácticas", "Uso responsable de IA", "Plataformas educativas", "Creación de contenido", "Evaluación educativa", "Presencia digital"].join("|")
    || archive.columns !== 4
    || !archive.labels || !archive.responsiveImages || !archive.altText || !archive.initiallyLazy
    || !archive.imagesLoaded || !archive.linksAvailable
    || !archive.categoryFilter || !archive.noResults || !archive.allRestored
    || !archive.searchLabel || !archive.searchFullWidth || !archive.logoCentered
    || archive.footerHeight < 335
    || archive.socialLabels.length !== 3
    || archive.footerLinks.join(",") !== "Inicio,Artículos,Información legal"
    || !archive.fits
    || archiveViewports.some((viewport) => viewport.width !== viewport.scrollWidth
      || viewport.cards !== blogArticles.length
      || viewport.columns !== (viewport.width < 768 ? 1 : viewport.width >= 1200 ? 4 : 2)
      || viewport.searchWidth < (viewport.width < 768 ? viewport.width - 32 : 280))
    || zoomFailed
    || thanks.heading !== "Recibimos tu consulta"
    || thanks.robots !== "noindex, follow"
    || thanks.homeLink !== "../"
    || notFound.heading !== "Página no encontrada"
    || notFound.homeLink !== "/"
    || notFound.faviconCount !== 5
    || client.errors.length
  ) exitCode = 1;
  if (failures.length) exitCode = 1;
  console.log(JSON.stringify({ results, zoomResults: zoomResults.map(({ width, scrollWidth, viewport, offenders }) => ({ width, scrollWidth, viewport, offenders })), legal, privacyBeforeConsent, videoConsent, siteChecks, archive, archiveViewports, blogPages, thanks, notFound, consoleErrors: client.errors }, null, 2));
  client.socket.close();
} finally {
  chrome.kill();
  await delay(750);
  if (profile.startsWith(tmpdir())) {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

process.exit(exitCode);
