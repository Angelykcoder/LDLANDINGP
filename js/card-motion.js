(function () {
  "use strict";

  window.LD = window.LD || {};
  var observers = new WeakMap();

  window.LD.animateCardGrid = function (grid) {
    if (!grid) return;
    grid.classList.remove("card-motion-grid--entering");

    if (typeof window.IntersectionObserver !== "function") {
      grid.classList.add("card-motion-grid--entering");
      return;
    }

    var observer = observers.get(grid);
    if (!observer) {
      observer = new window.IntersectionObserver(function (entries, instance) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("card-motion-grid--entering");
          instance.unobserve(entry.target);
        });
      }, { threshold: 0.12 });
      observers.set(grid, observer);
    }

    observer.unobserve(grid);
    observer.observe(grid);
  };
})();
