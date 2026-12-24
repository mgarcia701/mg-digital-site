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


  /* Lead grading gates (see quiz.js). */
  qualify: {
    minBudget: "2-4k",   /* anything below "under-2k" passes */
  },

  links: {
    calendly: "https://calendly.com/marianagarcia0701/30min",  /* 30-min strategy call, shown on the results page. Same link as /assets/js/config.js */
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
    quizSubmit: "",         /* CRM webhook: quiz answers, score, lead_grade, tags */
    applicationSubmit: "",  /* CRM webhook: audit applications */
  },

  legal: {
    privacyUrl: "/privacy",
    termsUrl: "/terms",
  },
};
