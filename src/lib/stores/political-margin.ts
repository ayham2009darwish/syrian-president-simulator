import { writable } from 'svelte/store';

// A local display preference. Never reserve or charge points in a campaign.
const key = 'president_pc_margin';
function readMargin() {
  try {
    const saved = globalThis.localStorage?.getItem(key);
    if (saved === '0' || saved === '30') return Number(saved);
  } catch { /* Storage may be disabled for an offline file. */ }
  return 20;
}
export const politicalMargin = writable(readMargin());
politicalMargin.subscribe(value => {
  try { globalThis.localStorage?.setItem(key, String(value)); } catch { /* In-memory only. */ }
});
