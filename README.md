# MG Digital Studio — marianagarcia.co

Static sales page for [MG Digital Studio](https://mgdigitalstudio.com) — a Meta ads agency built for single-location med spas doing $500K–$2M in revenue.

Hosted on Vercel. No build step.

## Run locally

From this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## File map

```
site/
  index.html               Homepage (served at /): routes to the quiz and the sales page
  booked-solid/            Booked Solid System sales page (/booked-solid)
  quiz/                    Revenue Leak Assessment (/quiz, /quiz/start, /quiz/results)
    assets/                Quiz-only CSS + JS (config.js holds the GHL webhook slot: forms.quizSubmit)
  apply/                   Pre-qualifying application form (/apply)
  privacy/ terms/ disclaimers/   Legal pages
  fully-booked/            Older sales page, kept live
  assets/
    css/
      tokens.css           Design tokens (colors, fonts, spacing)
      main.css             Base styles + component classes
    js/
      config.js            URLs, business strings (Calendly link lives here)
      init.js              Wires config into [data-cta] / [data-text] elements
    images/                Brand photography and abstract textures
  vercel.json              Vercel hosting config (clean URLs)
```

## Where things live

| Want to change… | Edit… |
|---|---|
| Calendly URL | `assets/js/config.js` → `links.calendly` |
| Business name / email | `assets/js/config.js` → `business` |
| Any brand color / font / spacing | `assets/css/tokens.css` |
| Copy / headlines / CTAs | `index.html` |
| Layout / component styles | `assets/css/main.css` |

## Rules

1. **Never hardcode a URL.** Calendly link, social URLs, form endpoints — all live in `config.js`. In HTML, use `data-cta="calendly"` and `init.js` will wire the href.
2. **Never hardcode a color or font.** Everything is a CSS custom property in `tokens.css`. Use `var(--brand-primary)`, `var(--font-heading)`, etc.

## Deploy

Pushed to GitHub, auto-deployed via Vercel. No build step required — Vercel serves the static files directly.

Production: https://mgdigitalstudio.com (or the Vercel preview URL)

## Source

This is a deploy bundle. The working source lives in the broader [MGDigitalStudio working folder](../) alongside business docs, ICA research, copy iterations, and the rest of the funnel.
