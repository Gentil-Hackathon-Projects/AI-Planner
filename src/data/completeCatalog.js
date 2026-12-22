import { LIB } from './catalog.js';

// The catalog only shows categories and items defined in catalog.js.
// Previously default furniture from each layout was regrouped as Plan Objects, causing duplicates.
// Keep this function for existing load paths, but no longer auto-append groups.
export function completeCatalog() {
  const duplicateGroup = LIB.findIndex(group => group.cat === 'Plan Objects');
  if (duplicateGroup !== -1) LIB.splice(duplicateGroup, 1);
}
