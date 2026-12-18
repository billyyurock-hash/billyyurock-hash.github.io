// Contact form.
//  - data-mode="web3forms": sends the message straight to my inbox through Web3Forms.
//  - data-mode="mailto":    opens the visitor's own email app with the message written.
// If sending fails, the visitor gets my address and a "copy message" button instead.
(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var mode = form.getAttribute("data-mode") || "mailto";
  var to = form.getAttribute("data-to");
  var errorBox = document.getElementById("cf-error");
  var submitBtn = document.getElementById("cf-submit");
  var fallback = document.getElementById("cf-fallback");
  var fallbackText = document.getElementById("cf-fallback-text");
  var copyBtn = document.getElementById("cf-copy");
  var copyStatus = document.getElementById("cf-copy-status");
  var success = document.getElementById("cf-success");
  var againBtn = document.getElementById("cf-again");
  var fields = {
    name: document.getElementById("cf-name"),
    email: document.getElementById("cf-email"),
    subject: document.getElementById("cf-subject"),
    message: document.getElementById("cf-message")
  };
  var lastBody = "";
  var DEFAULT_SUBJECT = "Hello from your website";

  function value(el) { return el.value.trim(); }

  function showSuccess() {
    form.hidden = true;
    success.hidden = false;
    success.focus();
  }

  // Arriving back here after a no-JavaScript submit (Web3Forms redirects with ?sent=1).
  if (/[?&]sent=1/.test(window.location.search) && success) {
    showSuccess();
  }

  if (againBtn) {
    againBtn.addEventListener("click", function () {
      form.reset();
      fallback.hidden = true;
      success.hidden = true;
      form.hidden = false;
      fields.name.focus();
    });
  }

  function validate() {
    var problems = [];
    [fields.name, fields.email, fields.message].forEach(function (el) {
      el.removeAttribute("aria-invalid");
    });
    if (!value(fields.name)) { problems.push("your name"); fields.name.setAttribute("aria-invalid", "true"); }
    if (!value(fields.email) || !fields.email.checkValidity()) {
      problems.push("a valid email address"); fields.email.setAttribute("aria-invalid", "true");
    }
    if (!value(fields.message)) { problems.push("a message"); fields.message.setAttribute("aria-invalid", "true"); }
    return problems;
  }

  function buildBody() {
    return value(fields.message) + "\n\n" + "— " + value(fields.name) + "\n" + value(fields.email);
  }

  function showFallback(html) {
    if (html) fallbackText.innerHTML = html;
    fallback.hidden = false;
  }

  function sendWithWeb3Forms() {
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = v; });
    if (data.botcheck) return; // a bot filled the hidden trap field; silently drop it
    delete data.redirect;      // only used when JavaScript is off
    data.subject = value(fields.subject) || DEFAULT_SUBJECT;
    data.replyto = value(fields.email);

    submitBtn.disabled = true;
    var label = submitBtn.textContent;
    submitBtn.textContent = "Sending…";

    fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(data)
    })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, json: j }; }); })
      .then(function (r) {
        if (r.ok && r.json && r.json.success) {
          showSuccess();
        } else {
          throw new Error((r.json && r.json.message) || "Send failed");
        }
      })
      .catch(function () {
        errorBox.textContent = "Sorry, your message couldn't be sent just now.";
        errorBox.hidden = false;
        showFallback('<strong>You can still reach me:</strong> copy your message and email it to <a href="mailto:' + to + '">' + to + '</a>.');
      })
      .then(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = label;
      });
  }

  function openEmailApp() {
    var href = "mailto:" + to +
      "?subject=" + encodeURIComponent(value(fields.subject) || DEFAULT_SUBJECT) +
      "&body=" + encodeURIComponent(lastBody);
    window.location.href = href;
    // Show a fallback in case no email app is set up on this device.
    window.setTimeout(function () { showFallback(); }, 1200);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var problems = validate();
    if (problems.length) {
      errorBox.textContent = "Please add " + problems.join(", ").replace(/, ([^,]*)$/, " and $1") + ".";
      errorBox.hidden = false;
      form.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    errorBox.hidden = true;
    lastBody = buildBody();

    if (mode === "web3forms") sendWithWeb3Forms();
    else openEmailApp();
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var text = lastBody || value(fields.message);
      var done = function () { copyStatus.textContent = "Copied."; };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, function () {
          copyStatus.textContent = "Couldn't copy. Select the message above and copy it.";
        });
      } else {
        fields.message.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { copyStatus.textContent = "Select the message above and copy it."; }
      }
    });
  }
})();
