import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { articles } from "../content/articles.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buildScript = join(root, "scripts", "build.mjs");
const testUrl = "https://example.com";
const readBlogHtml = (...parts) => new TextDecoder("utf-8", { fatal: true })
  .decode(readFileSync(join(root, "dist", "articulos", ...parts, "index.html")));
const hasDamagedText = (html) => /\uFFFD|Ã[\u0080-\u00BF]|Â[\u0080-\u00BF]|â€/u.test(html)
  || /\p{L}\?\p{L}/u.test(html.replace(/<[^>]+>/g, " "));

const runBuild = (env) => {
  const result = spawnSync(process.execPath, [buildScript], {
    cwd: root,
    env,
    encoding: "utf8"
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "Falló el build SEO.");
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error("FAIL: " + message);
  console.log("PASS: " + message);
};

try {
  runBuild({ ...process.env, SITE_URL: testUrl });
  const html = readFileSync(join(root, "dist", "index.html"), "utf8");
  const articlesHtml = readBlogHtml();
  const robots = readFileSync(join(root, "dist", "robots.txt"), "utf8");
  const sitemap = readFileSync(join(root, "dist", "sitemap.xml"), "utf8");

  assert(html.includes('<link rel="canonical" href="https://example.com/">'), "El build genera canonical absoluto.");
  assert(html.includes('property="og:url" content="https://example.com/"'), "El build genera og:url absoluto.");
  assert(html.includes('property="og:image" content="https://example.com/img/'), "El build configura imagen Open Graph.");
  assert(html.includes('name="twitter:image" content="https://example.com/img/'), "El build configura imagen de Twitter.");
  assert(html.includes('type="application/ld+json"') && html.includes('"@type":"Service"')
    && html.includes('"name":"Páginas web a la medida"')
    && html.includes('"name":"Plataformas virtuales de aprendizaje"'), "El build registra los servicios educativos en Schema.org.");
  assert(sitemap.includes("<loc>https://example.com/</loc>"), "El sitemap contiene la URL canónica.");
  assert(articlesHtml.includes('<link rel="canonical" href="https://example.com/articulos/">'), "La página de artículos genera canonical absoluto.");
  assert(articlesHtml.includes('property="og:url" content="https://example.com/articulos/"'), "La página de artículos genera og:url absoluto.");
  assert(sitemap.includes("<loc>https://example.com/articulos/</loc>"), "El sitemap contiene la página de artículos.");
  assert(articles.length === 9, "El manifiesto editorial contiene nueve artículos.");
  assert(articlesHtml.includes('<meta charset="utf-8">') && (articlesHtml.match(/aria-label="Leer artículo:/g) || []).length === articles.length && !hasDamagedText(articlesHtml), "El índice conserva sus nueve enlaces acentuados en UTF-8.");
  assert(articlesHtml.includes("img/marca-waled-logo-horizontal.svg"), "El índice usa el logo horizontal del inicio de WALED Innovations.");
  assert(articlesHtml.indexOf('href="importancia-pagina-web-colegio/"') < articlesHtml.indexOf('href="innovacion-tecnologica-educacion/"') && articlesHtml.includes('alt="Directora de colegio revisa el sitio web institucional en una computadora"'), "La tarjeta del nuevo artículo aparece primero y conserva su texto alternativo.");
  for (const [filename, size] of [[ "blog-favicon-16.png", 16 ], [ "blog-favicon-32.png", 32 ], [ "blog-favicon-48.png", 48 ], [ "blog-apple-touch-icon.png", 180 ]]) {
    const image = readFileSync(join(root, "dist", "assets", "icons", filename));
    assert(articlesHtml.includes(filename) && image.readUInt32BE(16) === size && image.readUInt32BE(20) === size, `${filename} se publica y tiene las dimensiones declaradas.`);
  }
  const ico = readFileSync(join(root, "dist", "assets", "icons", "blog-favicon.ico"));
  assert(articlesHtml.includes("blog-favicon.ico") && ico.readUInt16LE(4) === 3, "El blog usa el favicon de marca en formato ICO.");
  articles.forEach((article) => {
    const sections = [...article.sections, ...(article.extraSections || []), article.closing].filter(Boolean);
    const articleWords = [...article.intro, ...sections.flatMap((section) => [
      ...(section.steps || []),
      ...(section.bullets || []).map((item) => `${item.heading} ${item.text}`),
      ...(section.paragraphs || [])
    ])]
      .join(" ").replace(/<[^>]*>/g, " ").trim().split(/\s+/).length;
    const articleHtml = readBlogHtml(article.slug);
    const articleUrl = `https://example.com/articulos/${article.slug}/`;
    assert(articleHtml.includes(`<link rel="canonical" href="${articleUrl}">`), `${article.slug} genera canonical absoluto.`);
    assert(articleHtml.includes('property="og:type" content="article"') && articleHtml.includes(`property="og:url" content="${articleUrl}"`), `${article.slug} genera Open Graph de artículo.`);
    assert(articleHtml.includes(`"@type":"${article.schemaType || "BlogPosting"}"`) && articleHtml.includes('"@type":"BreadcrumbList"'), `${article.slug} genera datos estructurados.`);
    assert((articleHtml.match(/<h1\b/g) || []).length === 1, `${article.slug} conserva un H1 único.`);
    assert(articleHtml.includes('<meta charset="utf-8">') && articleHtml.includes(">Todos los artículos</a>") && !hasDamagedText(articleHtml), `${article.slug} conserva sus textos en UTF-8.`);
    assert(articleHtml.includes('href="../../#planes"'), `${article.slug} enlaza a los planes reales.`);
    assert(articleHtml.includes('<a class="content-page__brand" href="../../"') && articleHtml.includes('src="../../img/marca-waled-logo-horizontal.svg"'), `${article.slug} enlaza el mismo logo horizontal de inicio desde la ruta anidada.`);
    assert(articleHtml.includes('href="../../assets/icons/blog-favicon.ico"') && articleHtml.includes('href="../../assets/icons/blog-apple-touch-icon.png"'), `${article.slug} resuelve los favicons de marca desde su ruta anidada.`);
    assert(sitemap.includes(`<loc>${articleUrl}</loc>`), `${article.slug} está incluido en el sitemap.`);
    assert(articleWords >= 900 && articleWords <= 1400, `${article.slug} conserva profundidad editorial de 900 a 1,400 palabras.`);
  });
  const webArticle = articles.find((article) => article.slug === "importancia-pagina-web-colegio");
  const webArticleHtml = readBlogHtml("importancia-pagina-web-colegio");
  assert(Boolean(webArticle) && articlesHtml.includes("Presencia digital") && articlesHtml.includes("6 min de lectura"), "La biblioteca muestra la ficha de implementación del artículo de presencia digital.");
  assert(webArticleHtml.includes("Qué debe incluir la página web de un colegio") && webArticleHtml.includes("<strong>Inicio claro:</strong>") && webArticleHtml.includes("<ol>"), "El artículo conserva sus viñetas con encabezados en negrita y los pasos ordenados.");
  assert(
    webArticleHtml.includes("../innovacion-tecnologica-educacion/")
      && webArticleHtml.includes("../aulas-virtuales-moodle-colegios/")
      && webArticleHtml.includes("../google-workspace-para-docentes/")
      && webArticleHtml.includes("../../#soluciones-digitales")
      && webArticleHtml.includes("../../#contacto"),
    "El artículo enlaza lecturas relacionadas, el servicio de páginas web y el contacto."
  );
  const pillarHtml = readFileSync(join(root, "dist", "articulos", "innovacion-tecnologica-educacion", "index.html"), "utf8");
  articles.slice(1).forEach((article) => assert(pillarHtml.includes(`../${article.slug}/`), `El artículo pilar enlaza ${article.slug}.`));
  assert(robots.includes("Sitemap: https://example.com/sitemap.xml"), "robots.txt anuncia el sitemap.");
  assert(existsSync(join(root, "dist", "img", "producto-ia-aplicada.jpg")), "La imagen social existe en producción.");
  assert(readFileSync(join(root, "dist", "google68889c5d24e8e40f.html"), "utf8") === readFileSync(join(root, "google68889c5d24e8e40f.html"), "utf8"), "El HTML de verificación de Google se conserva en la raíz publicada.");
} finally {
  runBuild(process.env);
}

console.log("Generación SEO dependiente del dominio completada sin errores.");
