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

  /* Founding offer. Lower spotsLeft as clients sign. 0 = "founding spots are full". */
  offer: {
    regularPrice: 3000,
    foundingPrice: 1500,
    foundingSpots: 4,
    spotsLeft: 4,
    lockMonths: 12,
  },

  /* Lead grading gates (see quiz.js). Booked Solid = $1,500 fee + ad budget. */
  qualify: {
    minBudget: "2-4k",   /* anything below "under-2k" passes */
  },

  links: {
    calendly: "",          /* GHL calendar link for the 30-min strategy call (shown after /apply) */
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
