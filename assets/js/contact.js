// Contact form: builds a pre-written email and opens it in the visitor's own
// email app (a mailto: link). Nothing is sent to or stored by any server.
(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var to = form.getAttribute("data-to");
  var errorBox = document.getElementById("cf-error");
  var fallback = document.getElementById("cf-fallback");
  var copyBtn = document.getElementById("cf-copy");
  var copyStatus = document.getElementById("cf-copy-status");
  var fields = {
    name: document.getElementById("cf-name"),
    email: document.getElementById("cf-email"),
    subject: document.getElementById("cf-subject"),
    message: document.getElementById("cf-message")
  };
  var lastBody = "";

  function value(el) { return el.value.trim(); }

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

    var name = value(fields.name);
    var subject = value(fields.subject) || "Hello from your website";
    lastBody =
      value(fields.message) + "\n\n" +
      "— " + name + "\n" +
      value(fields.email);

    var href = "mailto:" + to +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(lastBody);

    window.location.href = href;
    // Show a fallback in case no email app is set up on this device.
    window.setTimeout(function () { fallback.hidden = false; }, 1200);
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
