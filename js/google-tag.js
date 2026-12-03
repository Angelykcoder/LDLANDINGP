(() => {
  "use strict";

  // El correo usa un ID de contenedor GTM, no un ID G- de Google Analytics.
  // Conserva la inicialización que Google incluyó y carga el contenedor externo.
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtm.js?id=GTM-TJ643F39";
  document.head.appendChild(script);
})();
