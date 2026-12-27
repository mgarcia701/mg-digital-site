/* init.js: wires MG_CONFIG into the DOM on every page.
 *
 * MARKUP CONTRACT (use these data-* attributes in HTML):
 *
 *   <a data-cta="calendly">Book a call</a>           -> href set to links.calendly
 *   <a data-cta="lead-magnet">Get the guide</a>      -> href set to links.leadMagnetPdf
 *   <a data-link="instagram">Instagram</a>           -> href set to links.instagram
 *                                                       (also: facebook, linkedin)
 *
 *   <span data-text="business-name"></span>          -> textContent = business.name
 *   <a    data-text="business-email"></a>            -> textContent + mailto: href
 *   <span data-text="copyright-year"></span>         -> textContent = current year
 *   <span data-text="offer-month"></span>            -> current month name ("October")
 *   <span data-text="offer-next-month"></span>       -> next month name
 *   <span data-spots="open|closed"></span>           -> shown/hidden by offer.spotsLeft
 *
 *   <form data-form="quiz-submit">                   -> action = forms.quizSubmit
 *   <form data-form="lead-magnet">                   -> action = forms.leadMagnetSubmit
 *
 * Loaded AFTER config.js, before </body>.
 */

(function () {
  var cfg = window.MG_CONFIG;
  if (!cfg) { console.warn("[init.js] MG_CONFIG not found: did config.js load first?"); return; }

  // ---------- CTA links ----------
  var ctaMap = {
    "calendly":       cfg.links.calendly,
  };
  document.querySelectorAll("[data-cta]").forEach(function (el) {
    var url = ctaMap[el.getAttribute("data-cta")];
    if (url) el.setAttribute("href", url);
  });

  // ---------- Social / generic links ----------
  var linkMap = {
    "instagram": cfg.links.instagram,
    "facebook":  cfg.links.facebook,
    "linkedin":  cfg.links.linkedin,
    "privacy":   cfg.legal.privacyUrl,
    "terms":     cfg.legal.termsUrl,
  };
  document.querySelectorAll("[data-link]").forEach(function (el) {
    var url = linkMap[el.getAttribute("data-link")];
    if (url) el.setAttribute("href", url);
  });

  // ---------- Text substitutions ----------
  document.querySelectorAll("[data-text]").forEach(function (el) {
    switch (el.getAttribute("data-text")) {
      case "business-name":
        el.textContent = cfg.business.name;
        break;
      case "business-email":
        if (cfg.business.email) {
          el.textContent = cfg.business.email;
          if (el.tagName === "A") el.setAttribute("href", "mailto:" + cfg.business.email);
        }
        break;
      case "copyright-year":
        el.textContent = new Date().getFullYear();
        break;
      case "offer-month":
        el.textContent = monthName(0);
        break;
      case "offer-next-month":
        el.textContent = monthName(1);
        break;
    }
  });

  // ---------- Offer numbers ----------
  //   <span data-offer="founding-price|regular-price|spots-left|founding-spots"></span>
  if (cfg.offer) {
    var fmt = function (n) { return "$" + Number(n).toLocaleString("en-US"); };
    var offerMap = {
      "founding-price": fmt(cfg.offer.foundingPrice),
      "regular-price":  fmt(cfg.offer.regularPrice),
      "spots-left":     String(cfg.offer.spotsLeft),
      "founding-spots": String(cfg.offer.foundingSpots),
      "lock-months":    String(cfg.offer.lockMonths),
    };
    document.querySelectorAll("[data-offer]").forEach(function (el) {
      var v = offerMap[el.getAttribute("data-offer")];
      if (v !== undefined) el.textContent = v;
    });
  }
  // Offer page link: <a data-cta="offer-page"> hidden until links.offerPage is set
  document.querySelectorAll("[data-cta='offer-page']").forEach(function (el) {
    if (cfg.links.offerPage) el.setAttribute("href", cfg.links.offerPage); else el.hidden = true;
  });

  // ---------- Founding spots (open vs full) ----------
  //   <span data-spots="open">...</span>   shown while offer.spotsLeft > 0
  //   <span data-spots="closed">...</span> shown when offer.spotsLeft is 0
  var spotsOpen = !cfg.offer || cfg.offer.spotsLeft > 0;
  document.querySelectorAll("[data-spots]").forEach(function (el) {
    var want = el.getAttribute("data-spots") === "open";
    el.hidden = (want !== spotsOpen);
  });

  function monthName(offset) {
    var d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + offset);
    return d.toLocaleString("en-US", { month: "long" });
  }

  // ---------- Lead source (UTM) capture ----------
  // First touch wins for the session. Read by quiz.js and /apply and sent to the CRM.
  // Example links: ?utm_source=facebook-group&utm_medium=organic&utm_campaign=service-owners
  try {
    var qp = new URLSearchParams(window.location.search);
    var utm = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ad_id"].forEach(function (k) {
      if (qp.get(k)) utm[k] = qp.get(k).slice(0, 100);
    });
    if (Object.keys(utm).length && !sessionStorage.getItem("mg_utm")) {
      sessionStorage.setItem("mg_utm", JSON.stringify(utm));
    }
  } catch (e) { /* private mode */ }

  // ---------- Form endpoints ----------
  var formMap = {
    "quiz-submit":  cfg.forms.quizSubmit,
    "application":  cfg.forms.applicationSubmit,
  };
  document.querySelectorAll("[data-form]").forEach(function (el) {
    var url = formMap[el.getAttribute("data-form")];
    if (url) el.setAttribute("action", url);
  });

  // ---------- Analytics injection ----------
  if (cfg.analytics.metaPixelId) injectMetaPixel(cfg.analytics.metaPixelId);
  if (cfg.analytics.ga4Id)       injectGA4(cfg.analytics.ga4Id);

  function injectMetaPixel(id) {
    var s = document.createElement("script");
    s.text =
      "!function(f,b,e,v,n,t,s)" +
      "{if(f.fbq)return;n=f.fbq=function(){n.callMethod?" +
      "n.callMethod.apply(n,arguments):n.queue.push(arguments)};" +
      "if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';" +
      "n.queue=[];t=b.createElement(e);t.async=!0;" +
      "t.src=v;s=b.getElementsByTagName(e)[0];" +
      "s.parentNode.insertBefore(t,s)}(window,document,'script'," +
      "'https://connect.facebook.net/en_US/fbevents.js');" +
      "fbq('init','" + id + "');fbq('track','PageView');";
    document.head.appendChild(s);

    var noscript = document.createElement("noscript");
    var img = document.createElement("img");
    img.height = 1; img.width = 1;
    img.style.display = "none";
    img.src = "https://www.facebook.com/tr?id=" + id + "&ev=PageView&noscript=1";
    noscript.appendChild(img);
    document.head.appendChild(noscript);
  }

  function injectGA4(id) {
    var s1 = document.createElement("script");
    s1.async = true;
    s1.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(s1);

    var s2 = document.createElement("script");
    s2.text =
      "window.dataLayer = window.dataLayer || [];" +
      "function gtag(){dataLayer.push(arguments);}" +
      "gtag('js', new Date());" +
      "gtag('config', '" + id + "');";
    document.head.appendChild(s2);
  }
})();
