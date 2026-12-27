/* quiz.js: Revenue Leak Quiz logic + results-page wiring.
 *
 * Three roles:
 *   1. Quiz page (/quiz/start): step-by-step flow, scoring, qualification,
 *      dollar estimate, CRM payload, redirect to /quiz/results.
 *   2. Results page (/quiz/results): read URL params and fill in the score,
 *      tier, biggest leak, estimate, category variants and the right CTA.
 *   3. Book page (/quiz/book): the call calendar, for qualified leads only.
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
    { key: "ads",        qs: [1, 2, 3],    name: "Your Traffic",      param: "ca" },
    { key: "quality",    qs: [4, 5, 6],    name: "Your Landing Page", param: "cq" },
    { key: "booking",    qs: [7, 8, 9],    name: "Your Speed to Lead", param: "cb" },
    { key: "followup",   qs: [10, 11, 12], name: "Your Follow-Up",    param: "cf" },
    { key: "visibility", qs: [13, 14, 15], name: "Your Numbers",      param: "cv" }
  ];

  // One fix per scored question. Results show the one for the weakest answer
  // inside the biggest leak. why = what's going wrong, fix = what to do this week.
  // {noun} becomes their word for a booking (call, estimate, appointment...).
  var FIXES = {
    1:  { why: "You don't fully control where your leads come from yet.",
          fix: "Run one ad from your own ad account that goes straight to your booking page." },
    2:  { why: "Your ads aren't giving the right people a fresh reason to stop and look.",
          fix: "Make one new ad with a real photo or a 20-second phone video of your work." },
    3:  { why: "Your marketing isn't reliably bringing in the customers you want.",
          fix: "Think of your 5 best customers. Use the words they used in the first line of your next ad." },
    4:  { why: "People click, and then there's an extra step before they can book.",
          fix: "Send your best ad to a page where people can book right there." },
    5:  { why: "People open your page and can't tell right away how to book.",
          fix: "Put what you do, one line of proof and a Book button at the top, before any scrolling." },
    6:  { why: "You find out who's a good fit after you've already spent time on them.",
          fix: "Add two questions before your calendar: budget and timeline." },
    7:  { why: "When someone's ready to book after hours, they have to wait for you.",
          fix: "Turn on online booking and put the link at the top of your page and in your bio." },
    8:  { why: "People reach out, and how fast they hear back depends on who's free.",
          fix: "Set up an automatic reply with your booking link that goes out right away." },
    9:  { why: "People ask about price in your DMs, and the reply depends on someone being there to send it.",
          fix: "Save one reply with a short answer and your booking link, so it takes seconds to send." },
    10: { why: "People book, and they don't get enough reminders to make sure they show up.",
          fix: "Before every {noun}, send one reminder the day before and one a few hours before." },
    11: { why: "When someone doesn't show up, not enough brings them back to your calendar.",
          fix: "Send every no-show a same-day \"missed you\" message with a link to rebook, and a second one 2 days later." },
    12: { why: "People who are interested but don't book right away don't hear enough from you.",
          fix: "Write 3 short emails that answer the questions people ask before they book, and send them over 2 weeks." },
    13: { why: "You can't say for sure what one new customer costs you.",
          fix: "Divide last month's ad spend by the new customers it brought in." },
    14: { why: "You can't say for sure where your new customers came from.",
          fix: "Ask every new customer how they found you and write it next to their name." },
    15: { why: "Your reports don't show you how many people booked and bought.",
          fix: "Every Friday, write down 4 numbers: spend, leads, booked and sales." }
  };
  // Every answer was the best one, so there's no leak to name.
  var PERFECT = { why: "Every part of your system is working.",
                  fix: "Every Friday, check 4 numbers: spend, leads, booked and sales. If one drops, you'll catch the leak early." };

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

  function fillNoun(text, key) {
    return text.replace("{noun}", (NOUNS[key] || NOUNS.appointment)[0]);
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

  // Who gets the call. Based on ScoreApp's traffic light: green / amber / red.
  //   hot    = qualified: results page sends them to /quiz/book
  //   warm   = could be a fit later: results page sends them to the offer page
  //   notfit = any gate fails: they get their fix, and no call
  var HOT_TIMELINES = ["now", "soon"];
  var HOT_AD_STATUS = ["own-ads", "lead-service", "boosting", "ready"];
  function gradeLead(a) {
    var reasons = [];
    if (a.books === "none") reasons.push("books-none");
    if (a.role !== "owner" && a.role !== "owner-multi") reasons.push("role-" + (a.role || "unknown"));
    if (!a.budget || a.budget === "under-3k") reasons.push("budget");   // the offer + minimum ad spend is just under $3,000
    if (a.capacity === "full") reasons.push("capacity");
    if (a.help === "diy") reasons.push("diy");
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

  function leakLabel(cat) { return cat.name.toLowerCase(); }   // "your speed to lead"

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

  // Meta only accepts its own event names in "track". Ours go through "trackCustom".
  function trackCustom(event, data) {
    if (typeof window.fbq === "function") {
      try { window.fbq("trackCustom", event, data || {}); } catch (e) { /* ignore */ }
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
    var sectionsSeen = {};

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
      // Once per part, so we can see where people stop.
      var section = steps[index].getAttribute("data-category");
      if (section && !sectionsSeen[section]) {
        sectionsSeen[section] = true;
        trackCustom("QuizSection", { section: section });
      }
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
        if (!started) { started = true; trackCustom("QuizStart"); }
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
      // Weakest answer inside the biggest leak. A tie goes to the earlier question.
      var weakest = primary.qs.slice().sort(function (a, b) {
        return (parseInt(fd.get("q" + a), 10) - parseInt(fd.get("q" + b), 10)) || a - b;
      })[0];

      // -------- Qualification + grade --------
      var answers = {
        books: fd.get("books") || "",
        role: fd.get("role") || "",
        adsStatus: fd.get("ads_status") || "",
        budget: fd.get("budget") || "",
        capacity: fd.get("capacity") || "",
        timeline: fd.get("timeline") || "",
        help: fd.get("help") || ""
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
      p.set("w", String(weakest));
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
        "quiz-weakest-question": String(weakest),
        "quiz-fix": fillNoun((score === 100 ? PERFECT : FIXES[weakest]).fix, answers.books),
        "quiz-role": answers.role,
        "quiz-ads-status": answers.adsStatus,
        "quiz-inquiries": notSure ? "not-sure" : String(inquiries),
        "quiz-first-job-value": String(visitValue),
        "quiz-close-rate": closeNotSure ? "not-sure" : String(closePct),
        "quiz-budget": answers.budget,
        "quiz-capacity": answers.capacity,
        "quiz-timeline": answers.timeline,
        "quiz-help-wanted": answers.help,
        "quiz-lead-grade": grade,
        "quiz-notfit-reasons": graded.reasons.join(","),
        "quiz-qualified": qualified ? "yes" : "no",
        "quiz-est-monthly-leak": String(monthly),
        firstName: firstName,
        email: email,
        phone: (fd.get("phone") || "").trim(),
        businessName: (fd.get("businessName") || "").trim(),
        emailConsent: fd.get("emailConsent") === "yes" ? "yes" : "no",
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
        est: monthly,
        // Goes into the calendar booking, so the call starts from their answers.
        callNotes: [
          "Quiz score: " + score + " (" + tier + ")",
          "Biggest leak: " + (score === 100 ? "none" : primary.name.replace(/^Your /, "")),
          "Role: " + answers.role + " · Ads: " + answers.adsStatus,
          "Monthly budget with ad spend: " + answers.budget,
          "Room for more customers: " + answers.capacity + " · Timing: " + answers.timeline,
          "Help wanted: " + answers.help,
          payload.businessName ? "Business: " + payload.businessName : ""
        ].filter(Boolean).join("\n")
      });

      var endpoint = window.MG_CONFIG && window.MG_CONFIG.forms && window.MG_CONFIG.forms.quizSubmit;
      if (endpoint) {
        try {
          fetch(endpoint, {
            method: "POST",
            // Google Apps Script can't answer the browser check that a JSON
            // content type triggers, so this is sent as plain text (same as /apply).
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload),
            keepalive: true
          }).catch(function () {});
        } catch (err) {}
      } else if (window.console) {
        console.info("[quiz.js] No forms.quizSubmit in config.js. Would POST:", payload);
      }

      track("Lead", { content_name: "revenue-leak-quiz", status: grade });
      if (grade === "hot") trackCustom("QualifiedLead", { content_name: "revenue-leak-quiz" });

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
    // The answers they just gave win over the link, so editing the link can't unlock the call.
    var stored = storeGet();
    var ownResult = !!stored && stored.score === score;
    if (ownResult && stored.grade) grade = stored.grade;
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
    var perfect = score === 100;
    var weakest = parseInt(param("w"), 10);
    if (primary.qs.indexOf(weakest) === -1) weakest = primary.qs[0];
    var match = perfect ? PERFECT : FIXES[weakest];
    var leakName = leakLabel(primary);
    $$("[data-leak-name]").forEach(function (el) { el.textContent = leakName; });
    $$("[data-leak-why]").forEach(function (el) { el.textContent = match.why; });
    $$("[data-leak-fix]").forEach(function (el) { el.textContent = fillNoun(match.fix, param("b")); });
    $$("[data-perfect]").forEach(function (el) { el.hidden = (el.getAttribute("data-perfect") === "yes") !== perfect; });

    // First name (sessionStorage only)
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

      if (cat.key === primary.key && !perfect) item.classList.add("is-priority");
    });

    // Put the biggest leak first in the breakdown
    var list = $(".category-breakdown");
    if (list) {
      var top = $("[data-category='" + primary.key + "']", list);
      if (top) list.insertBefore(top, list.firstChild);
    }

    if (grade === "hot") {
      // Opened from a saved or shared link: no answers to check, so the application screens them.
      if (!ownResult) $$("[data-booking-link]").forEach(function (a) { a.href = "/apply"; });
      initStickyButton();
    }
  }

  // Phone button bar: shown when no other booking button is on screen
  function initStickyButton() {
    var bar = $(".sticky-cta");
    if (!bar || !("IntersectionObserver" in window)) return;
    var onScreen = [];
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var i = onScreen.indexOf(en.target);
        if (en.isIntersecting && i === -1) onScreen.push(en.target);
        if (!en.isIntersecting && i !== -1) onScreen.splice(i, 1);
      });
      var on = onScreen.length === 0;
      bar.classList.toggle("is-visible", on);
      bar.setAttribute("aria-hidden", on ? "false" : "true");
      $("a", bar).tabIndex = on ? 0 : -1;
    });
    $$("[data-booking-link]").forEach(function (a) { if (!bar.contains(a)) io.observe(a); });
  }

  // ============================================================
  // Book-a-call page (/quiz/book): qualified leads only
  // ============================================================
  function initBook() {
    if (!document.body.classList.contains("page-book")) return;
    var stored = storeGet();
    if (!stored || !stored.grade) { window.location.replace("/apply"); return; }   // no quiz answers: the application screens them
    if (stored.grade !== "hot") { window.location.replace("/quiz"); return; }

    var cat = CATEGORIES.filter(function (c) { return c.key === stored.primary; })[0];
    var perfect = stored.score === 100;
    $$("[data-leak-name]").forEach(function (el) { if (cat) el.textContent = leakLabel(cat); });
    $$("[data-perfect]").forEach(function (el) { el.hidden = (el.getAttribute("data-perfect") === "yes") !== !!perfect; });
    $("main").hidden = false;

    var holder = $("[data-booking-calendar]");
    var base = window.MG_CONFIG && window.MG_CONFIG.links && window.MG_CONFIG.links.calendly;
    if (!base) { window.location.replace("/apply"); return; }   // no calendar set: the application page has one
    var q = ["hide_gdpr_banner=1", "hide_event_type_details=1", "primary_color=e08b4c"];
    if (stored.firstName) q.push("name=" + encodeURIComponent(stored.firstName));
    if (stored.email) q.push("email=" + encodeURIComponent(stored.email));
    if (stored.callNotes) q.push("a1=" + encodeURIComponent(stored.callNotes));
    var url = base + (base.indexOf("?") > -1 ? "&" : "?") + q.join("&");
    holder.setAttribute("data-url", url);
    $$("[data-booking-fallback]").forEach(function (a) { a.href = url; });
    var s = document.createElement("script");
    s.src = "https://assets.calendly.com/assets/external/widget.js";
    s.async = true;
    document.body.appendChild(s);

    window.addEventListener("message", function (e) {
      if (e.origin === "https://calendly.com" && e.data && e.data.event === "calendly.event_scheduled") {
        track("Schedule", { content_name: "revenue-leak-quiz" });
      }
    });
  }

  // ============================================================
  // Boot
  // ============================================================
  function boot() { initQuiz(); initResults(); initBook(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
