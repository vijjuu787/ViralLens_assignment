export const MIN_ZOOM = 0.8;
export const MAX_ZOOM = 2;
export const ZOOM_STEP = 0.2;

export function clampPage(page: number, pageCount: number): number {
  if (!Number.isFinite(page) || pageCount < 1) {
    return 1;
  }
  return Math.min(pageCount, Math.max(1, Math.trunc(page)));
}

export function changePage(current: number, pageCount: number, delta: number): number {
  return clampPage(current + delta, pageCount);
}

export function changeZoom(current: number, delta: number): number {
  const next = Math.round((current + delta) * 10) / 10;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
}

export function pageFromSearchParam(value: string | null): number {
  if (!value) {
    return 1;
  }
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) {
    return 1;
  }
  return page;
}
