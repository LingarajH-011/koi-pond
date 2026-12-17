import { useEffect, useRef, useState } from 'react';
import { Pond } from '../engine/Pond.js';
import { IMAGES } from '../assets/images.js';
import { PILLS, SITE, UI } from '../config.js';

export default function PondCanvas({ active, onPill, onPond }) {
  const canvas = useRef(null);
  const pillEls = useRef([]);
  const pond = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const p = new Pond({
      canvas: canvas.current,
      images: IMAGES,
      pills: UI.showPills ? PILLS.map((pill, i) => ({ el: pillEls.current[i], fish: pill.fish, offset: pill.offset })) : [],
    });
    pond.current = p;
    onPond?.(p);
    if (import.meta.env.DEV || location.search.includes('debug')) window.__pond = p;   // handy in the console
    p.init().then(() => !p.destroyed && setReady(true));
    return () => p.destroy();
  }, []);

  useEffect(() => { pond.current?.setActive(active); }, [active]);

  return (
    <div className={'pond' + (active ? '' : ' hidden')}>
      <canvas ref={canvas} className="pond-canvas" />
      {UI.showTitle && (
        <div className="hero">
          <h1>Hi, i’m <i>{SITE.name}</i></h1>
          {SITE.subtitle && <p>{SITE.subtitle}</p>}
        </div>
      )}
      {UI.showPills && PILLS.map((pill, i) => (
        <div key={pill.label} className="pill" ref={(el) => (pillEls.current[i] = el)} onClick={() => onPill(pill)}>
          {pill.label} ↗
        </div>
      ))}
      <div className={'loading' + (ready ? ' done' : '')} />
    </div>
  );
}
