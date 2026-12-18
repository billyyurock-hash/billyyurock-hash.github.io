/* Email security check: reads a domain's public DNS records over
   DNS-over-HTTPS and grades its protection against spoofing.
   Everything runs in the visitor's browser. */
(function () {
  "use strict";

  var form = document.getElementById("ec-form");
  if (!form) return;
  var input = document.getElementById("ec-domain");
  var button = document.getElementById("ec-submit");
  var errorEl = document.getElementById("ec-error");
  var out = document.getElementById("ec-results");

  var RESOLVERS = [
    function (name, type) {
      return fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + type + "&do=1",
        { headers: { accept: "application/dns-json" } });
    },
    function (name, type) {
      return fetch("https://dns.google/resolve?name=" + encodeURIComponent(name) + "&type=" + type + "&do=1");
    }
  ];

  var DKIM_SELECTORS = ["google", "selector1", "selector2", "default", "k1", "k2", "s1", "s2",
    "dkim", "mail", "smtp", "sig1", "mandrill", "pm", "zoho", "fm1", "protonmail", "mxvault", "everlytickey1", "cm"];

  var cache = {};

  // ---------- DNS helpers ----------
  function query(name, type) {
    var key = type + " " + name;
    if (cache[key]) return cache[key];
    var attempt = function (i) {
      return RESOLVERS[i](name, type).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).catch(function (e) {
        if (i + 1 < RESOLVERS.length) return attempt(i + 1);
        throw e;
      });
    };
    cache[key] = attempt(0);
    return cache[key];
  }

  // Join the quoted chunks of a TXT answer into one string.
  function txtValue(data) {
    var parts = data.match(/"((?:[^"\\]|\\.)*)"/g);
    if (!parts) return data;
    return parts.map(function (p) { return p.slice(1, -1).replace(/\\(.)/g, "$1"); }).join("");
  }

  function txt(name) {
    return query(name, "TXT").then(function (res) {
      var answers = (res.Answer || []).filter(function (a) { return a.type === 16; });
      return { status: res.Status, ad: !!res.AD, records: answers.map(function (a) { return txtValue(a.data); }) };
    });
  }

  function tags(record) {
    var out = {};
    record.split(";").forEach(function (part) {
      var i = part.indexOf("=");
      if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    });
    return out;
  }

  // ---------- Domain input ----------
  function cleanDomain(value) {
    var d = String(value || "").trim().toLowerCase();
    d = d.replace(/^[a-z]+:\/\//, "");
    if (d.indexOf("@") !== -1) d = d.split("@").pop();
    d = d.split(/[\/?#:\s]/)[0].replace(/\.$/, "");
    if (d.indexOf("www.") === 0) d = d.slice(4);
    return d;
  }

  function validDomain(d) {
    return d.length <= 253 && /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/.test(d);
  }

  // ---------- Individual checks ----------
  // Each returns { id, title, status: pass|warn|fail|info, points, max, summary, record, fix }

  function checkMx(domain) {
    return query(domain, "MX").then(function (res) {
      var mx = (res.Answer || []).filter(function (a) { return a.type === 15; }).map(function (a) { return a.data; });
      var nullMx = mx.length === 1 && /^0\s+\.$/.test(mx[0]);
      return { exists: res.Status !== 3, mx: mx, receivesMail: mx.length > 0 && !nullMx, nullMx: nullMx };
    });
  }

  function countSpfLookups(record, depth, seen) {
    // Counts DNS-querying mechanisms, following include: and redirect=.
    var count = 0;
    var follows = [];
    record.split(/\s+/).slice(1).forEach(function (term) {
      var t = term.replace(/^[+\-~?]/, "").toLowerCase();
      if (/^(a|mx|ptr|exists)([:\/]|$)/.test(t)) count++;
      else if (t.indexOf("include:") === 0) { count++; follows.push(t.slice(8)); }
      else if (t.indexOf("redirect=") === 0) { count++; follows.push(t.slice(9)); }
    });
    if (depth >= 6 || !follows.length) return Promise.resolve(count);
    return Promise.all(follows.map(function (name) {
      if (seen[name] || name.indexOf("%{") !== -1) return 0;
      seen[name] = true;
      return txt(name).then(function (r) {
        var spf = r.records.filter(function (x) { return /^v=spf1(\s|$)/i.test(x); })[0];
        return spf ? countSpfLookups(spf, depth + 1, seen) : 0;
      }).catch(function () { return 0; });
    })).then(function (sub) {
      return sub.reduce(function (a, b) { return a + b; }, count);
    });
  }

  function checkSpf(domain, mail) {
    return txt(domain).then(function (r) {
      var spfs = r.records.filter(function (x) { return /^v=spf1(\s|$)/i.test(x); });
      var base = { id: "spf", title: "SPF", max: 25 };
      if (!spfs.length) {
        return Object.assign(base, { status: "fail", points: 0,
          summary: "No SPF record. Anyone can claim to send mail from this domain.",
          fix: mail.receivesMail
            ? "Publish a TXT record listing your mail senders, ending in -all or ~all, for example: v=spf1 include:_spf.google.com -all"
            : "This domain doesn't seem to send mail. Publish v=spf1 -all to say so." });
      }
      if (spfs.length > 1) {
        return Object.assign(base, { status: "fail", points: 0, record: spfs.join("\n"),
          summary: "There are " + spfs.length + " SPF records. Receivers treat this as an error, so SPF fails for every message.",
          fix: "Merge them into a single v=spf1 record." });
      }
      var rec = spfs[0];
      var all = (rec.match(/\s([+\-~?]?)all(\s|$)/i) || [])[1];
      var hasRedirect = /\sredirect=/i.test(rec);
      return countSpfLookups(rec, 0, {}).then(function (lookups) {
        var points = 25, status = "pass", notes = [], fix = "";
        if (all === "-") notes.push("Ends in -all: mail from unlisted servers should be rejected.");
        else if (all === "~") { points = 24; notes.push("Ends in ~all (soft fail): unlisted servers are flagged, not rejected. With DMARC at quarantine or reject, this is fine."); }
        else if (all === "?") { points = 8; status = "warn"; notes.push("Ends in ?all (neutral), which gives no protection."); fix = "Change ?all to ~all or -all."; }
        else if (all === "" || all === "+") { points = 0; status = "fail"; notes.push("Ends in +all, which allows every server on the internet to send as this domain."); fix = "Change +all to -all right away."; }
        else if (!hasRedirect) { points = 10; status = "warn"; notes.push("Has no all mechanism, so unlisted servers aren't flagged."); fix = "End the record with ~all or -all."; }
        if (lookups > 10) {
          points = Math.max(0, points - 15); status = "fail";
          notes.push("Needs " + lookups + " DNS lookups. The limit is 10, so many receivers will treat SPF as broken.");
          fix = (fix ? fix + " " : "") + "Remove unused includes or flatten the record to get under 10 lookups.";
        } else {
          notes.push("Uses " + lookups + " of 10 allowed DNS lookups.");
        }
        return Object.assign(base, { status: status, points: points, record: rec, summary: notes.join(" "), fix: fix });
      });
    });
  }

  function checkDmarc(domain) {
    var lookup = function (name) {
      return txt("_dmarc." + name).then(function (r) {
        return r.records.filter(function (x) { return /^v=DMARC1\s*(;|$)/i.test(x); });
      });
    };
    var labels = domain.split(".");
    var parent = labels.length > 2 ? labels.slice(-2).join(".") : null;
    return lookup(domain).then(function (recs) {
      if (recs.length || !parent) return { recs: recs, inherited: false };
      return lookup(parent).then(function (p) { return { recs: p, inherited: p.length > 0 }; });
    }).then(function (found) {
      var base = { id: "dmarc", title: "DMARC", max: 40 };
      var recs = found.recs;
      if (!recs.length) {
        return Object.assign(base, { status: "fail", points: 0,
          summary: "No DMARC record. Receivers have no instructions for mail that fakes this domain, so spoofed mail usually gets delivered.",
          fix: "Start with v=DMARC1; p=none; rua=mailto:you@yourdomain to collect reports, then move to quarantine and reject." });
      }
      if (recs.length > 1) {
        return Object.assign(base, { status: "fail", points: 0, record: recs.join("\n"),
          summary: "There are " + recs.length + " DMARC records, so receivers ignore all of them.",
          fix: "Keep exactly one DMARC record." });
      }
      var rec = recs[0];
      var t = tags(rec);
      var policy = (found.inherited ? (t.sp || t.p) : t.p || "").toLowerCase();
      var pct = t.pct ? parseInt(t.pct, 10) : 100;
      var points, status, summary, fix = "";
      if (policy === "reject") { points = 40; status = "pass"; summary = "Policy is reject: mail that fails authentication is refused. This is the strongest setting."; }
      else if (policy === "quarantine") { points = 32; status = "pass"; summary = "Policy is quarantine: mail that fails authentication goes to spam."; fix = "When reports show all legitimate mail passing, move to p=reject."; }
      else if (policy === "none") { points = 12; status = "warn"; summary = "Policy is none: monitoring only. Spoofed mail is still delivered."; fix = "Review the reports, fix any legitimate senders, then move to p=quarantine and p=reject."; }
      else { points = 0; status = "fail"; summary = "The record has no valid policy (p=), so receivers ignore it."; fix = "Add p=none, p=quarantine or p=reject."; }
      if (pct < 100 && policy !== "none") {
        points -= 6; status = "warn";
        summary += " It only applies to " + pct + "% of failing mail.";
        fix = (fix ? fix + " " : "") + "Raise pct to 100 (or remove it).";
      }
      if (found.inherited) summary += " (Inherited from " + parent + ".)";
      if (!t.rua) {
        summary += " No reporting address (rua), so the owner can't see who is sending as this domain.";
        if (status === "pass") status = "warn";
        fix = (fix ? fix + " " : "") + "Add rua=mailto:… to receive daily reports.";
      }
      return Object.assign(base, { status: status, points: points, record: rec, summary: summary, fix: fix, policy: policy });
    });
  }

  function checkDkim(domain) {
    return Promise.all(DKIM_SELECTORS.map(function (sel) {
      return txt(sel + "._domainkey." + domain).then(function (r) {
        var key = r.records.filter(function (x) { return /(^|;)\s*(v=DKIM1|p=)/i.test(x); })[0];
        return key ? { sel: sel, rec: key } : null;
      }).catch(function () { return null; });
    })).then(function (hits) {
      var found = hits.filter(Boolean);
      var base = { id: "dkim", title: "DKIM", max: 15 };
      if (found.length) {
        var revoked = found.filter(function (f) { return /(^|;)\s*p=\s*(;|$)/.test(f.rec); });
        return Object.assign(base, { status: "pass", points: 15,
          record: found.map(function (f) { return f.sel + "._domainkey: " + (f.rec.length > 90 ? f.rec.slice(0, 90) + "…" : f.rec); }).join("\n"),
          summary: "Found signing keys for selector" + (found.length > 1 ? "s " : " ") + found.map(function (f) { return f.sel; }).join(", ") + "." +
            (revoked.length ? " Some keys are empty (revoked), which is normal after a key rotation." : "") });
      }
      return Object.assign(base, { status: "info", points: 0, max: 0,
        summary: "No keys found under the " + DKIM_SELECTORS.length + " most common selectors. The domain may still use DKIM with a custom selector, so this doesn't count toward the grade.",
        fix: "If you send mail from this domain, check that every sending service signs with DKIM." });
    });
  }

  function checkMtaSts(domain) {
    return Promise.all([txt("_mta-sts." + domain), txt("_smtp._tls." + domain)]).then(function (r) {
      var sts = r[0].records.filter(function (x) { return /^v=STSv1/i.test(x); })[0];
      var rpt = r[1].records.filter(function (x) { return /^v=TLSRPTv1/i.test(x); })[0];
      var points = (sts ? 5 : 0) + (rpt ? 3 : 0);
      var status = sts && rpt ? "pass" : (sts || rpt ? "warn" : "fail");
      var summary = sts
        ? "MTA-STS is published, so senders are told to deliver mail to this domain only over verified encryption."
        : "No MTA-STS policy, so mail to this domain can be downgraded to unencrypted delivery by an attacker in the middle.";
      summary += rpt ? " TLS reporting is on." : " TLS reporting (TLS-RPT) is off.";
      return { id: "mtasts", title: "MTA-STS & TLS reporting", max: 8, points: points, status: status,
        record: [sts && "_mta-sts: " + sts, rpt && "_smtp._tls: " + rpt].filter(Boolean).join("\n"),
        summary: summary,
        fix: status === "pass" ? "" : "Publish an MTA-STS policy (start in testing mode) and a TLS-RPT record to get reports on failed encrypted deliveries." };
    });
  }

  function checkDnssec(domain) {
    return query(domain, "SOA").then(function (res) {
      var ok = !!res.AD;
      return { id: "dnssec", title: "DNSSEC", max: 7, points: ok ? 7 : 0, status: ok ? "pass" : "warn",
        summary: ok ? "DNS answers for this domain are signed and validated." : "DNS answers aren't signed, so they could in principle be forged in transit.",
        fix: ok ? "" : "Turn on DNSSEC at your DNS host and registrar (often one switch)." };
    });
  }

  function checkBimi(domain, dmarc) {
    return txt("default._bimi." + domain).then(function (r) {
      var rec = r.records.filter(function (x) { return /^v=BIMI1/i.test(x); })[0];
      var strong = dmarc.policy === "reject" || dmarc.policy === "quarantine";
      if (rec) return { id: "bimi", title: "BIMI", max: 5, points: 5, status: "pass", record: rec,
        summary: "A brand logo is published for supporting inboxes such as Gmail and Apple Mail." };
      return { id: "bimi", title: "BIMI", max: 5, points: 0, status: "info",
        summary: "No brand logo (BIMI) published. It's optional, but a visible sign of a well-protected domain.",
        fix: strong ? "Your DMARC policy already qualifies, so BIMI is within reach." : "BIMI needs DMARC at quarantine or reject first." };
    });
  }

  // ---------- Grading & rendering ----------
  function grade(score) {
    if (score >= 85) return "A";
    if (score >= 70) return "B";
    if (score >= 55) return "C";
    if (score >= 35) return "D";
    return "F";
  }

  var VERDICT = {
    A: "Well protected. This domain is hard to spoof.",
    B: "Good protection, with a few gaps worth closing.",
    C: "Partly protected. Spoofed mail may still get through.",
    D: "Weak protection. This domain is easy to impersonate.",
    F: "Unprotected. Anyone can send convincing mail as this domain."
  };
  var LABEL = { pass: "Pass", warn: "Improve", fail: "Fail", info: "Info" };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function render(domain, mail, checks) {
    var scored = checks.filter(function (c) { return c.max > 0; });
    var max = scored.reduce(function (a, c) { return a + c.max; }, 0);
    var got = scored.reduce(function (a, c) { return a + Math.max(0, c.points); }, 0);
    var score = Math.round((got / max) * 100);
    var g = grade(score);

    out.textContent = "";
    var head = el("div", "ec-summary");
    var letter = el("div", "ec-grade textured grade-" + g.toLowerCase(), g);
    letter.setAttribute("aria-hidden", "true");
    var text = el("div", "ec-summary-text");
    text.appendChild(el("p", "kicker", "Result for " + domain));
    var h = el("h2", "ec-verdict", VERDICT[g]);
    text.appendChild(h);
    text.appendChild(el("p", "ec-score", "Grade " + g + " · " + score + " / 100"));
    if (!mail.receivesMail) {
      text.appendChild(el("p", "form-note", mail.nullMx
        ? "This domain declares that it doesn't receive email (null MX). Parked domains still need SPF -all and DMARC reject, because attackers love to spoof them."
        : "No mail servers (MX) found. If this domain doesn't send or receive email, lock it down with SPF -all and DMARC reject."));
    }
    head.appendChild(letter);
    head.appendChild(text);
    out.appendChild(head);

    var list = el("ul", "ec-checks");
    checks.forEach(function (c) {
      var li = el("li", "ec-check is-" + c.status);
      var top = el("div", "ec-check-top");
      top.appendChild(el("h3", "ec-check-title", c.title));
      top.appendChild(el("span", "ec-badge", LABEL[c.status]));
      li.appendChild(top);
      li.appendChild(el("p", "ec-check-summary", c.summary));
      if (c.record) li.appendChild(el("pre", "ec-record", c.record));
      if (c.fix) {
        var fix = el("p", "ec-fix");
        fix.appendChild(el("span", null, "Fix"));
        fix.appendChild(document.createTextNode(c.fix));
        li.appendChild(fix);
      }
      list.appendChild(li);
    });
    out.appendChild(list);

    var share = el("p", "ec-share");
    var link = el("a", "more", "Link to this result");
    link.href = location.pathname + "?domain=" + encodeURIComponent(domain);
    share.appendChild(link);
    out.appendChild(share);

    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
    head.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  function setBusy(busy) {
    button.disabled = busy;
    button.textContent = busy ? "Checking…" : "Check";
  }

  function run(raw) {
    var domain = cleanDomain(raw);
    errorEl.textContent = "";
    input.removeAttribute("aria-invalid");
    if (!validDomain(domain)) {
      errorEl.textContent = "Please enter a domain name, like example.com.";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    input.value = domain;
    history.replaceState(null, "", location.pathname + "?domain=" + encodeURIComponent(domain));
    setBusy(true);
    out.textContent = "";
    out.appendChild(el("p", "form-note", "Checking " + domain + "…"));

    checkMx(domain).then(function (mail) {
      if (!mail.exists) {
        var nx = new Error("nx");
        nx.nx = true;
        throw nx;
      }
      return Promise.all([checkDmarc(domain), checkSpf(domain, mail), checkDkim(domain), checkMtaSts(domain), checkDnssec(domain)])
        .then(function (r) {
          return checkBimi(domain, r[0]).then(function (bimi) { render(domain, mail, r.concat([bimi])); });
        });
    }).catch(function (e) {
      out.textContent = "";
      errorEl.textContent = e && e.nx
        ? domain + " doesn't exist in DNS. Check the spelling."
        : "Couldn't reach the DNS service just now. Check your connection, or try again in a moment.";
    }).then(function () { setBusy(false); });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    run(input.value);
  });

  Array.prototype.forEach.call(document.querySelectorAll(".ec-example"), function (b) {
    b.addEventListener("click", function () {
      input.value = b.getAttribute("data-domain");
      run(input.value);
    });
  });

  var start = new URLSearchParams(location.search).get("domain");
  if (start) {
    input.value = start;
    run(start);
  }
})();
