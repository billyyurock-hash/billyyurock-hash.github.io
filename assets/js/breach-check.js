/* Email breach check: sends the visitor's own address to the site's
   Cloudflare Worker, which queries Have I Been Pwned. */
(function () {
  "use strict";

  var form = document.getElementById("bc-form");
  if (!form) return;
  var api = form.getAttribute("data-api");
  var input = document.getElementById("bc-email");
  var own = document.getElementById("bc-own");
  var button = document.getElementById("bc-submit");
  var errorEl = document.getElementById("bc-error");
  var out = document.getElementById("bc-results");

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function fmtDate(iso) {
    var d = new Date(iso + "T00:00:00Z");
    return isNaN(d) ? iso : d.toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" });
  }

  var SERIOUS = ["Passwords", "Password hints", "Security questions and answers", "Credit cards", "Bank account numbers",
    "Social security numbers", "Government issued IDs", "Partial credit card data", "Auth tokens"];

  function advice(breaches) {
    var classes = {};
    breaches.forEach(function (b) { b.dataClasses.forEach(function (c) { classes[c] = true; }); });
    var tips = [];
    if (classes["Passwords"] || classes["Password hints"]) tips.push("Change the password on any site where you used the same or a similar password, starting with email, banking and work accounts.");
    tips.push("Turn on multi-factor authentication, ideally an authenticator app or passkey, for your important accounts.");
    tips.push("Use a password manager so every site gets a unique password.");
    if (classes["Phone numbers"]) tips.push("Your phone number was exposed. Be wary of texts or calls claiming to be from your bank or delivery services, and ask your carrier to add a PIN to prevent SIM swaps.");
    if (classes["Physical addresses"] || classes["Dates of birth"]) tips.push("Personal details were exposed. Consider a free credit freeze with Equifax, Experian and TransUnion.");
    tips.push("Expect phishing that mentions these services by name. Go to the site directly instead of clicking links.");
    return tips;
  }

  function render(email, breaches) {
    out.textContent = "";
    var real = breaches.filter(function (b) { return !b.spamList; });
    var head = el("div", "ec-summary");
    var mark = el("div", "ec-grade textured", breaches.length ? String(breaches.length) : "✓");
    mark.setAttribute("aria-hidden", "true");
    var text = el("div", "ec-summary-text");
    text.appendChild(el("p", "kicker", "Result for " + email));
    var h = el("h2", "ec-verdict", breaches.length
      ? "Found in " + breaches.length + " breach" + (breaches.length === 1 ? "" : "es") + "."
      : "Good news: no known breaches found.");
    text.appendChild(h);
    text.appendChild(el("p", "form-note", breaches.length
      ? "Your address appears in data that was stolen or leaked from these services. Here's what was exposed and what to do."
      : "Not appearing doesn't guarantee your data has never leaked, but it's a good sign. Keep using unique passwords and multi-factor authentication."));
    head.appendChild(mark);
    head.appendChild(text);
    out.appendChild(head);

    if (!breaches.length) return focus(h);

    var list = el("ul", "ec-checks");
    breaches.forEach(function (b) {
      var serious = b.dataClasses.some(function (c) { return SERIOUS.indexOf(c) !== -1; });
      var li = el("li", "ec-check " + (b.spamList ? "is-info" : serious ? "is-fail" : "is-warn"));
      var top = el("div", "ec-check-top");
      top.appendChild(el("h3", "ec-check-title", b.title || b.name));
      top.appendChild(el("span", "ec-badge", fmtDate(b.date)));
      li.appendChild(top);
      var meta = (b.domain ? b.domain + " · " : "") + (b.count ? b.count.toLocaleString("en-US") + " accounts affected" : "");
      if (b.spamList) meta += (meta ? " · " : "") + "spam list, not a security breach";
      else if (!b.verified) meta += (meta ? " · " : "") + "unverified";
      if (meta) li.appendChild(el("p", "ec-check-summary", meta));
      var tags = el("ul", "tags bc-classes");
      b.dataClasses.forEach(function (c) { tags.appendChild(el("li", SERIOUS.indexOf(c) !== -1 ? "is-serious" : null, c)); });
      li.appendChild(tags);
      list.appendChild(li);
    });
    out.appendChild(list);

    var tipsBox = el("div", "bc-tips");
    tipsBox.appendChild(el("h3", "ec-check-title", "What to do now"));
    var ul = el("ul", "ec-tips");
    advice(real.length ? real : breaches).forEach(function (t) { ul.appendChild(el("li", null, t)); });
    tipsBox.appendChild(ul);
    out.appendChild(tipsBox);
    focus(h);
  }

  function focus(h) {
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = input.value.trim().toLowerCase();
    errorEl.textContent = "";
    input.removeAttribute("aria-invalid");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      out.textContent = "";
      errorEl.textContent = "Please enter a valid email address.";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    if (!own.checked) {
      out.textContent = "";
      errorEl.textContent = "Please confirm this is your own email address.";
      own.focus();
      return;
    }
    button.disabled = true;
    button.textContent = "Checking…";
    out.textContent = "";
    fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: email }) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (body) { return { status: r.status, body: body }; });
      })
      .then(function (res) {
        if (res.status === 200 && res.body.breaches) return render(email, res.body.breaches);
        if (res.status === 429) {
          var wait = res.body.retryAfter || 30;
          errorEl.textContent = "Lots of people are checking right now. Please try again in " + wait + " second" + (wait === 1 ? "" : "s") + ".";
        } else if (res.body.error === "invalid_email") {
          errorEl.textContent = "That email address doesn't look valid.";
        } else {
          errorEl.textContent = "The check isn't available right now. Please try again later.";
        }
      })
      .catch(function () {
        errorEl.textContent = "Couldn't reach the breach check service. Check your connection and try again.";
      })
      .then(function () {
        button.disabled = false;
        button.textContent = "Check";
      });
  });
})();
