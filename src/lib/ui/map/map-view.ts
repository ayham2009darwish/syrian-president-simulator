import { MAP_MODES, type MapModeId } from './map-modes';
import { regionalLayers } from './region-layers';
import type { GameState } from '../../engine/types';

// The camera auto-fits around the selected governorate. Remember its anchor
// instead of obsolete pixel coordinates after a rotation or screen resize.
type View = { mode: MapModeId; metric: string; selectedId: string | null };
const key = 'president_map_view';

export function decodeMapView(raw: string | null, game: GameState, requested: string | null): View {
  const view: View = { mode: 'unrest', metric: '', selectedId: null };
  const override = MAP_MODES.find(item => item.id === requested);
  if (override) return { ...view, mode: override.id };
  if (!raw) return view;
  try {
    const saved = JSON.parse(raw);
    if (saved?.seed !== game.seed) return view;
    view.mode = MAP_MODES.find(item => item.id === saved.mode)?.id ?? 'unrest';
    view.metric = regionalLayers.find(item => item.id === saved.metric)?.id ?? '';
    if (typeof saved.selectedId === 'string' && Object.hasOwn(game.governorates, saved.selectedId)) {
      view.selectedId = saved.selectedId;
    }
  } catch { /* Ignore incomplete preferences without touching the campaign. */ }
  return view;
}

export function readMapView(game: GameState): View {
  let raw = null;
  let requested = null;
  if (typeof window !== 'undefined') {
    requested = new URLSearchParams(window.location.search).get('mapmode');
    try { raw = window.sessionStorage.getItem(key); } catch { /* Storage is optional. */ }
  }
  return decodeMapView(raw, game, requested);
}

export function rememberMapView(seed: number, view: View) {
  try { window.sessionStorage.setItem(key, JSON.stringify({ seed, ...view })); }
  catch { /* Keep the current view in memory on storage-restricted devices. */ }
}
