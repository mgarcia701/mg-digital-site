/* config.js: single source of truth for non-visual site values.
 * Edit this file only. Loaded BEFORE init.js on every page.
 * Empty string ("") means "not configured yet": init.js skips that wiring.
 */
window.MG_CONFIG = {
  business: {
    name: "Booked Solid",
    legalName: "MG Digital Studio LLC",
    email: "hello@marianagarcia.co",
    phone: "",
  },


  links: {
    calendly: "https://calendly.com/marianagarcia0701/30min",  /* 30-min strategy call, shown on /quiz/book. Same link as /assets/js/config.js */
    offerPage: "/booked-solid",       /* Booked Solid sales page, e.g. https://bookedsolid.co */
    instagram: "",
    facebook: "",
    linkedin: "",
  },

  analytics: {
    metaPixelId: "",
    ga4Id: "",
    gtmId: "",
  },

  forms: {
    quizSubmit: "",         /* Google Apps Script web app URL, ends in /exec. Empty = answers are NOT saved */
    applicationSubmit: "",  /* CRM webhook: audit applications */
  },

  legal: {
    privacyUrl: "/privacy",
    termsUrl: "/terms",
  },
};
