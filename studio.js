import { transformKinds, makeStep, readPoints, readStep, applyStep, plotExtent, formatCoordinate } from './studio-math.js';

const modes = { ...transformKinds, sequence: 'Sequence' };
const normalPoints = [{ label: 'A', x: '1', y: '2' }];
const sampleFigure = [{ label: 'A', x: '-3', y: '1' }, { label: 'B', x: '-1', y: '1' }, { label: 'C', x: '-2', y: '3' }];
const mirrors = { 'x-axis': 'x-axis', 'y-axis': 'y-axis', origin: 'Origin', 'y=x': 'y = x', 'y=-x': 'y = −x' };
const speeds = { Slow: 0.52, Standard: 0.74, Fast: 1 };

function readPage() {
  const key = window.location.hash.slice(1);
  return Object.hasOwn(modes, key) || key === 'summary' || key === 'problems' ? key : '';
}

function superscript(index) {
  return index <= 3 ? '′'.repeat(index) : `₍${index}₎`;
}

export function createStudio({ React, Header, Footer, ModeIcon, Graph, Summary, Problems, rotationDuration }) {
  const h = React.createElement;
  const { useEffect, useMemo, useRef, useState } = React;

  function Button({ styleName = '', type = 'button', children, ...props }) {
    return h('button', { className: `geo-button ${styleName}`, type, ...props }, children);
  }

  function NumericField({ label, value, setValue, fieldLabel = label, hideLabel = false }) {
    return h('label', { className: 'geo-field' },
      h('span', { className: hideLabel ? 'sr-only' : undefined }, label), h('input', {
        'aria-label': fieldLabel, type: 'text', value, autoComplete: 'off',
        spellCheck: false, maxLength: 40, onChange: event => setValue(event.target.value),
      }));
  }

  function SelectField({ label, value, setValue, options }) {
    return h('label', { className: 'geo-field' },
      h('span', null, label), h('select', { value, onChange: event => setValue(event.target.value) },
        Object.entries(options).map(([value, text]) => h('option', { key: value, value }, text))));
  }

  function PointFields({ points, onChange }) {
    function update(index, axis, value) {
      onChange(points.map((point, i) => i === index ? { ...point, [axis]: value } : point));
    }
    function remove(index) {
      onChange(points.filter((point, i) => i !== index).map((point, i) => ({ ...point, label: String.fromCharCode(65 + i) })));
    }

    return h('section', { className: 'geo-section', 'aria-labelledby': 'geo-points-title' },
      h('h2', { id: 'geo-points-title' }, 'Original figure'),
      h('div', { className: 'geo-points' }, points.map((point, index) =>
        h('div', { className: 'geo-pair', key: point.label, role: 'group', 'aria-label': `Point ${point.label}` },
          h('b', { className: 'geo-point-name', 'aria-hidden': 'true' }, point.label),
          h('span', { 'aria-hidden': 'true' }, '('),
          h(NumericField, { label: 'x', hideLabel: true, fieldLabel: `${point.label} x-coordinate`, value: point.x, setValue: value => update(index, 'x', value) }),
          h('span', { 'aria-hidden': 'true' }, ','),
          h(NumericField, { label: 'y', hideLabel: true, fieldLabel: `${point.label} y-coordinate`, value: point.y, setValue: value => update(index, 'y', value) }),
          h('span', { 'aria-hidden': 'true' }, ')'),
          points.length > 1 ? h(Button, { styleName: 'geo-quiet geo-icon-button', 'aria-label': `Remove point ${point.label}`, onClick: () => remove(index) }, '×') : null))),
      h(Button, {
        styleName: 'geo-quiet', disabled: points.length >= 10,
        onClick: () => onChange([...points, { label: String.fromCharCode(65 + points.length), x: '0', y: '0' }]),
      }, '+ Add point'));
  }

  function MotionFields({ value, onChange }) {
    const number = (field, label) => h(NumericField, { key: field, label, value: value[field], setValue: next => onChange({ ...value, [field]: next }) });
    const select = (field, label, options) => h(SelectField, { key: field, label, value: value[field], options, setValue: next => onChange({ ...value, [field]: next }) });
    const center = () => h('div', { className: 'geo-field-pair', role: 'group', 'aria-label': 'Center' }, number('centerX', 'Center x'), number('centerY', 'Center y'));
    const content = {
      translation: () => [
        h('div', { className: 'geo-field-pair', key: 'horizontal' }, number('horizontal', 'Horizontal units'), select('horizontalDirection', 'Horizontal direction', { right: 'Right', left: 'Left' })),
        h('div', { className: 'geo-field-pair', key: 'vertical' }, number('vertical', 'Vertical units'), select('verticalDirection', 'Vertical direction', { up: 'Up', down: 'Down' })),
      ],
      rotation: () => h(React.Fragment, null,
        h('div', { className: 'geo-field-pair' }, select('preset', 'Angle', { 90: '90°', 180: '180°', 270: '270°', other: 'Custom' }),
          select('direction', 'Direction', { counterclockwise: 'Counterclockwise', clockwise: 'Clockwise' })),
        value.preset === 'other' && number('degrees', 'Custom angle (°)'), center()),
      reflection: () => select('line', 'Reflect across', mirrors),
      dilation: () => h(React.Fragment, null, number('factor', 'Scale factor'), h('p', { className: 'geo-field-hint' }, 'Use / to enter a fraction.'), center()),
    }[value.kind]();

    return h('div', { className: 'geo-fields' }, content);
  }

  function SequenceIcon() {
    return h('svg', { className: 'mini-transform', viewBox: '0 0 220 138', 'aria-hidden': 'true' },
      h('path', { className: 'mini-solid', d: 'M16 94 41 54 64 94Z' }),
      h('path', { className: 'mini-ghost', d: 'M88 71 113 31 136 71Z' }),
      h('path', { className: 'mini-solid', d: 'M158 82 198 58 198 103Z' }),
      h('path', { className: 'mini-arrow', d: 'M68 101q17 0 24-16m-9 4 9-4 1 9m49-4q9 8 20 6m-7-6 7 6-7 4' }));
  }

  function Home({ go }) {
    return h('div', { className: 'app-shell geo-shell' }, h(Header, { onHome: () => go('') }),
      h('main', { className: 'geo-home' },
        h('section', { className: 'geo-hero' }, h('h1', null, 'Transformation Studio'),
          h('p', null, 'Move it. Spin it. Flip it. Scale it. Then put the moves together.')),
        h('nav', { className: 'geo-modes', 'aria-label': 'Transformation tools' }, Object.entries(modes).map(([kind, label]) =>
          h('button', { className: 'geo-mode', key: kind, onClick: () => go(kind) },
            kind === 'sequence' ? h(SequenceIcon) : h(ModeIcon, { mode: kind }), h('strong', null, label)))),
        h('nav', { className: 'geo-resources', 'aria-label': 'Reference and practice' },
          h(Button, { onClick: () => go('summary') }, 'Summary'), h(Button, { onClick: () => go('problems') }, 'Problem Set'))),
      h(Footer));
  }

  function SequenceFields({ steps, openId, setOpenId, setSteps, nextId }) {
    function move(index, offset) {
      const next = [...steps];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      setSteps(next);
    }
    function add() {
      const id = nextId.current++;
      setSteps([...steps, { ...makeStep('translation'), id }]);
      setOpenId(id);
    }
    function replace(index, value) {
      setSteps(steps.map((step, i) => i === index ? { ...value, id: step.id } : step));
    }
    function remove(index) {
      const newSteps = steps.filter((_, i) => i !== index);
      setSteps(newSteps);
      if (steps[index].id === openId) setOpenId(newSteps[Math.max(0, index - 1)]?.id);
    }

    return h('section', { className: 'geo-section', 'aria-labelledby': 'geo-steps-title' },
      h('h2', { id: 'geo-steps-title' }, 'Transformations'),
      h('ol', { className: 'geo-sequence' }, steps.map((step, index) => {
        const isOpen = openId === step.id;
        const detailsId = `geo-step-fields-${step.id}`;
        return h('li', { className: 'geo-step', key: step.id },
          h('div', { className: 'geo-step-head' },
            h('button', { type: 'button', className: 'geo-step-toggle', 'aria-expanded': isOpen, 'aria-controls': detailsId,
              onClick: () => setOpenId(isOpen ? null : step.id) }, `${index + 1}. ${transformKinds[step.kind]}`),
            h('div', { className: 'geo-step-actions' },
              h(Button, { styleName: 'geo-quiet geo-icon-button', 'aria-label': `Move step ${index + 1} earlier`, disabled: index === 0, onClick: () => move(index, -1) }, '↑'),
              h(Button, { styleName: 'geo-quiet geo-icon-button', 'aria-label': `Move step ${index + 1} later`, disabled: index === steps.length - 1, onClick: () => move(index, 1) }, '↓'),
              h(Button, { styleName: 'geo-quiet geo-icon-button', 'aria-label': `Remove step ${index + 1}`, disabled: steps.length === 1, onClick: () => remove(index) }, '×'))),
          h('div', { className: 'geo-step-fields', id: detailsId, hidden: !isOpen },
            h(SelectField, { label: 'Transformation', value: step.kind, options: transformKinds, setValue: kind => replace(index, makeStep(kind)) }),
            h(MotionFields, { value: step, onChange: value => replace(index, value) })));
      })),
      h(Button, { styleName: 'geo-quiet', onClick: add }, '+ Add transformation'));
  }

  function CoordinateTable({ frame, isSequence, hasImage, graphIndex }) {
    const pointText = point => `(${formatCoordinate(point.x)}, ${formatCoordinate(point.y)})`;
    const from = isSequence && graphIndex > 0 ? `After step ${graphIndex}` : 'Original';
    const to = isSequence ? `After step ${graphIndex + 1}` : 'Image';
    return h('section', { className: 'geo-coordinates', 'aria-labelledby': 'geo-coordinates-title' },
      h('h2', { id: 'geo-coordinates-title' }, 'Coordinates'),
      h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Point'), h('th', { scope: 'col' }, from), h('th', { scope: 'col' }, to))),
        h('tbody', null, frame.from.map((point, index) => h('tr', { key: point.label },
          h('th', { scope: 'row' }, point.label), h('td', null, pointText(point)), h('td', null, hasImage ? pointText(frame.to[index]) : '—'))))));
  }

  function Workspace({ mode, go, rawPoints, setRawPoints, motion, setMotion, sequence, setSequence, nextId, speed, setSpeed }) {
    const isSequence = mode === 'sequence';
    const [openId, setOpenId] = useState(sequence[0]?.id);
    const [elapsed, setElapsed] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const position = useRef(0);

    useEffect(() => {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      const update = event => setReduced(event.matches);
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }, []);

    const { points, error: pointError } = useMemo(() => readPoints(rawPoints), [rawPoints]);
    const plan = useMemo(() => {
      const steps = isSequence ? sequence : [motion];
      const frames = [];
      let from = points;
      let end = 0;
      let extent = Math.max(4.25, ...points.flatMap(point => [Math.abs(point.x), Math.abs(point.y)]));
      let error = pointError;
      for (const [index, rawStep] of steps.entries()) {
        if (error) break;
        const validation = readStep(rawStep);
        if (validation.error) {
          error = `${isSequence ? `Step ${index + 1}. ` : ''}${validation.error}`;
          break;
        }
        const step = validation.step;
        let to;
        let reach;
        try {
          to = applyStep(from, step);
          reach = plotExtent(from, step);
        } catch (issue) {
          if (!(issue instanceof RangeError)) throw issue;
          error = `${isSequence ? `Step ${index + 1}. ` : ''}${issue.message}`;
          break;
        }
        extent = Math.max(extent, reach, ...to.flatMap(point => [Math.abs(point.x), Math.abs(point.y)]));
        const duration = reduced ? 1 : step.kind === 'rotation'
          ? rotationDuration(from.length) + (from.length > 1 ? 1000 : 0)
          : Math.max(2600, from.length * 1200 + 1100);
        const start = end;
        const motionEnd = start + duration;
        end = motionEnd + (index < steps.length - 1 ? 650 : 0);
        frames.push({ step, from, to, start, motionEnd, end, duration });
        from = to;
      }
      return { frames, end, extent, error };
    }, [isSequence, sequence, motion, points, pointError, reduced]);

    function seek(value) {
      position.current = value;
      setElapsed(value);
    }

    useEffect(() => {
      if (plan.error || !playing || !plan.end) return;
      let animation;
      let previousTime;
      const animate = timestamp => {
        const delta = previousTime === undefined ? 0 : Math.min(60, timestamp - previousTime);
        previousTime = timestamp;
        const next = Math.min(plan.end, position.current + delta * speeds[speed]);
        seek(next);
        if (next < plan.end) animation = requestAnimationFrame(animate);
        else setPlaying(false);
      };
      animation = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(animation);
    }, [playing, plan, speed]);

    function reset() {
      setPlaying(false);
      seek(0);
    }
    const onPointsChange = next => { reset(); setRawPoints(next); };
    const onMotionChange = next => { reset(); setMotion(next); };
    const onSequenceChange = next => { reset(); setSequence(next); };

    const frames = plan.error ? [] : plan.frames;
    const available = frames.length > 0;
    const atEnd = available && elapsed >= plan.end;
    const graphIndex = available ? Math.max(0, frames.findLastIndex((frame, index) => index === 0 || elapsed > frame.start)) : 0;
    const frame = frames[graphIndex] || { step: { kind: isSequence ? 'translation' : mode, center: { label: 'O', x: 0, y: 0 } }, from: points, to: points };
    const progress = !available ? 0 : reduced ? Number(elapsed >= frame.motionEnd) : Math.max(0, Math.min(1, (elapsed - frame.start) / frame.duration));
    const milestones = frames.map(frame => frame.motionEnd);
    const previous = [0, ...milestones].findLast(value => value < elapsed - .01);
    const next = milestones.find(value => value > elapsed + .01);

    function toggle() {
      if (!available) return;
      if (playing) { setPlaying(false); return; }
      if (atEnd) seek(0);
      if (reduced && frames.length === 1) { seek(plan.end); return; }
      setPlaying(true);
    }
    function stepTo(moment) {
      setPlaying(false);
      seek(moment);
    }

    const stageLabel = isSequence ? `Step ${graphIndex + 1} of ${sequence.length} · ${transformKinds[frame.step.kind]}` : modes[mode];
    const graphAngle = (frame.step.angle ?? 0) * 180 / Math.PI;
    return h('div', { className: 'app-shell geo-shell' }, h(Header, { onHome: () => go(''), showBack: true }),
      h('main', { className: 'geo-studio' },
        h('div', { className: 'geo-view-heading' }, h('h1', null, modes[mode]),
          h('nav', { className: 'geo-switch', 'aria-label': 'Transformation tools' }, Object.entries(modes).map(([kind, name]) =>
            h(Button, { key: kind, 'aria-current': mode === kind ? 'page' : undefined, onClick: () => go(kind) }, name)))),
        h('div', { className: 'geo-workspace' },
          h('form', { id: 'geo-controls', className: 'geo-controls geo-form', onSubmit: event => { event.preventDefault(); toggle(); } },
            h(PointFields, { points: rawPoints, onChange: onPointsChange }),
            isSequence ? h(SequenceFields, { steps: sequence, openId, setOpenId, setSteps: onSequenceChange, nextId }) :
              h('section', { className: 'geo-section' }, h('h2', null, 'Transformation'), h(MotionFields, { value: motion, onChange: onMotionChange })),
            h('p', { className: 'geo-message', role: 'status' }, plan.error)),
          h('div', { className: 'geo-visual' },
            h('section', { className: 'geo-graph-wrap', 'aria-label': 'Coordinate plane' },
              isSequence && h('div', { className: 'geo-timeline', role: 'status' }, available ? stageLabel : 'Sequence preview'),
              h('div', { className: 'geo-playing' },
                h('div', { className: 'geo-transport' },
                  h(Button, { type: 'submit', form: 'geo-controls', styleName: 'geo-primary', disabled: !available }, playing ? 'Pause' : atEnd ? 'Replay' : elapsed > 0 ? 'Resume' : 'Play'),
                  h(Button, { styleName: 'geo-quiet', onClick: reset, disabled: !available || (!playing && elapsed === 0) }, 'Restart'),
                  isSequence && h(Button, { styleName: 'geo-quiet', onClick: () => stepTo(previous), disabled: previous === undefined }, 'Previous step'),
                  isSequence && h(Button, { styleName: 'geo-quiet', onClick: () => stepTo(next), disabled: next === undefined }, 'Next step')),
                !reduced && h('div', { className: 'geo-speed' }, h(SelectField, { label: 'Speed', value: speed, setValue: setSpeed,
                  options: { Slow: 'Slow', Standard: 'Standard', Fast: 'Fast' } }))),
              h(Graph, { mode: frame.step.kind, points: frame.from, targets: frame.to, center: frame.step.center, angle: graphAngle,
                standardRotation: frame.step.standardRotation, reflection: frame.step.reflection, progress, playing,
                extent: plan.extent, showControls: false, sourceSuffix: isSequence ? superscript(graphIndex) : '',
                targetSuffix: isSequence ? superscript(graphIndex + 1) : '′',
                sourceLegend: graphIndex > 0 ? `After step ${graphIndex}` : 'Original',
                targetLegend: isSequence ? `After step ${graphIndex + 1}` : 'Image' })),
            frame.from.length > 0 && h(CoordinateTable, { frame, isSequence, hasImage: progress >= 1, graphIndex })))),
      h(Footer));
  }

  return function Studio() {
    const [page, setPage] = useState(readPage);
    const [points, setPoints] = useState(() => normalPoints.map(point => ({ ...point })));
    const [sequencePoints, setSequencePoints] = useState(() => sampleFigure.map(point => ({ ...point })));
    const [motions, setMotions] = useState(() => Object.fromEntries(Object.keys(transformKinds).map(kind => [kind, makeStep(kind)])));
    const [sequence, setSequence] = useState(() => [{ ...makeStep('translation'), id: 1 }, { ...makeStep('rotation'), id: 2 }]);
    const [speed, setSpeed] = useState('Standard');
    const nextId = useRef(3);
    function go(kind) {
      if (page === kind) return;
      window.location.hash = kind;
      setPage(kind);
      window.scrollTo(0, 0);
    }
    useEffect(() => {
      const update = () => setPage(readPage());
      window.addEventListener('hashchange', update);
      return () => window.removeEventListener('hashchange', update);
    }, []);
    if (page === 'summary') return h(Summary, { onHome: () => go('') });
    if (page === 'problems') return h(Problems, { onHome: () => go('') });
    if (!page) return h(Home, { go });
    return h(Workspace, { key: page, mode: page, go, rawPoints: page === 'sequence' ? sequencePoints : points,
      setRawPoints: page === 'sequence' ? setSequencePoints : setPoints, motion: motions[page],
      setMotion: next => setMotions({ ...motions, [page]: next }), sequence, setSequence, nextId, speed, setSpeed });
  };
}
