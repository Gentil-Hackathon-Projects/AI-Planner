import one from '../layouts/OneBedroom.json';
import two from '../layouts/TwoBedroom.json';
import three from '../layouts/ThreeBedroom.json';
import four from '../layouts/FourBedroom.json';
import empty from '../layouts/EmptyLayout.json';

const FILES = { '1': one, '2': two, '3': three, '4': four, empty };

export function loadLayout(layoutType) {
  const raw = FILES[String(layoutType)];
  if (!raw || !Array.isArray(raw.furniture) || !raw.rooms) return null;
  return raw;
}
