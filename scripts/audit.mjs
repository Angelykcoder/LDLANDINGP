import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const failures = [];
const pass = (message) => console.log(`PASS: ${message}`);
const assert = (condition, message) => condition ? pass(message) : failures.push(message);

const sourceHtml = readFileSync(join(root, "index.html"), "utf8");
const productionHtml = readFileSync(join(dist, "index.html"), "utf8");
const configCode = readFileSync(join(root, "js/config.js"), "utf8");
const baseCss = readFileSync(join(root, "css/base.css"), "utf8");
const legalHtml = readFileSync(join(root, "legal/index.html"), "utf8");
const notFoundHtml = readFileSync(join(root, "404.html"), "utf8");
const articlesHtml = readFileSync(join(root, "articulos/index.html"), "utf8");
const thanksHtml = readFileSync(join(root, "gracias/index.html"), "utf8");
const legalManifest = JSON.parse(readFileSync(join(root, "content/legal/documentos.json"), "utf8"));
const businessData = JSON.parse(readFileSync(join(root, "content/business/datos-empresariales.json"), "utf8"));
const sandbox = { window: {} };
vm.runInNewContext(configCode, sandbox);
const config = sandbox.window.LD.config;

const expectedCategories = {
  institutional: [
    ["Plan Esencial", "Q1,500", [
      "Acceso durante 30 días desde el primer lunes siguiente a la contratación.",
      "Capacidad para 10 profesores.",
      "Certificado privado de capacitación.",
      "Elección de 1 curso para todos los profesores."
    ]],
    ["Plan Institucional", "Q2,600", [
      "Acceso durante 30 días desde el primer lunes siguiente a la contratación.",
      "Capacidad para 20 profesores.",
      "Certificado privado de capacitación.",
      "Elección de 2 cursos.",
      "Cada profesor puede escoger los cursos que desea realizar."
    ]],
    ["Plan Integral", "Q3,900", [
      "Acceso durante 30 días desde el primer lunes siguiente a la contratación.",
      "Capacidad para 35 profesores.",
      "Certificado privado de capacitación.",
      "Elección de 3 cursos.",
      "Cada profesor puede escoger los cursos que desea realizar.",
      "Conferencia en vivo para resolver dudas.",
      "Una conferencia grupal semanal por Google Meet.",
      "Explicación y acompañamiento de los temas."
    ]]
  ],
  individual: [
    ["Plan Esencial", "Q175", [
      "Acceso a 1 curso.",
      "Acceso durante 30 días desde la activación de la cuenta.",
      "Certificado privado de capacitación por curso aprobado.",
      "Material de aprendizaje.",
      "Evaluaciones del curso.",
      "Soporte por WhatsApp o llamada, de lunes a domingo, con respuesta estimada de 1 a 8 horas."
    ]],
    ["Plan Profesional", "Q275", [
      "Acceso a 2 cursos.",
      "Acceso durante 30 días desde la activación de la cuenta.",
      "Certificado privado de capacitación por cada curso aprobado.",
      "Elección libre de los cursos.",
      "Material de aprendizaje.",
      "Evaluaciones de los cursos.",
      "Soporte por WhatsApp o llamada, de lunes a domingo, con respuesta estimada de 1 a 8 horas."
    ]],
    ["Plan Integral", "Q375", [
      "Acceso a 3 cursos.",
      "Acceso durante 30 días desde la activación de la cuenta.",
      "Certificado privado de capacitación por cada curso aprobado.",
      "Elección libre de los cursos.",
      "Material de aprendizaje.",
      "Evaluaciones de los cursos.",
      "Soporte por WhatsApp o llamada, de lunes a domingo, con respuesta estimada de 1 a 8 horas."
    ]]
  ]
};

assert((sourceHtml.match(/<h1\b/g) || []).length === 1, "Existe un único H1.");
assert(sourceHtml.includes('lang="es"'), "El idioma del documento es español.");
assert(sourceHtml.includes('href="#contenido"'), "Existe enlace para saltar al contenido.");
assert(config.moodleUrl === "" && configCode.includes("TODO: Configurar aquí la URL definitiva"), "Moodle continúa sin URL inventada y conserva su TODO.");
assert(config.whatsappNumber === "", "No se inventó un número de WhatsApp.");
assert(
  sourceHtml.includes('src="https://www.youtube-nocookie.com/embed/Bn04VnK-qAE?rel=0&amp;modestbranding=1"')
    && sourceHtml.includes('title="Presentación de WALED Innovations sobre capacitación digital"')
    && sourceHtml.includes('loading="lazy"')
    && sourceHtml.includes('allowfullscreen')
    && !sourceHtml.includes("Reproducir presentación"),
  "La presentación muestra el iframe de YouTube directo y diferido sin botón de consentimiento."
);
const digitalProductsSection = sourceHtml.match(/<section class="digital-products\b[\s\S]*?<\/section>/)?.[0] || "";
assert(
  sourceHtml.indexOf('id="planes"') < sourceHtml.indexOf('id="soluciones-digitales"')
    && sourceHtml.indexOf('id="soluciones-digitales"') < sourceHtml.indexOf('id="preguntas"')
    && sourceHtml.includes('data-plan-category="digital-products"')
    && sourceHtml.includes('data-plan-panel="digital-products"'),
  "Otros productos aparece como una tercera opción del selector después de los planes."
);
assert(
  (digitalProductsSection.match(/<article class="digital-product-card card-motion"/g) || []).length === 2
    && digitalProductsSection.includes("Páginas web a la medida")
    && digitalProductsSection.includes("Plataformas virtuales (Moodle)")
    && digitalProductsSection.includes("atraer nuevas familias")
    && digitalProductsSection.includes("control de notas, asistencia, tareas y evaluaciones")
    && (digitalProductsSection.match(/class="digital-product-card card-motion"/g) || []).length === 2
    && digitalProductsSection.includes('data-whatsapp-message="schoolWebsite"')
    && digitalProductsSection.includes('data-whatsapp-message="moodlePlatform"'),
  "La sección contiene únicamente los dos productos comerciales solicitados y sus claves de contacto."
);
assert(
  digitalProductsSection.includes('src="img/producto-pagina-web-colegio-campus.jpg"')
    && digitalProductsSection.includes('src="img/producto-plataforma-moodle.jpg"')
    && (digitalProductsSection.match(/<img /g) || []).length === 2,
  "Las dos tarjetas cargan imágenes fotográficas locales de servicios educativos."
);
assert(
  digitalProductsSection.includes("card-motion")
    && readFileSync(join(root, "js/card-motion.js"), "utf8").includes("IntersectionObserver")
    && readFileSync(join(root, "css/components/card-motion.css"), "utf8").includes("prefers-reduced-motion: reduce"),
  "Planes y otros productos comparten animación escalonada con IntersectionObserver y movimiento reducido."
);
assert(
  !/Q\s?\d|\$\s?\d|usuarios|almacenamiento|módulos|características técnicas/i.test(digitalProductsSection),
  "La sección de productos no publica precios ni especificaciones no definidas."
);
assert(
  config.whatsappMessages.schoolWebsite === "Hola, estoy interesado en conocer más sobre el servicio de desarrollo de páginas web para colegios de WALED Innovations. Me gustaría solicitar información y una cotización."
    && config.whatsappMessages.moodlePlatform === "Hola, estoy interesado en conocer más sobre las plataformas virtuales de aprendizaje Moodle de WALED Innovations. Me gustaría recibir información y una cotización.",
  "La configuración contiene el mensaje indicado para cada producto."
);
assert(
  readFileSync(join(root, "js/main.js"), "utf8").includes('getAttribute("data-whatsapp-message")')
    && readFileSync(join(root, "js/main.js"), "utf8").includes("config.whatsappMessages[productMessage]"),
  "Los CTA de productos reutilizan la lógica de WhatsApp y su configuración de mensajes."
);
assert(sourceHtml.includes('data-moodle role="link" aria-disabled="true"') && sourceHtml.includes('tabindex="-1"'), "Moodle sin URL queda fuera del orden de tabulación.");
assert(sourceHtml.includes('aria-live="polite"') && sourceHtml.includes("data-plan-status"), "Los cambios de categoría tienen anuncio accesible.");
assert(sourceHtml.includes('class="nav-toggle"') && sourceHtml.includes('aria-controls="site-nav"'), "El menú móvil tiene un control accesible asociado.");
const siteNavigation = sourceHtml.match(/<nav class="site-nav"[^>]*>[\s\S]*?<\/nav>/)?.[0] || "";
assert(sourceHtml.includes('href="articulos/"') && articlesHtml.includes("Artículos y recursos") && !siteNavigation.includes("Otros productos"), "El menú conserva artículos y no duplica Otros productos en el encabezado.");
assert(
  sourceHtml.includes('name="consulta-contacto"')
    && sourceHtml.includes('method="POST"')
    && sourceHtml.includes('action="/gracias/"')
    && sourceHtml.includes('data-netlify="true"')
    && sourceHtml.includes('netlify-honeypot="bot-field"')
    && sourceHtml.includes('name="form-name" value="consulta-contacto"'),
  "El formulario estático contiene la configuración requerida por Netlify Forms."
);
assert(
  ["nombre", "correo", "telefono", "institucion", "mensaje"].every((name) => sourceHtml.includes(`name="${name}"`))
    && sourceHtml.includes('type="email" name="correo"')
    && sourceHtml.includes('type="tel" name="telefono"')
    && sourceHtml.includes('textarea name="mensaje"'),
  "Todos los campos de contacto tienen nombre y semántica adecuada."
);
assert(sourceHtml.includes('aria-labelledby="footer-legal-title"') && sourceHtml.includes('legal/#privacidad'), "El footer expone la sección de información legal.");
assert(!/html\s*\{[^}]*min-width/s.test(baseCss), "El documento no impone un ancho mínimo que bloquee el reflow.");
assert(sourceHtml.includes("SEO_ABSOLUTE_URLS") && sourceHtml.includes('twitter:card" content="summary_large_image"'), "El origen contiene el punto de inyección SEO y Twitter Card grande.");

Object.entries(expectedCategories).forEach(([categoryKey, expectedPlans]) => {
  const category = config.planCategories[categoryKey];
  assert(Boolean(category) && category.plans.length === 3, `${categoryKey} contiene exactamente tres planes.`);
  expectedPlans.forEach(([name, price, features], index) => {
    const plan = category.plans[index];
    assert(
      plan.name === name && plan.price === price && JSON.stringify(plan.features) === JSON.stringify(features),
      `${name} ${categoryKey} conserva precio y características exactas.`
    );
  });
});

const institutionalPlans = config.planCategories.institutional.plans;
const individualPlans = config.planCategories.individual.plans;
assert(institutionalPlans[1].featured === true && !institutionalPlans[2].featured, "Plan Institucional de Q2,600 es el único destacado institucional.");
assert(individualPlans[2].featured === true && individualPlans[2].badge === "Más conveniente", "Plan Integral individual usa el destaque discreto solicitado.");
assert(sourceHtml.indexOf(">Institucionales</button>") < sourceHtml.indexOf(">Individuales</button>"), "El selector presenta Institucionales antes de Individuales.");
assert(sourceHtml.includes('aria-selected="true"') && sourceHtml.includes('data-plan-panel="institutional"') && sourceHtml.includes('data-plan-panel="individual" hidden'), "Institucionales es la categoría inicial y ambos paneles existen.");
assert((productionHtml.match(/class="plan-card(?: plan-card--featured)? card-motion"/g) || []).length === 6, "Producción prerenderiza los seis planes de ambas categorías.");
assert(productionHtml.includes("Q1,500") && productionHtml.includes("Q2,600") && productionHtml.includes("Q3,900"), "Producción prerenderiza los tres precios institucionales.");
assert(productionHtml.includes("Q175") && productionHtml.includes("Q275") && productionHtml.includes("Q375"), "Producción prerenderiza los tres precios individuales.");
assert(config.whatsappMessages.plan.includes("{plan}") && individualPlans.every((plan) => plan.contactLabel.includes("Individual")), "Los mensajes de contacto identifican los planes individuales.");

const ids = [...sourceHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
assert(new Set(ids).size === ids.length, "No hay IDs duplicados.");

const fragments = [...sourceHtml.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
assert(fragments.every((fragment) => ids.includes(fragment)), "Todos los enlaces internos apuntan a IDs existentes.");

const localResources = [...sourceHtml.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((value) => !value.startsWith("#") && !value.startsWith("http") && value !== "/");
assert(localResources.every((resource) => existsSync(join(root, resource.split("#")[0]))), "Todos los recursos locales referenciados existen.");

const blankLinks = [...productionHtml.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].map((match) => match[0]);
assert(blankLinks.every((link) => /rel="[^"]*noopener[^"]*"/.test(link)), "Todo enlace con target=_blank usa noopener.");

["CODEX.md", "docs", "tmp", ".git"].forEach((entry) => {
  assert(!existsSync(join(dist, entry)), `${entry} no se publica.`);
});

["404.html", "robots.txt", "articulos/index.html", "gracias/index.html", "assets/icons/blog-favicon.ico", "assets/icons/blog-favicon-16.png", "assets/icons/blog-favicon-32.png", "assets/icons/blog-favicon-48.png", "assets/icons/blog-apple-touch-icon.png"].forEach((entry) => {
  assert(existsSync(join(dist, entry)) && statSync(join(dist, entry)).size > 0, `${entry} está incluido en producción.`);
});

assert(existsSync(join(dist, "legal", "index.html")), "La página accesible de información legal está incluida en producción.");
assert(legalManifest.documents.length === 7, "El inventario contiene los siete documentos legales solicitados.");
assert(
  legalManifest.documents.filter((document) => document.publication === "public_reference").length === 6
    && legalManifest.documents.some((document) => document.id === "contrato-institucional" && document.publication === "private_not_in_build"),
  "Seis documentos de referencia son consultables y el contrato institucional permanece privado."
);
assert(
  ["privacidad", "terminos", "contratacion", "cancelaciones", "pagos", "certificacion"].every((id) => legalHtml.includes(`id="${id}"`)),
  "La información legal pública contiene los seis documentos."
);
assert(
  !legalHtml.includes("Pendientes antes de aprobación definitiva")
    && !legalHtml.includes("Estas versiones sustituyen los textos públicos anteriores")
    && !legalHtml.includes("DOCUMENTOS DE REFERENCIA PENDIENTES DE REVISIÓN JURÍDICA Y CONTABLE")
    && !legalHtml.includes("Versión pública revisada")
    && !legalHtml.includes("legal-document__state"),
  "La página legal pública no expone notas internas de aprobación, revisión o versionado."
);
assert(
  businessData.contractualProvider.legalName.value === "WALED INNOVATION S.A."
    && businessData.contact.businessEmail.value === null
    && businessData.contact.telephone.value === null
    && businessData.technology.moodleUrl.value === null,
  "La denominación pública está registrada y los contactos pendientes permanecen sin valores inventados."
);
assert(
  !legalHtml.includes("9a calle")
    && !legalHtml.includes("Fundador")
    && !legalHtml.includes("CEO")
    && !legalHtml.includes("Director")
    && !legalHtml.includes("@"),
  "La página legal no expone dirección, nombres, cargos personales ni correos."
);
assert(!existsSync(join(dist, "docs", "legal", "CONTRATO_PRESTACION_SERVICIOS_INSTITUCIONES.md")), "El contrato institucional privado no se publica.");

const faviconFiles = [
  ["blog-favicon-16.png", 16],
  ["blog-favicon-32.png", 32],
  ["blog-favicon-48.png", 48],
  ["blog-apple-touch-icon.png", 180]
];
faviconFiles.forEach(([filename, expectedSize]) => {
  const data = readFileSync(join(dist, "assets", "icons", filename));
  assert(
    data.subarray(1, 4).toString("ascii") === "PNG"
      && data.readUInt32BE(16) === expectedSize
      && data.readUInt32BE(20) === expectedSize,
    `${filename} es un PNG de ${expectedSize} × ${expectedSize}.`
  );
});
const ico = readFileSync(join(dist, "assets", "icons", "blog-favicon.ico"));
assert(ico.readUInt16LE(0) === 0 && ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) === 3, "favicon.ico contiene los tamaños 16, 32 y 48 px.");
const faviconReferences = [sourceHtml, notFoundHtml, legalHtml, articlesHtml, thanksHtml].join("\n");
assert(
  faviconReferences.includes("assets/icons/blog-favicon.ico")
    && faviconReferences.includes("assets/icons/blog-favicon-48.png")
    && faviconReferences.includes("assets/icons/blog-apple-touch-icon.png")
    && !faviconReferences.includes("assets/icons/favicon.svg")
    && !faviconReferences.includes("assets/icons/favicon.ico"),
  "Todas las páginas enlazan el favicon del símbolo de WALED y no usan el monograma WI."
);

assert(existsSync(join(dist, "css/site.css")) && statSync(join(dist, "css/site.css")).size > 0, "Producción combina los estilos en una sola hoja CSS.");
assert((productionHtml.match(/<link rel="stylesheet"/g) || []).length === 1, "La página de producción solicita una sola hoja CSS.");

const netlify = readFileSync(join(root, "netlify.toml"), "utf8");
["Content-Security-Policy", "Cross-Origin-Opener-Policy", "X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy"].forEach((header) => {
  assert(netlify.includes(header), `Netlify declara ${header}.`);
});
assert(!netlify.includes("Strict-Transport-Security"), "HSTS queda pospuesto hasta verificar dominio, HTTPS y subdominios.");

if (failures.length) {
  failures.forEach((failure) => console.error(`FAIL: ${failure}`));
  process.exit(1);
}

console.log("Auditoría estática completada sin errores.");
