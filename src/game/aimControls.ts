export interface ReleaseDragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

export interface AimSourcesState {
  rightMouseAim: boolean;
  vToggleAim: boolean;
}

export const RELEASE_DRAG_DEADZONE_PX = 3;

export function beginReleaseDrag(pointerId: number, x: number, y: number): ReleaseDragState {
  return {
    pointerId,
    startX: x,
    startY: y,
    lastX: x,
    lastY: y,
    moved: false,
  };
}

export function stepReleaseDrag(
  state: ReleaseDragState | null,
  pointerId: number,
  x: number,
  y: number,
  deadzonePx = RELEASE_DRAG_DEADZONE_PX
): { next: ReleaseDragState | null; dx: number; dy: number } {
  if (!state || state.pointerId !== pointerId) {
    return { next: state, dx: 0, dy: 0 };
  }
  if (!state.moved) {
    const totalDist = Math.hypot(x - state.startX, y - state.startY);
    if (totalDist < deadzonePx) {
      return { next: state, dx: 0, dy: 0 };
    }
    const dx = x - state.startX;
    const dy = y - state.startY;
    return {
      next: {
        ...state,
        lastX: x,
        lastY: y,
        moved: true,
      },
      dx,
      dy,
    };
  }
  const dx = x - state.lastX;
  const dy = y - state.lastY;
  return {
    next: {
      ...state,
      lastX: x,
      lastY: y,
    },
    dx,
    dy,
  };
}

export function isAnyAimActive(sources: AimSourcesState): boolean {
  return sources.rightMouseAim || sources.vToggleAim;
}
