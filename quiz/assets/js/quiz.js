/* quiz.js: Revenue Leak Quiz logic + results-page wiring.
 *
 * Two roles:
 *   1. Quiz page (/quiz/start): step-by-step flow, scoring, qualification,
 *      dollar estimate, CRM payload, redirect to /quiz/results.
 *   2. Results page (/quiz/results): read URL params and fill in the score,
 *      tier, biggest leak, estimate, category variants and the right CTA.
 *
 * Copy source of truth: Ads Agency project doc claude/bschool/08-quiz-lead-magnet-copy-general.md
 * (2026-11-20: generalized to the funnel: Traffic (was Ads) > Landing Page > Speed to Lead > Follow-Up > Numbers.
 *  Internal keys kept: quality = Landing Page, booking = Speed to Lead, visibility = Numbers.)
 * Rebuilt 2026-11-19 for Booked Solid (any service business that books first),
 * from the med spa version in MG Digital Studio/FINAL/site.
 * Loaded after config.js and init.js. No external deps.
 *
 * Privacy: no name/email/phone ever goes in the URL. First name and email are
 * kept in sessionStorage only, to personalize results and prefill /apply.
 */

(function () {
  "use strict";

  // ============================================================
  // Shared constants
  // ============================================================
  // Each category maps 1:1 to a part of Booked Solid.
  var CATEGORIES = [
    { key: "ads",        qs: [1, 2, 3],    name: "Your Traffic",      param: "ca",
      fix: "Ads made from your real work, run in your own ad account and kept updated from the data" },
    { key: "quality",    qs: [4, 5, 6],    name: "Your Landing Page", param: "cq",
      fix: "A page built for your top offer that asks budget, timeline and fit before anyone books" },
    { key: "booking",    qs: [7, 8, 9],    name: "Your Speed to Lead", param: "cb",
      fix: "Instant replies to forms and DMs with a link to book, 24/7" },
    { key: "followup",   qs: [10, 11, 12], name: "Your Follow-Up",    param: "cf",
      fix: "Automatic confirmations, reminders, no-show rebooking and email follow-up for people who didn't book yet" },
    { key: "visibility", qs: [13, 14, 15], name: "Your Numbers",      param: "cv",
      fix: "A weekly call to go over every lead by name, plus Slack access" }
  ];

  // What a new customer books first (opener "books"). Swapped into the copy.
  var NOUNS = {
    estimate:    ["estimate", "estimates"],
    consult:     ["consult", "consults"],
    appointment: ["appointment", "appointments"],
    intro:       ["intro session", "intro sessions"],
    call:        ["call", "calls"],
    meeting:     ["meeting", "meetings"],
    conversation:["first call", "first calls"],
    none:        ["appointment", "appointments"]
  };
  function applyNoun(key) {
    var n = NOUNS[key] || NOUNS.appointment;
    $$("[data-noun]").forEach(function (el) { el.textContent = n[0]; });
    $$("[data-nouns]").forEach(function (el) { el.textContent = n[1]; });
    var art = /^[aeiou]/i.test(n[0]) ? "an" : "a";
    $$("[data-article]").forEach(function (el) { el.textContent = art; });
  }

  var SCORED_COUNT = 15;

  // Tie-break: fastest money first. Earlier entry wins as the higher priority.
  var TIE_BREAK_ORDER = ["booking", "followup", "quality", "ads", "visibility"];

  // Dollar estimate: share of inquiries assumed to slip through, per category state.
  // Conservative assumptions (not benchmarks). Applied to Booking Path + Follow-Up.
  var LEAK_SHARE = { "needs-work": 0.10, "developing": 0.05, "solid": 0.015 };
  var ESTIMATE_CATEGORIES = ["booking", "followup"];
  var NOT_SURE_INQUIRIES = 30;
  var NOT_SURE_CLOSE = 30;   // percent
  var DEFAULT_VALUE = 1200;

  // Lead grading. Gates: any one fails = not a fit.
  var HOT_TIMELINES = ["now", "soon"];
  var HOT_AD_STATUS = ["own-ads", "lead-service", "ready"];
  function gradeLead(a) {
    var reasons = [];
    if (a.books === "none") reasons.push("books-none");
    if (a.role !== "owner" && a.role !== "owner-multi") reasons.push("role-" + (a.role || "unknown"));
    if (a.budget === "under-2k") reasons.push("budget");
    if (a.capacity === "full") reasons.push("capacity");
    if (reasons.length) return { grade: "notfit", reasons: reasons };
    var hot = HOT_TIMELINES.indexOf(a.timeline) !== -1 && HOT_AD_STATUS.indexOf(a.adsStatus) !== -1;
    return { grade: hot ? "hot" : "warm", reasons: [] };
  }

  var STORE_KEY = "mg_quiz_contact";

  // ============================================================
  // Helpers
  // ============================================================
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function param(key) { return new URLSearchParams(window.location.search).get(key); }

  function categoryState(score) {        // 3 questions, 3 to 12 points
    if (score <= 6) return "needs-work";
    if (score <= 9) return "developing";
    return "solid";
  }

  function tierFromScore(score) {
    if (score <= 40) return "critical";
    if (score <= 60) return "heavy";
    if (score <= 80) return "moderate";
    return "sealed";
  }

  function money(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }

  function storeSet(obj) {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(obj)); } catch (e) { /* private mode */ }
  }

  function storeGet() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || "null"); } catch (e) { return null; }
  }

  function track(event, data) {
    if (typeof window.fbq === "function") {
      try { window.fbq("track", event, data || {}); } catch (e) { /* ignore */ }
    }
  }

  // Exposed so /apply can read quiz context.
  window.MG_QUIZ = { storeGet: storeGet, CATEGORIES: CATEGORIES, gradeLead: gradeLead };

  // ============================================================
  // Quiz page
  // ============================================================
  function initQuiz() {
    var form = $("[data-form='quiz-submit']");
    if (!form) return;

    var steps = $$(".quiz-step", form);
    if (!steps.length) return;

    var total = steps.length;
    var current = 0;
    var started = false;
    var advancing = false;

    var banner    = $("[data-quiz-banner]");
    var stage     = $("[data-quiz-stage]");
    var meterFill = $("[data-quiz-meter-fill]");
    var backBtn   = $("[data-quiz-back]");
    var chips     = banner ? $$(".quiz-chip", banner) : [];

    function updateHeader(step) {
      var kind = step.getAttribute("data-step-kind");
      var category = step.getAttribute("data-category");

      if (meterFill) meterFill.style.width = (((current + 1) / total) * 100) + "%";

      if (kind === "scored" && category) {
        if (banner) banner.hidden = false;
        if (stage) stage.hidden = true;

        var catIndex = CATEGORIES.findIndex(function (c) { return c.key === category; });
        var qInCategory = ((parseInt(step.getAttribute("data-q"), 10) - 1) % 3) + 1;

        chips.forEach(function (chip) {
          var chipIndex = CATEGORIES.findIndex(function (c) { return c.key === chip.getAttribute("data-chip"); });
          var countEl = $("[data-chip-count]", chip);
          chip.classList.toggle("is-active",   chipIndex === catIndex);
          chip.classList.toggle("is-complete", chipIndex <  catIndex);
          if (countEl) countEl.textContent = chipIndex === catIndex ? (qInCategory + " of 3") : "";
        });
      } else {
        if (banner) banner.hidden = true;
        if (stage) {
          var label = step.getAttribute("data-stage-label");
          stage.textContent = label || "";
          stage.hidden = !label;
        }
      }

      if (backBtn) backBtn.hidden = (current === 0);
    }

    function show(index) {
      steps.forEach(function (step, i) { step.classList.toggle("is-active", i === index); });
      current = index;
      updateHeader(steps[index]);
      window.scrollTo({ top: 0, behavior: "smooth" });
      var firstInput = $("input", steps[index]);
      if (firstInput) firstInput.focus({ preventScroll: true });
    }

    function advance() { if (current < total - 1) show(current + 1); }

    if (backBtn) {
      backBtn.addEventListener("click", function (e) {
        e.preventDefault();
        if (current > 0) show(current - 1);
      });
    }

    // Auto-advance on any radio choice
    $$("input[type='radio']", form).forEach(function (input) {
      input.addEventListener("change", function () {
        if (input.name === "books") applyNoun(input.value);
        if (!started) { started = true; track("QuizStart"); }
      });
      // Click, not change: after going Back, tapping the answer already picked
      // fires no change event, and the quiz would sit there.
      input.addEventListener("click", function () {
        if (advancing) return;
        advancing = true;
        setTimeout(function () { advancing = false; advance(); }, 180);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(form);

      // -------- Validate every radio step --------
      for (var i = 0; i < steps.length; i++) {
        var radio = $("input[type='radio']", steps[i]);
        if (radio && !fd.get(radio.name)) { show(i); return; }
      }

      var firstName = (fd.get("firstName") || "").trim();
      var email = (fd.get("email") || "").trim();
      if (!firstName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        var field = !firstName ? $("#firstName") : $("#email");
        ["#firstName", "#email"].forEach(function (id) {
          var f = $(id);
          var bad = f === field;
          f.setAttribute("aria-invalid", bad ? "true" : "false");
          $(id + "-error").hidden = !bad;
        });
        if (field) field.focus();
        return;
      }

      // -------- Scores --------
      var catScores = {};
      var catStates = {};
      var raw = 0;
      CATEGORIES.forEach(function (cat) {
        var sum = 0;
        cat.qs.forEach(function (q) {
          var v = parseInt(fd.get("q" + q), 10);
          if (!isNaN(v)) sum += v;
        });
        catScores[cat.key] = sum;
        catStates[cat.key] = categoryState(sum);
        raw += sum;
      });

      var score = Math.round(((raw - SCORED_COUNT) / (SCORED_COUNT * 3)) * 100);
      score = Math.max(0, Math.min(100, score));
      var tier = tierFromScore(score);

      var ranked = CATEGORIES.slice().sort(function (a, b) {
        var d = catScores[a.key] - catScores[b.key];
        return d !== 0 ? d : TIE_BREAK_ORDER.indexOf(a.key) - TIE_BREAK_ORDER.indexOf(b.key);
      });
      var primary = ranked[0];
      var secondary = ranked[1];

      // -------- Qualification + grade --------
      var answers = {
        books: fd.get("books") || "",
        role: fd.get("role") || "",
        adsStatus: fd.get("ads_status") || "",
        budget: fd.get("budget") || "",
        capacity: fd.get("capacity") || "",
        timeline: fd.get("timeline") || ""
      };
      var graded = gradeLead(answers);
      var grade = graded.grade;
      var qualified = grade !== "notfit";

      // -------- Dollar estimate --------
      // inquiries x leak share x close rate x first-job value
      var inquiriesRaw = fd.get("inquiries") || "";
      var notSure = inquiriesRaw === "not-sure" || !inquiriesRaw;
      var inquiries = notSure ? NOT_SURE_INQUIRIES : parseInt(inquiriesRaw, 10) || NOT_SURE_INQUIRIES;
      var closeRaw = fd.get("close") || "";
      var closeNotSure = closeRaw === "not-sure" || !closeRaw;
      var closePct = closeNotSure ? NOT_SURE_CLOSE : parseInt(closeRaw, 10) || NOT_SURE_CLOSE;
      var visitValue = parseInt(fd.get("value"), 10) || DEFAULT_VALUE;
      var share = 0;
      ESTIMATE_CATEGORIES.forEach(function (k) { share += LEAK_SHARE[catStates[k]]; });
      var monthly = Math.round((inquiries * share * (closePct / 100) * visitValue) / 100) * 100;

      // -------- Results URL (no personal data) --------
      var p = new URLSearchParams();
      p.set("score", String(score));
      p.set("tier", tier);
      p.set("p", primary.key);
      p.set("s", secondary.key);
      CATEGORIES.forEach(function (cat) { p.set(cat.param, catStates[cat.key]); });
      p.set("g", grade);
      if (graded.reasons.length) p.set("why", graded.reasons.join(","));
      p.set("b", answers.books || "appointment");
      p.set("n", String(inquiries));
      if (notSure) p.set("ns", "1");
      p.set("c", String(closePct));
      if (closeNotSure) p.set("cns", "1");
      p.set("v", String(visitValue));
      p.set("pct", String(Math.round(share * 1000) / 10));
      p.set("est", String(monthly));

      // -------- CRM payload --------
      var payload = {
        "quiz-source": "revenue-leak-quiz-booked-solid",
        "quiz-tier": tier,
        "quiz-score": String(score),
        "quiz-bucket": fd.get("q0") || "",
        "quiz-books-first": answers.books,
        "quiz-leak-primary": primary.key,
        "quiz-leak-secondary": secondary.key,
        "quiz-role": answers.role,
        "quiz-ads-status": answers.adsStatus,
        "quiz-inquiries": notSure ? "not-sure" : String(inquiries),
        "quiz-first-job-value": String(visitValue),
        "quiz-close-rate": closeNotSure ? "not-sure" : String(closePct),
        "quiz-budget": answers.budget,
        "quiz-capacity": answers.capacity,
        "quiz-timeline": answers.timeline,
        "quiz-lead-grade": grade,
        "quiz-notfit-reasons": graded.reasons.join(","),
        "quiz-qualified": qualified ? "yes" : "no",
        "quiz-est-monthly-leak": String(monthly),
        firstName: firstName,
        email: email,
        phone: (fd.get("phone") || "").trim(),
        businessName: (fd.get("businessName") || "").trim(),
        smsConsent: fd.get("smsConsent") === "yes" ? "yes" : "no",
        "quiz-leak-primary-name": primary.name.replace(/^Your /, ""),
        "quiz-leak-secondary-name": secondary.name.replace(/^Your /, ""),
        "quiz-est-monthly-leak-display": money(monthly),
        "quiz-est-yearly-leak-display": money(monthly * 12),
        "quiz-results-url": window.location.origin + "/quiz/results?" + p.toString()
      };
      CATEGORIES.forEach(function (cat) { payload["quiz-leak-" + cat.key] = catStates[cat.key]; });
      try {
        var utm = JSON.parse(sessionStorage.getItem("mg_utm") || "{}");
        Object.keys(utm).forEach(function (k) { payload[k] = utm[k]; });
      } catch (e) {}
      if (!payload.utm_source) payload.utm_source = document.referrer ? "referral" : "direct";

      storeSet({
        firstName: firstName,
        email: email,
        phone: payload.phone,
        businessName: payload.businessName,
        grade: grade,
        books: answers.books,
        tier: tier,
        score: score,
        primary: primary.key,
        secondary: secondary.key,
        est: monthly
      });

      var endpoint = window.MG_CONFIG && window.MG_CONFIG.forms && window.MG_CONFIG.forms.quizSubmit;
      if (endpoint) {
        try {
          fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            keepalive: true
          }).catch(function () {});
        } catch (err) {}
      } else if (window.console) {
        console.info("[quiz.js] No forms.quizSubmit in config.js. Would POST:", payload);
      }

      track("Lead", { content_name: "revenue-leak-quiz", status: grade });

      window.location.assign("/quiz/results?" + p.toString());
    });

    show(0);
  }

  // ============================================================
  // Results page
  // ============================================================
  function initResults() {
    if (!document.body.classList.contains("page-result")) return;

    var tier = param("tier");
    var score = parseInt(param("score"), 10);
    // No answers in the link: send them to the quiz instead of made-up results.
    if (!tier && isNaN(score)) { window.location.replace("/quiz"); return; }
    if (!tier && !isNaN(score)) tier = tierFromScore(score);
    if (["critical", "heavy", "moderate", "sealed"].indexOf(tier) === -1) tier = "heavy";

    // Score
    $$("[data-score]").forEach(function (el) { if (!isNaN(score)) el.textContent = score; });

    // Tier-specific blocks
    $$("[data-tier]").forEach(function (el) {
      var tiers = el.getAttribute("data-tier").split(" ");
      el.hidden = tiers.indexOf(tier) === -1;
    });

    // Word swap (estimate / consult / appointment / intro session / call)
    applyNoun(param("b"));

    // Lead grade: hot | warm | notfit  (data-grade="hot warm")
    var grade = param("g");
    if (["hot", "warm", "notfit"].indexOf(grade) === -1) grade = "warm";
    $$("[data-grade]").forEach(function (el) {
      el.hidden = el.getAttribute("data-grade").split(" ").indexOf(grade) === -1;
    });

    // Not-a-fit reasons (data-why="role-manager" etc.)
    var why = (param("why") || "").split(",");
    $$("[data-why]").forEach(function (el) {
      el.hidden = why.indexOf(el.getAttribute("data-why")) === -1;
    });

    // Biggest leak + what fixes it. The page gives one recommendation, so the
    // runner-up (URL param "s") only goes to the CRM and isn't shown here.
    var byKey = {};
    CATEGORIES.forEach(function (c) { byKey[c.key] = c; });
    var primary = byKey[param("p")] || byKey.booking;
    $$("[data-priority-leak='primary']").forEach(function (el) { el.textContent = primary.name; });
    $$("[data-priority-fix='primary']").forEach(function (el) { el.textContent = primary.fix; });
    // Copy its "Fix this week" step into the card (already word-swapped above).
    var weekSrc = $(".category-breakdown__item[data-category='" + primary.key + "'] .fix-week");
    if (weekSrc) {
      var week = weekSrc.cloneNode(true);
      var weekLabel = week.querySelector("strong");
      if (weekLabel) weekLabel.remove();
      $$("[data-priority-week='primary']").forEach(function (el) { el.innerHTML = week.innerHTML; });
    }

    // First name (sessionStorage only)
    var stored = storeGet();
    $$("[data-first-name]").forEach(function (el) {
      if (stored && stored.firstName) el.textContent = stored.firstName;
      else if (el.hasAttribute("data-first-name-fallback")) el.textContent = el.getAttribute("data-first-name-fallback");
    });

    // Dollar estimate
    var est = parseInt(param("est"), 10);
    var hasEst = !isNaN(est);
    $$("[data-est-section]").forEach(function (el) { el.hidden = !hasEst; });
    if (hasEst) {
      var fill = {
        monthly: money(est),
        annual: money(est * 12),
        inquiries: param("n") || "",
        value: money(parseInt(param("v"), 10) || 0),
        pct: (param("pct") || "") + "%",
        close: (param("c") || "") + "%"
      };
      $$("[data-est]").forEach(function (el) {
        var k = el.getAttribute("data-est");
        if (fill[k] !== undefined) el.textContent = fill[k];
      });
      $$("[data-est-notsure]").forEach(function (el) { el.hidden = param("ns") !== "1"; });
      $$("[data-est-closenotsure]").forEach(function (el) { el.hidden = param("cns") !== "1"; });
    }

    // Category breakdown: toggle the right variant + state label
    var stateLabels = { "needs-work": "Needs Work", "developing": "Developing", "solid": "Solid" };
    CATEGORIES.forEach(function (cat) {
      var state = param(cat.param);
      if (!stateLabels[state]) state = "developing";

      var item = $("[data-category='" + cat.key + "']");
      if (!item) return;

      $$(".cat-variant", item).forEach(function (v) {
        v.classList.toggle("is-active", v.getAttribute("data-variant") === state);
      });

      var stateEl = $("[data-category-state]", item);
      if (stateEl) {
        stateEl.textContent = stateLabels[state];
        stateEl.className = "category-breakdown__state category-breakdown__state--" + state;
      }

      if (cat.key === primary.key) item.classList.add("is-priority");
      // The one fix lives in the biggest-leak card. These stay hidden as its source text.
      var fixWeek = $(".fix-week", item);
      if (fixWeek) fixWeek.hidden = true;
    });

    // Offer map: highlight the biggest leak and move it to the top
    var map = $(".offer-map");
    if (map) {
      var row = $("[data-map='" + primary.key + "']", map);
      if (row) { row.classList.add("is-priority"); map.insertBefore(row, map.firstChild); }
    }

    // Put the biggest leak first in the breakdown
    var list = $(".category-breakdown");
    if (list) {
      var top = $("[data-category='" + primary.key + "']", list);
      if (top) list.insertBefore(top, list.firstChild);
    }
  }

  // ============================================================
  // Boot
  // ============================================================
  function boot() { initQuiz(); initResults(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
