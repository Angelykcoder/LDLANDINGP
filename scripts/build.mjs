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
["404.html", "google68889c5d24e8e40f.html", "css", "js", "assets", "legal", "gracias"].forEach((entry) => copy(entry));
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

const blogPage = ({ prefix, title, description, type, metadata, bodyClass, body }) => `<!doctype html>
<html lang="es-GT">
<head>
  <script defer src="${prefix}js/google-tag.js"></script>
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
  <header class="content-page__header blog-header">
    <a class="content-page__brand" href="${prefix}" aria-label="${blogBrand}, inicio">
      <img src="${prefix}${blogLogo}" alt="" width="463" height="140">
    </a>
    <nav aria-label="Navegación de la biblioteca">
      <a class="content-page__back" href="${prefix}">Inicio</a>
      ${type === "article" ? '<a class="content-page__back" href="../">Todos los artículos</a>' : ""}
    </nav>
  </header>
  ${body}
  <footer class="content-page__footer blog-footer">
    <p>© ${publicationDate.slice(0, 4)} ${blogBrand}</p>
    <a href="${prefix}legal/">Información legal</a>
  </footer>
  <script src="${prefix}js/main.js" defer></script>
</body>
</html>`;

const renderIndex = () => {
  const orderedArticles = [
    ...articles.filter((article) => article.slug === "importancia-pagina-web-colegio"),
    ...articles.filter((article) => article.slug !== "importancia-pagina-web-colegio")
  ];
  const cards = orderedArticles.map((article, index) => `
    <article class="article-card">
      <a class="article-card__link" href="${article.slug}/"
        aria-label="Leer artículo: ${escapeText(article.shortTitle)}">
      <div class="article-card__image">
        <img src="../img/${cardImage(article, 480)}"
          srcset="../img/${cardImage(article, 480)} 480w, ../img/${cardImage(article, 960)} 960w"
          sizes="(max-width: 36rem) calc(100vw - 2rem), (max-width: 78rem) calc((97vw - 2rem) / 2), 36.75rem"
          alt="${escapeText(article.imageAlt)}" width="480" height="270" decoding="async"${index === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}>
      </div>
      <div class="article-card__body">
        <h2>${escapeText(article.shortTitle)}</h2>
        <p class="article-card__description">${escapeText(article.description)}</p>
        <div class="article-card__footer">
          <div class="article-card__details">
            <p class="article-card__category">${escapeText(article.category)}</p>
            <p class="article-card__meta">${escapeText(article.readingTime)}</p>
          </div>
          <span class="article-card__cta" aria-hidden="true">Leer artículo</span>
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
    <div class="article-grid">${cards}</div>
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
