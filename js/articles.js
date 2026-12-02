(function () {
  "use strict";

  var search = document.querySelector("[data-article-search]");
  var categoryButtons = Array.prototype.slice.call(document.querySelectorAll("[data-article-category]"));
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-article-card]"));
  var emptyState = document.querySelector("[data-article-empty]");
  var grid = document.querySelector("[data-articles-grid]");
  var activeCategory = "Todos";

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("es-GT").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function filterArticles() {
    var query = normalize(search && search.value);
    var visibleCount = 0;

    cards.forEach(function (card) {
      var categoryMatches = activeCategory === "Todos" || card.getAttribute("data-category") === activeCategory;
      var searchMatches = !query || normalize(card.getAttribute("data-search")).includes(query);
      var isVisible = categoryMatches && searchMatches;
      card.hidden = !isVisible;
      if (isVisible) visibleCount += 1;
    });

    if (emptyState) emptyState.hidden = visibleCount > 0;
  }

  categoryButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      activeCategory = button.getAttribute("data-article-category") || "Todos";
      categoryButtons.forEach(function (item) {
        var isActive = item === button;
        item.classList.toggle("is-active", isActive);
        item.setAttribute("aria-pressed", String(isActive));
      });
      filterArticles();
    });
  });

  if (search) search.addEventListener("input", filterArticles);
  filterArticles();
  if (window.LD && typeof window.LD.animateCardGrid === "function") window.LD.animateCardGrid(grid);
})();
