import fs from 'node:fs';
import path from 'node:path';

const FILES = {
  '1': 'OneBedroom.json',
  '2': 'TwoBedroom.json',
  '3': 'ThreeBedroom.json',
  '4': 'FourBedroom.json',
  empty: 'EmptyLayout.json',
};

export function createLayoutStore(root = process.cwd()) {
  const dir = path.join(root, 'src/layouts');
  return function loadLayout(layoutType) {
    const file = FILES[String(layoutType)];
    if (!file) return null;
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (!Array.isArray(raw.furniture) || !raw.rooms) return null;
    return raw;
  };
}
