// Full-screen menu behind the hamburger button.
// Without JavaScript the links stay visible as a plain row (see .no-js styles).
(function () {
  var toggle = document.querySelector(".menu-toggle");
  var menu = document.getElementById("site-menu");
  if (!toggle || !menu) return;

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
    if (open) {
      var first = menu.querySelector("a");
      if (first) first.focus();
    }
  }

  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("menu-open")) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Keep keyboard focus inside the open menu (the toggle stays reachable to close it).
  document.addEventListener("focusin", function (e) {
    if (!document.body.classList.contains("menu-open")) return;
    if (!menu.contains(e.target) && e.target !== toggle) toggle.focus();
  });
})();
