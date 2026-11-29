import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { articles } from "../content/articles.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buildScript = join(root, "scripts", "build.mjs");
const testUrl = "https://example.com";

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
  const articlesHtml = readFileSync(join(root, "dist", "articulos", "index.html"), "utf8");
  const robots = readFileSync(join(root, "dist", "robots.txt"), "utf8");
  const sitemap = readFileSync(join(root, "dist", "sitemap.xml"), "utf8");

  assert(html.includes('<link rel="canonical" href="https://example.com/">'), "El build genera canonical absoluto.");
  assert(html.includes('property="og:url" content="https://example.com/"'), "El build genera og:url absoluto.");
  assert(html.includes('property="og:image" content="https://example.com/img/'), "El build configura imagen Open Graph.");
  assert(html.includes('name="twitter:image" content="https://example.com/img/'), "El build configura imagen de Twitter.");
  assert(html.includes('type="application/ld+json"') && html.includes('"@type":"Service"'), "El build inserta Schema.org JSON-LD.");
  assert(sitemap.includes("<loc>https://example.com/</loc>"), "El sitemap contiene la URL canónica.");
  assert(articlesHtml.includes('<link rel="canonical" href="https://example.com/articulos/">'), "La página de artículos genera canonical absoluto.");
  assert(articlesHtml.includes('property="og:url" content="https://example.com/articulos/"'), "La página de artículos genera og:url absoluto.");
  assert(sitemap.includes("<loc>https://example.com/articulos/</loc>"), "El sitemap contiene la página de artículos.");
  assert(articles.length === 8, "El manifiesto editorial contiene ocho artículos.");
  articles.forEach((article) => {
    const articleWords = [...article.intro, ...article.sections.flatMap((section) => section.paragraphs), ...(article.extraSections || []).flatMap((section) => section.paragraphs), ...(article.closing?.paragraphs || [])]
      .join(" ").replace(/<[^>]*>/g, " ").trim().split(/\s+/).length;
    const articleHtml = readFileSync(join(root, "dist", "articulos", article.slug, "index.html"), "utf8");
    const articleUrl = `https://example.com/articulos/${article.slug}/`;
    assert(articleHtml.includes(`<link rel="canonical" href="${articleUrl}">`), `${article.slug} genera canonical absoluto.`);
    assert(articleHtml.includes('property="og:type" content="article"') && articleHtml.includes(`property="og:url" content="${articleUrl}"`), `${article.slug} genera Open Graph de artículo.`);
    assert(articleHtml.includes('"@type":"BlogPosting"') && articleHtml.includes('"@type":"BreadcrumbList"'), `${article.slug} genera datos estructurados.`);
    assert((articleHtml.match(/<h1\b/g) || []).length === 1, `${article.slug} conserva un H1 único.`);
    assert(articleHtml.includes('href="../../#planes"'), `${article.slug} enlaza a los planes reales.`);
    assert(sitemap.includes(`<loc>${articleUrl}</loc>`), `${article.slug} está incluido en el sitemap.`);
    assert(articleWords >= 900 && articleWords <= 1400, `${article.slug} conserva profundidad editorial de 900 a 1,400 palabras.`);
  });
  const pillarHtml = readFileSync(join(root, "dist", "articulos", "innovacion-tecnologica-educacion", "index.html"), "utf8");
  articles.slice(1).forEach((article) => assert(pillarHtml.includes(`../${article.slug}/`), `El artículo pilar enlaza ${article.slug}.`));
  assert(robots.includes("Sitemap: https://example.com/sitemap.xml"), "robots.txt anuncia el sitemap.");
  assert(existsSync(join(root, "dist", "img", "ia-aplicada.jpg")), "La imagen social existe en producción.");
} finally {
  runBuild(process.env);
}

console.log("Generación SEO dependiente del dominio completada sin errores.");
