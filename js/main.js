(function () {
  "use strict";

  // Mobile navigation toggle
  var toggle = document.querySelector(".nav-toggle");
  var navList = document.querySelector(".nav-list");

  if (toggle && navList) {
    toggle.addEventListener("click", function () {
      var isOpen = navList.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    navList.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        navList.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navList.classList.contains("is-open")) {
        navList.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  // Chapter bar on long pages
  var hero = document.querySelector(".page-hero");
  var heads = hero ? Array.from(document.querySelectorAll("main > .section h2")) : [];
  if (heads.length > 4 && "IntersectionObserver" in window) {
    var bar = document.createElement("nav");
    var list = document.createElement("ul");
    bar.className = "chapters";
    bar.setAttribute("aria-label", "On this page");
    var links = new Map();
    heads.forEach(function (h, i) {
      var section = h.closest(".section");
      if (links.has(section)) return;
      if (!section.id) section.id = "part-" + (i + 1);
      var item = document.createElement("li");
      var link = document.createElement("a");
      link.href = "#" + section.id;
      link.textContent = h.textContent;
      item.append(link);
      list.append(item);
      links.set(section, link);
    });
    bar.append(list);
    hero.after(bar);
    document.documentElement.classList.add("has-chapters");
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var link = links.get(e.target);
        if (scrollY < hero.offsetHeight / 2) list.scrollLeft = 0;
        if (!e.isIntersecting) return link.removeAttribute("aria-current");
        link.setAttribute("aria-current", "true");
        list.scrollLeft = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2;
      });
    }, { rootMargin: "-25% 0px -74% 0px" });
    links.forEach(function (link, section) { spy.observe(section); });
  }

  // Heavy 3D views: phones and data-saver visitors start them with a tap, everyone else gets them as the page loads
  var light = matchMedia("(max-width: 760px)").matches || (navigator.connection && navigator.connection.saveData);
  document.addEventListener("DOMContentLoaded", function () { document.querySelectorAll("script[data-view]").forEach(function (tag) {
    var root = document.querySelector(tag.dataset.view);
    var start = function () {
      var script = document.createElement("script");
      if (tag.dataset.module) script.type = "module";
      script.src = tag.dataset.src;
      document.body.append(script);
    };
    if (!light) return start();
    var button = document.createElement("button");
    var text = document.createElement("span");
    button.type = "button";
    button.className = "view-start";
    button.style.backgroundImage = "url(" + tag.dataset.poster + ")";
    text.textContent = "Open in 3D (" + tag.dataset.size + ")";
    button.append(text);
    button.addEventListener("click", function () {
      root.classList.remove("view-wait");
      button.remove();
      start();
    });
    root.classList.add("view-wait");
    root.querySelector(".k3d-stage").append(button);
  }); });

  // Current-year footer stamp
  var yearEl = document.querySelector("[data-year]");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
})();
