export const transformKinds = Object.freeze({
  translation: 'Translation',
  rotation: 'Rotation',
  reflection: 'Reflection',
  dilation: 'Dilation',
});

const reflectionLines = new Set(['x-axis', 'y-axis', 'origin', 'y=x', 'y=-x']);
const numericText = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const origin = Object.freeze({ label: 'O', x: 0, y: 0 });

export function makeStep(kind) {
  switch (kind) {
    case 'translation': return { kind, horizontal: '3', horizontalDirection: 'right', vertical: '2', verticalDirection: 'up' };
    case 'rotation': return { kind, preset: '90', degrees: '40', direction: 'counterclockwise', centerX: '0', centerY: '0' };
    case 'reflection': return { kind, line: 'x-axis' };
    case 'dilation': return { kind, factor: '2', centerX: '0', centerY: '0' };
    default: throw new Error(`Unknown transformation: ${kind}`);
  }
}

function readNumber(raw) {
  const parts = String(raw ?? '').trim().replace(/[−–]/g, '-').split('/').map(part => part.trim());
  if (parts.length > 2 || !parts.every(part => numericText.test(part))) return NaN;
  const [numerator, denominator = 1] = parts.map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return NaN;
  const value = numerator / denominator;
  return Number.isFinite(value) ? value : NaN;
}

export function readPoints(raw) {
  const points = raw.map(({ label, x, y }) => ({ label, x: readNumber(x), y: readNumber(y) }));
  const valid = points.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
  const error = !points.length ? 'Add at least one point.' : valid.length !== points.length ? 'Enter a number for every coordinate.' : '';
  return { points: valid, error };
}

export function readStep(raw) {
  const invalid = error => ({ step: null, error });
  const { kind } = raw;
  const base = { kind, center: origin, angle: 0, standardRotation: false, reflection: 'x-axis', factor: 1, dx: 0, dy: 0 };
  if (kind === 'translation') {
    const horizontal = readNumber(raw.horizontal);
    const vertical = readNumber(raw.vertical);
    if (!Number.isFinite(horizontal) || !Number.isFinite(vertical)) return invalid('Enter a number of units in each direction.');
    if (!['right', 'left'].includes(raw.horizontalDirection) || !['up', 'down'].includes(raw.verticalDirection)) return invalid('Choose a direction for each move.');
    const dx = Math.abs(horizontal) * (raw.horizontalDirection === 'right' ? 1 : -1);
    const dy = Math.abs(vertical) * (raw.verticalDirection === 'up' ? 1 : -1);
    return { step: { ...base, dx, dy }, error: '' };
  }
  if (kind === 'reflection') {
    if (!reflectionLines.has(raw.line)) return invalid('Choose a line of reflection or the origin.');
    return { step: { ...base, reflection: raw.line }, error: '' };
  }
  if (kind !== 'rotation' && kind !== 'dilation') return invalid('Choose a transformation.');
  const center = { label: 'O', x: readNumber(raw.centerX), y: readNumber(raw.centerY) };
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) return invalid('Enter a number for both coordinates of the center.');
  if (kind === 'dilation') {
    const factor = readNumber(raw.factor);
    if (!Number.isFinite(factor) || factor <= 0) return invalid('Enter a positive scale factor.');
    return { step: { ...base, center, factor }, error: '' };
  }
  const degrees = readNumber(raw.preset === 'other' ? raw.degrees : raw.preset);
  if (!Number.isFinite(degrees) || degrees < 0 || degrees > 360) return invalid('Enter an angle from 0° to 360°.');
  if (!['clockwise', 'counterclockwise'].includes(raw.direction)) return invalid('Choose a direction of rotation.');
  const angle = degrees * (raw.direction === 'clockwise' ? -1 : 1) * (Math.PI / 180);
  const standardRotation = center.x === 0 && center.y === 0 && ['90', '180', '270'].includes(raw.preset);
  return { step: { ...base, center, angle, standardRotation }, error: '' };
}

export function applyStep(points, step) {
  const { kind, center, angle, reflection, factor, dx, dy } = step;
  let cosine;
  let sine;
  if (kind === 'rotation') {
    const turns = angle / (Math.PI / 2);
    if (Number.isInteger(turns)) {
      const quadrant = ((turns % 4) + 4) % 4;
      cosine = [1, 0, -1, 0][quadrant];
      sine = [0, 1, 0, -1][quadrant];
    } else {
      cosine = Math.cos(angle);
      sine = Math.sin(angle);
    }
  }

  return points.map(({ label, x, y }) => {
    let nextX = x;
    let nextY = y;
    switch (kind) {
      case 'translation':
        nextX = x + dx;
        nextY = y + dy;
        break;
      case 'rotation': {
        if (cosine === 1 && sine === 0) break;
        const horizontal = x - center.x;
        const vertical = y - center.y;
        nextX = center.x + (horizontal * cosine - vertical * sine);
        nextY = center.y + (horizontal * sine + vertical * cosine);
        break;
      }
      case 'reflection':
        if (reflection === 'x-axis') nextY = -y;
        if (reflection === 'y-axis') nextX = -x;
        if (reflection === 'origin') [nextX, nextY] = [-x, -y];
        if (reflection === 'y=x') [nextX, nextY] = [y, x];
        if (reflection === 'y=-x') [nextX, nextY] = [-y, -x];
        break;
      case 'dilation':
        if (factor === 1) break;
        nextX = center.x + (x - center.x) * factor;
        nextY = center.y + (y - center.y) * factor;
        break;
    }
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) throw new RangeError('The image coordinates are too large to plot.');
    return { label, x: nextX === 0 ? 0 : nextX, y: nextY === 0 ? 0 : nextY };
  });
}

export function plotExtent(points, step) {
  const extent = Math.max(0, ...points.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
  if (!step) return extent;
  const { kind, center, angle } = step;
  const image = applyStep(points, step);
  const endExtent = Math.max(extent, ...image.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
  if (kind !== 'rotation' && kind !== 'dilation') return endExtent;
  const centerExtent = Math.max(Math.abs(center.x), Math.abs(center.y));
  if (kind !== 'rotation' || angle === 0) return Math.max(endExtent, centerExtent);

  const radius = Math.max(0, ...points.map(point => Math.hypot(point.x - center.x, point.y - center.y)));
  const bounds = Math.max(endExtent, centerExtent + radius);
  if (!Number.isFinite(bounds)) throw new RangeError('The rotation arc is too large to plot.');
  return bounds;
}

export function formatCoordinate(value) {
  if (!Number.isFinite(value)) return '—';
  return String(Number(value.toPrecision(12))).replace(/-/g, '−');
}
