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
  "img/marca-waled-logo-horizontal.svg", "img/marca-waled-logo-vertical-color.png",
  "img/producto-pagina-web-colegio-campus.jpg", "img/producto-plataforma-moodle.jpg",
  "img/marca-microsoft-office-apps.png", "img/marca-google-workspace-apps.png",
  "img/docente-contenido-multimedia.jpg", "img/producto-ia-aplicada.jpg",
  "img/inicio-profesora-en-aula.avif",
  // Preserve URLs previously published as covers and responsive thumbnails.
  "img/producto-google-workspace.webp", "img/producto-google-workspace-card-480.webp", "img/producto-google-workspace-card-960.webp",
  "img/producto-microsoft-office.webp", "img/producto-microsoft-office-card-480.webp", "img/producto-microsoft-office-card-960.webp",
  "img/producto-aula-virtual.webp", "img/producto-aula-virtual-card-480.webp", "img/producto-aula-virtual-card-960.webp",
  "img/producto-evaluacion-digital.webp", "img/producto-evaluacion-digital-card-480.webp", "img/producto-evaluacion-digital-card-960.webp"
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
  const className = plan.featured ? "plan-card plan-card--featured card-motion" : "plan-card card-motion";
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
  const socialImageUrl = `${siteUrl}/img/producto-ia-aplicada.jpg`;
  const schema = { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${siteUrl}/#organization`, name: "Waled Innovations", url: pageUrl, logo: `${siteUrl}/img/marca-waled-logo-horizontal.svg`, sameAs: ["https://www.facebook.com/profile.php?id=61596493307760", "https://www.instagram.com/waled.oficial/", "https://www.tiktok.com/@waled_innovations?lang=es"] },
    { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: pageUrl, name: "Tecnología educativa y soluciones digitales | Waled Innovations", inLanguage: "es-GT", publisher: { "@id": `${siteUrl}/#organization` } },
    { "@type": "Service", "@id": `${siteUrl}/#service`, name: "Capacitación digital docente", serviceType: "Capacitación en herramientas digitales para docentes", provider: { "@id": `${siteUrl}/#organization` }, areaServed: { "@type": "Country", name: "Guatemala" }, audience: [{ "@type": "EducationalAudience", educationalRole: "teacher" }, { "@type": "BusinessAudience", audienceType: "Instituciones educativas" }] },
    { "@type": "Service", "@id": `${siteUrl}/#school-websites`, name: "Páginas web a la medida", description: "Creamos sitios web profesionales y personalizados para instituciones educativas, adaptados a la identidad, necesidades y objetivos de cada colegio.", serviceType: "Desarrollo de páginas web para colegios", provider: { "@id": `${siteUrl}/#organization` }, areaServed: { "@type": "Country", name: "Guatemala" }, audience: { "@type": "EducationalOrganization" } },
    { "@type": "Service", "@id": `${siteUrl}/#moodle-platforms`, name: "Plataformas virtuales de aprendizaje", description: "Implementación de entornos virtuales de aprendizaje para colegios que buscan complementar su educación mediante plataformas digitales.", serviceType: "Implementación de plataformas virtuales de aprendizaje Moodle", provider: { "@id": `${siteUrl}/#organization` }, areaServed: { "@type": "Country", name: "Guatemala" }, audience: { "@type": "EducationalOrganization" } }
  ]};
  productionHtml = productionHtml.replace(seoMarker, [
    `<link rel="canonical" href="${pageUrl}">`, `<meta property="og:url" content="${pageUrl}">`, `<meta property="og:image" content="${socialImageUrl}">`,
    '<meta property="og:image:type" content="image/jpeg">', '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="800">',
    '<meta property="og:image:alt" content="Computadora portátil mostrando un asistente de inteligencia artificial">', `<meta name="twitter:image" content="${socialImageUrl}">`,
    '<meta name="twitter:image:alt" content="Computadora portátil mostrando un asistente de inteligencia artificial">', `<script type="application/ld+json">${jsonLd(schema)}</script>`
  ].join("\n    "));
}


const blogBrand = "WALED Innovations";
const blogLogo = "img/marca-waled-logo-horizontal.svg";
const blogTitle = `Artículos de tecnología educativa | ${blogBrand}`;

const blogIcons = (prefix) => `
  <link rel="icon" href="${prefix}assets/icons/blog-favicon.ico" sizes="16x16 32x32 48x48">
  ${[16, 32, 48].map((size) => `<link rel="icon" type="image/png" sizes="${size}x${size}" href="${prefix}assets/icons/blog-favicon-${size}.png">`).join("\n  ")}
  <link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/icons/blog-apple-touch-icon.png">`;

const archiveHeader = (prefix) => `
  <header class="content-page__header blog-header articles-header">
    <label class="articles-search" for="article-search">
      <span class="sr-only">Buscar artículos</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"></circle><path d="m16 16 4.2 4.2"></path></svg>
      <input id="article-search" type="search" placeholder="Buscar artículos" autocomplete="off" data-article-search>
    </label>
    <a class="content-page__brand articles-header__brand" href="${prefix}" aria-label="${blogBrand}, inicio">
      <img src="${prefix}${blogLogo}" alt="" width="463" height="140">
    </a>
    <a class="content-page__back articles-header__home" href="${prefix}">Inicio</a>
  </header>`;

const archiveFooter = (prefix) => `
  <footer class="content-page__footer articles-footer">
    <a class="articles-footer__brand" href="${prefix}" aria-label="${blogBrand}, inicio">
      <img src="${prefix}${blogLogo}" alt="" width="463" height="140">
    </a>
    <nav class="articles-footer__social" aria-label="Redes sociales">
      <a href="https://www.facebook.com/profile.php?id=61596493307760" target="_blank" rel="noopener noreferrer" aria-label="Facebook de WALED Innovations">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.1C24 5.4 18.6 0 12 0S0 5.4 0 12.1c0 6 4.4 11 10.1 11.9v-8.4h-3v-3.5h3V9.5c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9v2.2h3.3l-.5 3.5h-2.8V24c5.8-.9 10.2-5.9 10.2-11.9Z"></path></svg>
      </a>
      <a href="https://www.instagram.com/waled.oficial/" target="_blank" rel="noopener noreferrer" aria-label="Instagram de WALED Innovations">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M7.2 2h9.6A5.2 5.2 0 0 1 22 7.2v9.6a5.2 5.2 0 0 1-5.2 5.2H7.2A5.2 5.2 0 0 1 2 16.8V7.2A5.2 5.2 0 0 1 7.2 2Zm0 2A3.2 3.2 0 0 0 4 7.2v9.6A3.2 3.2 0 0 0 7.2 20h9.6a3.2 3.2 0 0 0 3.2-3.2V7.2A3.2 3.2 0 0 0 16.8 4H7.2ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"></path><circle cx="17.4" cy="6.7" r="1.2"></circle></svg>
      </a>
      <a href="https://www.tiktok.com/@waled_innovations?lang=es" target="_blank" rel="noopener noreferrer" aria-label="TikTok de WALED Innovations">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.7 8.1a7 7 0 0 1-4.1-1.4v8.1a5.8 5.8 0 1 1-5.8-5.8c.4 0 .8 0 1.2.1v3.2a2.7 2.7 0 1 0 1.5 2.5V2.5h3.2a6.8 6.8 0 0 0 4 4.5Z"></path></svg>
      </a>
    </nav>
    <nav class="articles-footer__links" aria-label="Enlaces del sitio">
      <a href="${prefix}">Inicio</a>
      <a href="${prefix}articulos/" aria-current="page">Artículos</a>
      <a href="${prefix}legal/">Información legal</a>
    </nav>
    <p>© 2026 WALED Innovations</p>
  </footer>`;

const blogPage = ({ prefix, title, description, type, metadata, bodyClass, body }) => `<!doctype html>
<html lang="es-GT">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f7fa">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <title>${escapeText(title)}</title>
  <meta name="description" content="${escapeText(description)}">
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${escapeText(title)}">
  <meta property="og:description" content="${escapeText(description)}">
  <meta property="og:site_name" content="${blogBrand}">
  <meta name="twitter:card" content="summary_large_image">
  ${metadata}
  ${blogIcons(prefix)}
  <link rel="stylesheet" href="${prefix}css/site.css">
</head>
<body class="content-page blog-page ${bodyClass}">
  <a class="skip-link" href="#contenido">Saltar al contenido</a>
  ${bodyClass === "blog-index" ? archiveHeader(prefix) : `<header class="content-page__header blog-header">
    <a class="content-page__brand" href="${prefix}" aria-label="${blogBrand}, inicio">
      <img src="${prefix}${blogLogo}" alt="" width="463" height="140">
    </a>
    <nav aria-label="Navegación de la biblioteca">
      <a class="content-page__back" href="${prefix}">Inicio</a>
      ${type === "article" ? '<a class="content-page__back" href="../">Todos los artículos</a>' : ""}
    </nav>
  </header>`}
  ${body}
  ${bodyClass === "blog-index" ? archiveFooter(prefix) : `<footer class="content-page__footer blog-footer">
    <p>© ${publicationDate.slice(0, 4)} ${blogBrand}</p>
    <a href="${prefix}legal/">Información legal</a>
  </footer>`}
  <script src="${prefix}js/card-motion.js" defer></script>
  ${bodyClass === "blog-index" ? `<script src="${prefix}js/articles.js" defer></script>` : ""}
  <script src="${prefix}js/main.js" defer></script>
</body>
</html>`;

const renderIndex = () => {
  const categories = ["Estrategia educativa", "Desarrollo profesional", "Herramientas prácticas", "Uso responsable de IA", "Plataformas educativas", "Creación de contenido", "Evaluación educativa", "Presencia digital"]
    .filter((category) => articles.some((article) => article.category === category));
  const categoryButtons = ["Todos", ...categories].map((category, index) => `
    <button class="articles-category__chip${index === 0 ? " is-active" : ""}" type="button" data-article-category="${escapeText(category)}" aria-pressed="${index === 0}">${escapeText(category)}</button>`).join("");
  const cards = articles.map((article, index) => `
    <article class="article-card card-motion" data-article-card data-category="${escapeText(article.category)}" data-search="${escapeText(`${article.title} ${article.description} ${article.category}`)}">
      <a class="article-card__link" href="${article.slug}/"
        aria-label="Leer artículo: ${escapeText(article.shortTitle)}">
      <div class="article-card__image">
        <img src="../img/${cardImage(article, 480)}"
          srcset="../img/${cardImage(article, 480)} 480w, ../img/${cardImage(article, 960)} 960w"
          sizes="(max-width: 47.99rem) calc(100vw - 2rem), (max-width: 74.99rem) calc((100vw - 4rem) / 2), (100vw - 8.5rem) / 4"
          alt="${escapeText(article.imageAlt)}" width="480" height="270" decoding="async" loading="lazy">
      </div>
      <div class="article-card__body">
        <p class="article-card__category">${escapeText(article.category)}</p>
        <h2>${escapeText(article.shortTitle)}</h2>
        <div class="article-card__footer">
          <span>WALED Innovations</span>
          <span>${escapeText(article.readingTime)}</span>
        </div>
      </div>
      </a>
    </article>`).join("");
  const url = `${siteUrl}/articulos/`;
  const image = `${siteUrl}/img/${articles[0].image}`;
  const metadata = siteUrl ? `<link rel="canonical" href="${url}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:alt" content="${escapeText(articles[0].imageAlt)}">
  <meta name="twitter:image" content="${image}">` : "";
  const description = "Guías prácticas sobre tecnología educativa, formación docente e innovación para centros educativos de Guatemala.";
  return blogPage({ prefix: "../", title: blogTitle, description, type: "website", metadata, bodyClass: "blog-index", body: `
  <main class="content-page__main" id="contenido">
    <header class="content-page__hero blog-intro">
      <h1>Artículos y recursos</h1>
      <p class="content-page__lead">${description}</p>
    </header>
    <nav class="articles-category" aria-label="Filtrar artículos por categoría">
      <div class="articles-category__scroll">${categoryButtons}</div>
    </nav>
    <section class="article-grid" aria-label="Artículos publicados" data-articles-grid>
      ${cards}
    </section>
    <p class="articles-empty" data-article-empty aria-live="polite" hidden>No se encontraron artículos</p>
  </main>` });
};

const renderArticleVideo = ({ id, title, description }) => {
  if (!/^[\w-]{11}$/.test(id)) throw new Error(`ID de YouTube inválido: ${id}`);
  return `
    <figure class="article-video">
      <figcaption><strong>${escapeText(title)}</strong><p>${escapeText(description)}</p></figcaption>
      <div class="video-consent" data-video-embed data-video-id="${id}" data-video-title="${escapeText(title)}">
        <button class="video-consent__load" type="button" aria-label="Reproducir video: ${escapeText(title)}">
          <span class="video-consent__play" aria-hidden="true">▶</span>
        </button>
      </div>
      <a href="https://www.youtube.com/watch?v=${id}">Ver el video en YouTube</a>
    </figure>`;
};

const publicationLabel = new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeZone: "UTC" })
  .format(new Date(publicationDate));

const renderArticle = (article) => {
  const { slug, title, seoTitle, description, shortTitle, category, readingTime, image, imageWidth, imageHeight, imageAlt } = article;
  const articleUrl = `${siteUrl}/articulos/${slug}/`;
  const imageUrl = `${siteUrl}/img/${image}`;
  const organization = { "@type": "Organization", name: blogBrand, url: `${siteUrl}/` };
  const schema = { "@context": "https://schema.org", "@graph": [
    { "@type": article.schemaType || "BlogPosting", "@id": `${articleUrl}#article`, headline: title, description,
      image: { "@type": "ImageObject", url: imageUrl, width: imageWidth, height: imageHeight },
      datePublished: publicationDate, dateModified: publicationDate, inLanguage: "es-GT", author: organization,
      publisher: { ...organization, logo: { "@type": "ImageObject", url: `${siteUrl}/${blogLogo}` } },
      mainEntityOfPage: articleUrl, keywords: article.keyword },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Artículos", item: `${siteUrl}/articulos/` },
      { "@type": "ListItem", position: 3, name: shortTitle, item: articleUrl }
    ] }
  ] };
  const absolute = siteUrl ? `
    <link rel="canonical" href="${articleUrl}">
    <meta property="og:url" content="${articleUrl}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:width" content="${imageWidth}">
    <meta property="og:image:height" content="${imageHeight}">
    <meta property="og:image:alt" content="${escapeText(imageAlt)}">
    <meta name="twitter:image" content="${imageUrl}">
    <script type="application/ld+json">${jsonLd(schema)}</script>` : "";
  const metadata = `
    <meta property="article:published_time" content="${publicationDate}">
    <meta property="article:modified_time" content="${publicationDate}">
    <meta property="article:author" content="${blogBrand}">
    ${absolute}`;
  const paragraphs = (items) => items.map((paragraph) => `<p>${paragraph}</p>`).join("\n");
  const sections = [...article.sections, ...(article.extraSections || []), article.closing].filter(Boolean)
    .map(({ heading, paragraphs: items, steps, bullets, video, highlight }) => `
    <section${highlight ? ' class="article__highlight"' : ""}>
      <h2>${escapeText(heading)}</h2>
      ${steps ? `<ol>${steps.map((step) => `<li>${step}</li>`).join("")}</ol>` : ""}
      ${bullets ? `<ul>${bullets.map((item) => `<li><strong>${escapeText(item.heading)}:</strong> ${item.text}</li>`).join("")}</ul>` : ""}
      ${paragraphs(items || [])}
      ${video ? renderArticleVideo(video) : ""}
    </section>`).join("");
  const sources = (article.sources || []).map(([name, url]) => `<li><a href="${escapeText(url)}">${escapeText(name)}</a></li>`).join("");
  const sourcesSection = sources
    ? `<section class="article__sources" aria-labelledby="fuentes"><h2 id="fuentes">Fuentes consultadas</h2><ul>${sources}</ul></section>`
    : "";
  return blogPage({ prefix: "../../", title: seoTitle, description, type: "article", metadata, bodyClass: "article-page", body: `
  <main id="contenido">
    <nav class="breadcrumbs" aria-label="Ruta de navegación">
      <ol><li><a href="../../">Inicio</a></li><li><a href="../">Artículos</a></li><li aria-current="page">${escapeText(shortTitle)}</li></ol>
    </nav>
    <article class="article">
      <header class="article__header">
        <p class="content-page__eyebrow">${escapeText(category)}</p>
        <h1>${escapeText(title)}</h1>
        <p class="article__dek">${escapeText(description)}</p>
        <div class="article__meta"><span>Por ${blogBrand}</span><time datetime="${publicationDate}">${publicationLabel}</time><span>${escapeText(readingTime)}</span></div>
      </header>
      <figure class="article__hero">
        <img src="../../img/${image}" alt="${escapeText(imageAlt)}" width="${imageWidth}" height="${imageHeight}" fetchpriority="high">
      </figure>
      <div class="article__body">
        ${paragraphs(article.intro)}
        ${sections}
        ${sourcesSection}
        <section class="article-cta">
          <h2>Capacitación digital para docentes</h2>
          <p>Conozca las opciones de ${blogBrand} para equipos de colegios y docentes individuales.</p>
          <div class="article-cta__actions">
            <a class="button" href="../../#planes">Ver planes institucionales</a>
            <a class="button button--secondary" href="../../#planes">Ver planes individuales</a>
          </div>
        </section>
        <a class="article__back" href="../">Volver a todos los artículos</a>
      </div>
    </article>
  </main>` });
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
