import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { articles, publicationDate } from "../content/articles.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "dist");
const rawSiteUrl = process.env.SITE_URL || process.env.URL || "";
const normalizeSiteUrl = (value) => {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") throw new Error("La URL pública debe usar HTTPS.");
    return url.origin + url.pathname.replace(/\/$/, "");
  } catch (error) { throw new Error(`SITE_URL/URL inválida: ${error.message}`); }
};
const siteUrl = normalizeSiteUrl(rawSiteUrl);
if (output === root || output.length <= root.length || !output.endsWith("dist")) throw new Error("Directorio de salida inseguro.");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
const copy = (source, destination = source) => {
  const target = join(output, destination);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(root, source), target, { recursive: true });
};
["404.html", "css", "js", "assets", "legal", "gracias"].forEach((entry) => copy(entry));
[
  "img/waled-logo-horizontal.svg", "img/waled-logo-vertical-color.png",
  "img/office365-que-es-para-que-sirve.png", "img/google-workspace-apps.png",
  "img/contenido-multimedia.jpg", "img/ia-aplicada.jpg",
  "img/joven-profesora-rubia-usando-laptop-pie-jardin-infantes_839833-9717.avif"
].forEach((entry) => copy(entry));

const cardImage = (article, width) => article.image.replace(/\.[^.]+$/, `-card-${width}.webp`);
articles.forEach((article) => {
  copy(`img/${article.image}`);
  [480, 960].forEach((width) => copy(`img/${cardImage(article, width)}`));
});

const escapeText = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const jsonLd = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(root, "js/config.js"), "utf8"), sandbox);
const categories = sandbox.window.LD.config.planCategories;
const renderPlanMarkup = (category) => category.plans.map((plan) => {
  const badge = plan.featured ? `<p class="plan-card__badge">${escapeText(plan.badge || "Plan destacado")}</p>` : "";
  const features = plan.features.map((feature) => `<li><span class="plan-card__check" aria-hidden="true">✓</span>${escapeText(feature)}</li>`).join("");
  const className = plan.featured ? "plan-card plan-card--featured" : "plan-card";
  return `<article class="${className}">${badge}<p class="plan-card__audience">${escapeText(category.audience)}</p><h3>${escapeText(plan.name)}</h3><p class="plan-card__price">${escapeText(plan.price)}</p><ul class="plan-card__features">${features}</ul><a class="button plan-card__action" href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" aria-label="Solicitar información sobre ${escapeText(plan.contactLabel)}. Abre en una pestaña nueva." data-whatsapp data-whatsapp-plan="${escapeText(plan.contactLabel)}">Solicitar información</a></article>`;
}).join("");

const sourceHtml = readFileSync(join(root, "index.html"), "utf8");
const seoMarker = "<!-- SEO_ABSOLUTE_URLS: el build de Netlify inserta canonical, Open Graph, sitemap y JSON-LD con la URL real. -->";
if (!sourceHtml.includes(seoMarker)) throw new Error("No se encontró el marcador SEO.");
let productionHtml = sourceHtml;
Object.entries(categories).forEach(([key, category]) => {
  const marker = `<div class="plans__grid" data-render-plans="${key}"></div>`;
  if (!productionHtml.includes(marker)) throw new Error(`No se encontró el contenedor de planes ${key}.`);
  productionHtml = productionHtml.replace(marker, `<div class="plans__grid" data-render-plans="${key}">${renderPlanMarkup(category)}</div>`);
});
let robots = readFileSync(join(root, "robots.txt"), "utf8").trimEnd() + "\n";
const stylesheetLinks = [...sourceHtml.matchAll(/<link rel="stylesheet" href="(css\/[^\"]+\.css)">/g)];
if (!stylesheetLinks.length) throw new Error("No se encontraron hojas de estilo para optimizar.");
const combinedCss = stylesheetLinks.map((match) => `/* ${match[1]} */\n${readFileSync(join(root, match[1]), "utf8").trim()}`).join("\n\n");
writeFileSync(join(output, "css", "site.css"), combinedCss + "\n", "utf8");
productionHtml = productionHtml.replace(stylesheetLinks[0][0], '<link rel="stylesheet" href="css/site.css">');
stylesheetLinks.slice(1).forEach((match) => { productionHtml = productionHtml.replace(match[0], ""); });

if (siteUrl) {
  const pageUrl = `${siteUrl}/`;
  const socialImageUrl = `${siteUrl}/img/ia-aplicada.jpg`;
  const schema = { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${siteUrl}/#organization`, name: "Waled Innovations", url: pageUrl, logo: `${siteUrl}/img/waled-logo-horizontal.svg`, sameAs: ["https://www.facebook.com/profile.php?id=61596493307760", "https://www.instagram.com/waled.oficial/", "https://www.tiktok.com/@waled_innovations?lang=es"] },
    { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: pageUrl, name: "Docentes digitales | Waled Innovations", inLanguage: "es-GT", publisher: { "@id": `${siteUrl}/#organization` } },
    { "@type": "Service", "@id": `${siteUrl}/#service`, name: "Capacitación digital docente", serviceType: "Capacitación en herramientas digitales para docentes", provider: { "@id": `${siteUrl}/#organization` }, areaServed: { "@type": "Country", name: "Guatemala" }, audience: [{ "@type": "EducationalAudience", educationalRole: "teacher" }, { "@type": "BusinessAudience", audienceType: "Instituciones educativas" }] }
  ]};
  productionHtml = productionHtml.replace(seoMarker, [
    `<link rel="canonical" href="${pageUrl}">`, `<meta property="og:url" content="${pageUrl}">`, `<meta property="og:image" content="${socialImageUrl}">`,
    '<meta property="og:image:type" content="image/jpeg">', '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="800">',
    '<meta property="og:image:alt" content="Computadora portátil mostrando un asistente de inteligencia artificial">', `<meta name="twitter:image" content="${socialImageUrl}">`,
    '<meta name="twitter:image:alt" content="Computadora portátil mostrando un asistente de inteligencia artificial">', `<script type="application/ld+json">${jsonLd(schema)}</script>`
  ].join("\n    "));
}

const icons = (prefix) => `<link rel="icon" href="${prefix}assets/icons/favicon.ico"><link rel="icon" type="image/svg+xml" href="${prefix}assets/icons/favicon.svg"><link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/icons/apple-touch-icon.png">`;
const header = (prefix, articlesPrefix = prefix, backLabel = "Volver al inicio") => `<a class="skip-link" href="#contenido">Saltar al contenido</a><header class="content-page__header"><a class="content-page__brand" href="${prefix}" aria-label="Waled Innovations, volver al inicio"><img src="${prefix}img/waled-logo-horizontal.svg" alt="" width="463" height="140"></a><a class="content-page__back" href="${articlesPrefix}">Todos los artículos</a></header>`;
const footer = (prefix) => `<footer class="content-page__footer"><p>© 2026 Waled Innovations · <a href="${prefix}legal/">Información legal</a></p></footer>`;

const renderIndex = () => {
  const cards = articles.map((article, index) => `
    <article class="article-card">
      <div class="article-card__image">
        <img src="../img/${cardImage(article, 480)}"
          srcset="../img/${cardImage(article, 480)} 480w, ../img/${cardImage(article, 960)} 960w"
          sizes="(max-width: 36rem) calc(100vw - 2rem), (max-width: 78rem) calc((97vw - 2rem) / 2), 36.75rem"
          alt="" width="480" height="270" decoding="async"${index === 0 ? "" : ' loading="lazy"'}>
      </div>
      <div class="article-card__body">
        <p class="article-card__category">${escapeText(article.category)}</p>
        <h2>${escapeText(article.shortTitle)}</h2>
        <p class="article-card__description">${escapeText(article.description)}</p>
        <div class="article-card__footer">
          <p class="article-card__meta">${escapeText(article.readingTime)}</p>
          <a class="button button--small button--secondary article-card__link" href="${article.slug}/"
            aria-label="Leer art?culo: ${escapeText(article.shortTitle)}">Leer art?culo</a>
        </div>
      </div>
    </article>`).join("");
  const url = siteUrl ? `${siteUrl}/articulos/` : "";
  const image = siteUrl ? `${siteUrl}/img/ia-aplicada.webp` : "";
  const absolute = siteUrl ? `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image}"><meta name="twitter:image" content="${image}">` : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f5f7fa"><meta name="robots" content="index, follow, max-image-preview:large"><meta name="description" content="Guías prácticas sobre innovación, tecnología educativa y formación docente para colegios y maestros de Guatemala."><meta property="og:type" content="website"><meta property="og:title" content="Artículos de tecnología educativa | Waled Innovations"><meta property="og:description" content="Guías prácticas para aplicar tecnología con propósito en colegios y aulas de Guatemala."><meta property="og:site_name" content="Waled Innovations"><meta name="twitter:card" content="summary_large_image">${absolute}<title>Artículos de tecnología educativa | Waled Innovations</title>${icons("../")}<link rel="stylesheet" href="../css/site.css"></head><body class="content-page">${header("../")}<main class="content-page__main" id="contenido"><div class="content-page__hero"><p class="content-page__eyebrow">Conocimiento para el aula</p><h1>Artículos y recursos</h1><p class="content-page__lead">Guías prácticas para que directores, coordinadores y docentes conviertan herramientas digitales en mejores procesos de enseñanza, organización y evaluación.</p></div><div class="article-grid">${cards}</div></main>${footer("../")}</body></html>`;
};

const renderArticleVideo = ({ id, title, description }) => `
  <figure class="article-video">
    <figcaption>
      <strong>${escapeText(title)}</strong>
      <p>${escapeText(description)}</p>
    </figcaption>
    <div class="video-consent article-video__player" data-video-embed data-video-id="${escapeText(id)}"
      data-video-title="${escapeText(title)}" data-video-label="Cargar video de YouTube"
      data-video-note="video-note-${escapeText(id)}" hidden></div>
    <a href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}">Ver el video en YouTube</a>
  </figure>`;

const renderArticle = (a) => {
  const articleUrl = siteUrl ? `${siteUrl}/articulos/${a.slug}/` : "";
  const imageUrl = siteUrl ? `${siteUrl}/img/${a.image}` : "";
  const schema = siteUrl ? { "@context": "https://schema.org", "@graph": [
    { "@type": "BlogPosting", "@id": `${articleUrl}#article`, headline: a.title, description: a.description, image: { "@type": "ImageObject", url: imageUrl, width: a.imageWidth, height: a.imageHeight }, datePublished: publicationDate, dateModified: publicationDate, inLanguage: "es-GT", author: { "@type": "Organization", name: "Waled Innovations", url: `${siteUrl}/` }, publisher: { "@type": "Organization", name: "Waled Innovations", url: `${siteUrl}/`, logo: { "@type": "ImageObject", url: `${siteUrl}/img/waled-logo-horizontal.svg` } }, mainEntityOfPage: articleUrl, keywords: a.keyword },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Inicio", item: `${siteUrl}/` }, { "@type": "ListItem", position: 2, name: "Artículos", item: `${siteUrl}/articulos/` }, { "@type": "ListItem", position: 3, name: a.shortTitle, item: articleUrl }] }
  ]} : null;
  const absolute = siteUrl ? `<link rel="canonical" href="${articleUrl}"><meta property="og:url" content="${articleUrl}"><meta property="og:image" content="${imageUrl}"><meta property="og:image:width" content="${a.imageWidth}"><meta property="og:image:height" content="${a.imageHeight}"><meta property="og:image:alt" content="${escapeText(a.imageAlt)}"><meta name="twitter:image" content="${imageUrl}"><script type="application/ld+json">${jsonLd(schema)}</script>` : "";
  const intro = a.intro.map((p) => `<p>${p}</p>`).join("");
  const allSections = [...a.sections, ...(a.extraSections || []), ...(a.closing ? [{ heading: a.closing.heading, paragraphs: a.closing.paragraphs }] : [])];
  const sections = allSections.map((section) => `<section><h2>${escapeText(section.heading)}</h2>${section.paragraphs.map((p) => `<p>${p}</p>`).join("")}${section.video ? renderArticleVideo(section.video) : ""}</section>`).join("");
  const sources = a.sources.map(([name, url]) => `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${escapeText(name)}</a></li>`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f5f7fa"><meta name="robots" content="index, follow, max-image-preview:large"><meta name="description" content="${escapeText(a.description)}"><meta name="keywords" content="${escapeText(a.keyword)}"><meta property="og:type" content="article"><meta property="og:title" content="${escapeText(a.seoTitle)}"><meta property="og:description" content="${escapeText(a.description)}"><meta property="og:site_name" content="Waled Innovations"><meta property="article:published_time" content="${publicationDate}"><meta property="article:modified_time" content="${publicationDate}"><meta property="article:author" content="Waled Innovations"><meta name="twitter:card" content="summary_large_image">${absolute}<title>${escapeText(a.seoTitle)}</title>${icons("../../")}<link rel="stylesheet" href="../../css/site.css">${allSections.some((section) => section.video) ? '<script src="../../js/main.js" defer></script>' : ""}</head><body class="content-page article-page">${header("../../", "../", "Todos los art?culos")}<main id="contenido"><nav class="breadcrumbs" aria-label="Migas de pan"><ol><li><a href="../../">Inicio</a></li><li><a href="../">Artículos</a></li><li aria-current="page">${escapeText(a.shortTitle)}</li></ol></nav><article class="article"><header class="article__header"><p class="content-page__eyebrow">${escapeText(a.category)}</p><h1>${escapeText(a.title)}</h1><p class="article__dek">${escapeText(a.description)}</p><div class="article__meta"><span>Por Waled Innovations</span><time datetime="${publicationDate}">29 de noviembre de 2026</time><span>${escapeText(a.readingTime)}</span></div></header><figure class="article__hero"><img src="../../img/${a.image}" alt="${escapeText(a.imageAlt)}" width="${a.imageWidth}" height="${a.imageHeight}" fetchpriority="high"><figcaption>Imagen ilustrativa sobre ${escapeText(a.shortTitle.toLowerCase())}.</figcaption></figure><div class="article__layout"><div class="article__body">${intro}${sections}<section class="article__sources" aria-labelledby="fuentes"><h2 id="fuentes">Fuentes consultadas</h2><ul>${sources}</ul></section></div><aside class="article__aside"><div class="article-cta"><p class="article-cta__eyebrow">Siguiente paso</p><h2>Convierte herramientas en habilidades aplicables</h2><p>WALED ofrece opciones para equipos de colegios y para docentes que desean avanzar de forma individual.</p><a class="button" href="../../#planes">Ver planes institucionales</a><a class="button button--secondary" href="../../#planes">Ver planes individuales</a></div></aside></div></article></main>${footer("../../")}</body></html>`;
};

mkdirSync(join(output, "articulos"), { recursive: true });
writeFileSync(join(output, "articulos", "index.html"), renderIndex(), "utf8");
articles.forEach((article) => {
  const dir = join(output, "articulos", article.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), renderArticle(article), "utf8");
});
if (siteUrl) {
  const locations = [`${siteUrl}/`, `${siteUrl}/articulos/`, ...articles.map((a) => `${siteUrl}/articulos/${a.slug}/`)];
  robots += `Sitemap: ${siteUrl}/sitemap.xml\n`;
  writeFileSync(join(output, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations.map((location) => `  <url><loc>${location}</loc><lastmod>${publicationDate}</lastmod></url>`).join("\n")}\n</urlset>\n`, "utf8");
} else console.warn("Aviso: canonical, sitemap, Open Graph absoluto y JSON-LD se generarán en Netlify usando URL, o localmente al definir SITE_URL.");
writeFileSync(join(output, "index.html"), productionHtml, "utf8");
writeFileSync(join(output, "robots.txt"), robots, "utf8");
console.log(`Build completado: ${output}`);
