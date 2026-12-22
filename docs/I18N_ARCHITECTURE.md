# Translation architecture

## Canonical IDs only

All `src/i18n/*.json` language catalogs use the **same semantic keys** such as `ui.home`, `ui.furniture.properties`, and `ui.two.d.plan`. The only translations inside those files are the values. English is the canonical fallback.

- `index.js`: English-only locale state, `setLocale`, and `t(id)`. Other catalogs stay on disk but are not loaded.
- `legacy-aliases.json`: temporary mapping of older English source labels to canonical IDs. This file **is not** a language catalog.
- `dom.js`: transitional support for older DOM/SVG text. New Vue text must call `$t('ui.key')` and newly created JS UI must call `t('ui.key')`.
- `scripts/check-i18n.mjs`: checks all 20 catalogs share identical canonical IDs and contain no empty values.

Run `npm run test:i18n` after each translation edit. `sameAsEnglish` is an **audit metric**, not proof the translation is incorrect (brands and abbreviations can be identical). A nonzero figure means localized copy needs editorial review.

### Migration note

The `zh` and `zh-TW` catalogs currently use the same English values as `en.json`. `legacy-aliases.json` still maps older English labels to semantic IDs. It is incorrect to claim that running the key consistency checker alone proves all UI is translated.
