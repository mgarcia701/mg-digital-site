/* config.js — single source of truth for non-visual site values.
 *
 * To change ANY of these across the entire site, edit this file only.
 * Loaded BEFORE init.js on every page.
 *
 * Empty string ("") means "not configured yet" — init.js will skip that wiring.
 */

window.MG_CONFIG = {
  business: {
    name: "MG Digital Studio",
    email: "hello@marianagarcia.co",
    phone: "",
  },

  links: {
    calendly: "https://calendly.com/marianagarcia0701/30min",
    leadMagnetPdf: "",
    proposalSignUrl: "",   /* Stripe / PandaDoc / onboarding link sent post-call */
    yesNoCallUrl:    "",   /* 15-min yes/no decision call (Calendly URL, distinct from strategy call) */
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
    quizSubmit: "",
    leadMagnetSubmit: "",
    applicationSubmit: "https://script.google.com/macros/s/AKfycbzUPdHsL1VPBgMM6Ba_rV2SjBG-SBYXeS3VHy2Y5fezY_f2XC8heeSTqeoMy2EJOIjj/exec",
  },

  legal: {
    privacyUrl: "",
    termsUrl: "",
  },
};
