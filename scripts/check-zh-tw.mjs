import fs from 'node:fs';
const entries = JSON.parse(fs.readFileSync(new URL('../src/i18n/zh-TW.json', import.meta.url)));
const english = JSON.parse(fs.readFileSync(new URL('../src/i18n/en.json', import.meta.url)));
const mismatches = Object.keys(english).filter(key => entries[key] !== english[key]);
for (const key of mismatches) console.log(`${key}: ${entries[key]}`);
console.log(`English mismatches: ${mismatches.length}`);
