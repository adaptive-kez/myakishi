import {
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Mesh,
  CanvasTexture,
  PlaneGeometry,
  MeshBasicMaterial,
  GLTFLoader,
} from './three.min.js';
import { dress } from './fabric.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const mix = (a, b, p) => a + (b - a) * p;
const wave = (x, a, b) => {
  if (x <= a || x >= b) return 0;
  const s = Math.sin((Math.PI * (x - a)) / (b - a));
  return s * s * (2 - s);
};
const { sin, cos } = Math;
function place(el, x, y) {
  el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
}

function shadowMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(53,27,12,.33)');
  g.addColorStop(0.38, 'rgba(68,34,10,.15)');
  g.addColorStop(1, 'rgba(68,34,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

function puppet(root, sign, shadowTexture) {
  const fox = sign === 1;
  const part = (name) => root.getObjectByName(name);
  const body = part('Body'),
    head = part('Head');
  const paw = part(fox ? 'PawR' : 'PawL');
  const contact = paw.position.clone();
  const joints = ['L', 'R'].map((id, i) => ({
    ear: part('Ear' + id),
    arm: part('Arm' + id),
    foot: part('Foot' + id),
    earRest: part('Ear' + id).rotation.z,
    start: part('Arm' + id).position.clone(),
    armRest: part('Arm' + id).rotation.z,
    side: i === 0 ? -1 : 1,
  }));
  const fur = dress(root);
  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: shadowTexture,
    }),
  );
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plush-play';
  button.setAttribute('aria-label', fox ? 'Поиграть с лисёнком' : 'Поиграть с капибарой');
  const height = fox ? 242 : 186;
  let look = 0,
    density = -1,
    previousBox = null,
    tapAt = -3;
  function act({
    x,
    floor,
    scale,
    spread = 0,
    hitWidth,
    phase,
    receive,
    owner,
    t,
    delta,
    detail,
    travel,
    tilt,
    finale,
  }) {
    const idle = t * (fox ? 2.35 : 1.94) + (fox ? 0 : 1.24);
    const ready = owner ? wave(phase, -0.45, 0) : 0;
    const tap = wave(t - tapAt, 0, 0.39);
    const cast = owner ? wave(phase, -0.2, 0.43) : 0;
    const reach = wave(receive, -0.44, 0.18);
    const catchIt = wave(receive, -0.05, 0.33);
    const happy = wave(receive, 0.15, 0.77);
    const reply = wave(receive, 0.47, 1.46);
    const arc = wave(travel, 0, 1);
    const engaged = owner ? ready + cast : reach + catchIt;
    const shy = 0.5 + 0.5 * sin(0.86 * t + (fox ? 0 : 1.8));
    const grip = finale?.grip ?? 0;
    const celebrate = finale ? finale.hover : button.matches(':hover,:focus-visible');
    look = mix(look, celebrate ? 1 : 0, 1 - Math.exp(-delta * 5.25));
    const lift = cast * 10 + happy * 15 + 4 * arc + look * 4 * (1 - grip) + 7 * tap;
    const squash = 1 + 0.013 * sin(idle) - 0.072 * ready - 0.082 * catchIt + 0.046 * happy;
    const leap = 4 * spread * (1 - spread);
    root.scale.setScalar(scale);
    root.position.set(x, -floor + lift * scale, 0);
    body.scale.set(1 / Math.sqrt(squash), squash, 1);
    body.position.y = (fox ? 62 : 58) * squash;
    body.rotation.set(
      -0.025 * ready,
      sign * (0.06 + 0.086 * shy + 0.11 * engaged + 0.07 * arc),
      sign *
        (0.03 * sin(idle) -
          0.058 * cast +
          0.078 * ready +
          0.06 * catchIt -
          tilt * 0.06 +
          leap * 0.13),
    );
    head.rotation.set(
      -0.04 - 0.04 * sin(idle + 0.52) - 0.16 * arc + 0.1 * catchIt,
      sign * (0.001 + 0.042 * shy + 0.21 * arc - 0.2 * look),
      sign *
        (-0.039 +
          0.063 * sin(idle * 0.66) +
          0.07 * ready -
          0.1 * happy +
          0.127 * look +
          0.11 * tap),
    );
    if (finale) {
      body.rotation.y = sign * (0.075 + 0.016 * sin(idle));
      body.rotation.z = -sign * (0.015 + 0.007 * sin(idle));
      head.rotation.y = sign * (0.035 + 0.032 * sin(idle * 0.56));
      head.rotation.z = sign * (-0.055 + 0.037 * sin(idle * 0.66) - 0.079 * look);
      head.rotation.x = -0.035 - 0.016 * sin(idle) + 0.08 * (1 - grip);
    }
    for (const { arm, ear, foot, armRest, earRest, side, start } of joints) {
      const inner = side === sign;
      const high = inner
        ? Math.min(1.08, cast + reach + 0.16 * look)
        : Math.min(1, reply * (0.76 + 0.21 * sin(phase * 18)) + 0.7 * look + 0.34 * tap);
      arm.position.copy(start);
      arm.rotation.y = 0;
      arm.rotation.z =
        armRest + side * ((fox ? 1.32 : 2.45) * high - 0.23 * ready + 0.06 * sin(idle + side));
      arm.rotation.x = -0.14 - 0.36 * high + 0.08 * cos(idle - 0.5);
      if (inner && grip) {
        // Rest the inside paw on the front of the cushion and tuck its root into the shoulder.
        arm.rotation.z = mix(arm.rotation.z, side * (fox ? 1.46 : 1.28), grip);
        arm.rotation.y = -side * (fox ? 0.78 : 0.26) * grip;
        arm.rotation.x = -0.29;
        arm.position.x += side * (fox ? 1 : 23) * grip;
        arm.position.z += (fox ? 11 : 12) * grip;
        if (!fox) arm.position.y += 12 * grip;
      }
      ear.rotation.z =
        earRest +
        side *
          (0.05 * sin(idle + side) +
            0.18 * (cast + happy) +
            0.15 * wave(phase, 0.6, 1) * sin(t * 19));
      ear.rotation.x = 0.09 * sin(idle + side) - 0.18 * ready;
      if (foot) foot.rotation.x = side * (0.08 * sin(idle) + 0.26 * happy + 0.18 * tilt);
    }
    const fullness = finale ? finale.arrive : 1 - spread;
    const amount = detail * fullness * fullness;
    if (amount !== density) {
      density = amount;
      for (const hairs of fur) {
        const geometry = hairs.geometry;
        const strands = Math.round((density * geometry.attributes.position.count) / 3);
        geometry.setDrawRange(0, strands * 3);
        hairs.visible = strands > 0;
      }
    }
    const width = (fox ? 166 : 130) * scale;
    shadow.visible = fullness > 0;
    shadow.position.set(x + scale * 4, -floor - 1, -95 * scale);
    shadow.scale.set(width, 22 * scale, 1);
    shadow.material.opacity = fullness * (1 - lift * 0.024);
    if (button.hidden !== !!finale) button.hidden = !!finale;
    if (finale) return;
    const bw = mix(width, hitWidth ?? width, spread);
    const bh = Math.max(44 * spread, height * scale);
    const resized = !previousBox || previousBox.w !== bw || previousBox.h !== bh;
    if (resized) {
      button.style.pointerEvents = leap > 0 ? 'none' : '';
      button.style.width = bw + 'px';
      button.style.height = bh + 'px';
    }
    if (resized || previousBox.x !== x || previousBox.y !== floor) {
      place(button, x - bw / 2, floor - (bh + height * scale) / 2);
      previousBox = { x, y: floor, w: bw, h: bh };
    }
  }
  return {
    act,
    height,
    button,
    shadow,
    root,
    handPosition() {
      // The paws have different lengths and pivots. Follow the raised tip through the catch.
      return paw.localToWorld(contact.set(0, fox ? -18 : -7, 0));
    },
    react(time) {
      tapAt = time;
    },
  };
}

export async function start(motion) {
  const finaleSlot = document.querySelector('.together');
  const visit = finaleSlot.querySelector('.visit');
  const photo = document.querySelector('.hero>img');
  const video = document.querySelector('video');
  const blocks = [...document.querySelectorAll('section>div')];
  const canvas = document.createElement('canvas');
  canvas.id = 'plush-stage';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  const loader = new GLTFLoader();
  const [fox, capy, heart] = await Promise.all(
    ['fox', 'capybara', 'heart'].map(
      async (id) => (await loader.loadAsync(new URL(id + '.glb', import.meta.url).href)).scene,
    ),
  );
  const scene = new Scene(),
    camera = new OrthographicCamera(0, 1, 0, -1, 1, 2500);
  camera.position.z = 1200;
  const shadow = shadowMap();
  const pair = [puppet(fox, 1, shadow)];
  // Give pending input a turn between the two mesh preparations.
  if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
  else await new Promise((resolve) => setTimeout(resolve, 0));
  pair.push(puppet(capy, -1, shadow));
  dress(heart);
  for (const p of pair) scene.add(p.root, p.shadow);
  scene.add(heart);
  let next = 0,
    source = 0,
    queued = null,
    flight = null,
    clock = 0,
    last = 0,
    lastTick = 0,
    idleDue = 0,
    activeUntil = 0,
    pressure = 0,
    detail = 1,
    raf = 0,
    prevScroll = scrollY,
    tilt = 0;
  let mode = '',
    toSides = false,
    progress = 0,
    direction = 0,
    heroScroll = 0,
    canGather = false,
    viewport,
    dirty = true,
    dirtyRatio = true,
    lost = false,
    entered = 0;
  const refresh = () => {
    dirty = true;
  };
  const observer = new ResizeObserver(refresh);
  for (const el of [photo, finaleSlot, ...blocks]) observer.observe(el);
  window.addEventListener('resize', refresh);
  window.addEventListener('pageshow', refresh);

  function measure() {
    const r = photo.getBoundingClientRect();
    const w = document.documentElement.clientWidth,
      h = innerHeight;
    const margins = blocks[1].getBoundingClientRect().left;
    const size = Math.min(150, margins * 1.12, h * 0.158);
    const inset = Math.min(margins / 2, size * 0.48);
    const sides = {
      size,
      inset,
      x: [inset, w - inset],
      scale: [size / pair[0].height, (size * 0.84) / pair[1].height],
      hitWidth: Math.min(2 * inset, 120),
      heart: Math.max(12, Math.min(19, margins * 0.28)),
      arc: Math.max(0, Math.min(96, w * 0.17, h / 2 - 96)),
    };
    const box = finaleSlot.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio);
    dirtyRatio = viewport?.ratio !== ratio;
    viewport = {
      finale: { width: box.width, top: box.top + scrollY, height: box.height, left: box.left },
      w,
      h,
      sides,
      ratio,
      photo: { left: r.left, top: r.top + scrollY, width: r.width, height: r.height },
    };
    dirty = false;
  }

  function setStage(width, height, left, top) {
    // Resize once per stage. A moving camera follows the toys inside that band.
    if (camera.right !== width || camera.bottom !== -height || dirtyRatio) {
      const ratio = Math.min(viewport.ratio, Math.max(1, Math.sqrt(2200000 / (width * height))));
      renderer.setDrawingBufferSize(width, height, pressure > 0.72 ? Math.min(ratio, 1) : ratio);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      dirtyRatio = false;
      camera.right = width;
      camera.bottom = -height;
      camera.updateProjectionMatrix();
    }
    left = Math.round(left);
    top = Math.round(top);
    if (camera.position.x !== left || camera.position.y !== -top) {
      place(canvas, left, top);
      camera.position.x = left;
      camera.position.y = -top;
    }
  }

  function gather({ w, h, sides, finale: box }, scroll) {
    const top = box.top - scroll;
    const size = box.width;
    const center = box.left + size / 2;
    // Descend along the margins before moving in, so the toys miss the title.
    const descent = smooth((clock - entered) / 0.4);
    // On a slow scroll, wait at the edges until both paws and the link fit.
    const delay = 0.22;
    if (h - top >= box.height * 0.76) canGather = true;
    if (!canGather) entered = Math.max(entered, clock - delay - 0.24);
    const elapsed = Math.max(0, clock - entered - delay);
    const arrive = smooth(elapsed / 0.81);
    const grip = smooth((elapsed - 0.32) / 0.48);
    const pop = smooth((elapsed - 0.39) / 0.46);
    const bounce = wave(elapsed, 0.65, 1.08);
    const hover = visit.matches(':hover,:focus-visible');
    const up = size * (0.032 * wave(elapsed, 0, 0.81) + 0.006 * bounce);
    const initialFloor = (h + sides.size) / 2;
    const landing = top + size * 0.366;
    const floor = mix(initialFloor, mix(Math.min(landing, h - 12), landing, grip), descent) - up;
    const height = mix(sides.size, 0.35 * size, arrive);
    const distance = mix(w / 2 - sides.inset, 0.25 * size, arrive);
    const band = Math.min(h, Math.ceil(Math.max(252, box.height + size * 0.16)));
    const targetTop = top - (band - box.height) / 2;
    setStage(w, band, 0, mix((h - band) / 2, targetTop, descent));
    const holding = elapsed >= 0.79;
    if (holding !== document.body.classList.contains('plush-holding')) {
      document.body.classList.toggle('plush-arriving', !holding);
      document.body.classList.toggle('plush-holding', holding);
    }
    return {
      x: [center - distance, center + distance],
      scale: [height / pair[0].height, (height * mix(0.84, 0.845, arrive)) / pair[1].height],
      feet: [floor, floor - sides.size * 0.08 * (1 - descent)],
      finale: { arrive, grip, hover, center, size, pop, bounce, middle: top + 0.211 * size },
    };
  }

  function layout(delta) {
    const { w, h, sides, photo: r } = viewport;
    const scroll = scrollY;
    const speed = (scroll - prevScroll) / Math.max(delta, 0.001);
    prevScroll = scroll;
    tilt = mix(tilt, Math.max(-1, Math.min(1, speed / 720)), 1 - Math.exp(-delta * 9));
    const reveal = h - (viewport.finale.top - scroll);
    const atEnd = reveal >= viewport.finale.height * (mode === 'together' ? 0.09 : 0.28);
    const newMode = atEnd ? 'together' : 'play';

    // Wait until the pair is in view, including on phones where it sits below the title.
    // A small dead band prevents trackpad jitter from reversing a takeoff.
    const departure = Math.max(r.height * 0.18, r.top + r.height * 0.49 - h * 0.38);
    const anchor = Math.min(scroll, departure);
    toSides = scroll >= departure - (mode && toSides ? Math.min(32, departure * 0.35) : 0);
    if (mode !== newMode) {
      heroScroll = anchor;
      progress = mode === 'together' || toSides ? 1 : 0;
      entered = clock;
      canGather = false;
      mode = newMode;
      flight = null;
      queued = null;
      next = clock + 0.88;
      document.body.classList.remove('plush-arriving', 'plush-holding');
      if (atEnd) document.body.classList.add('plush-arriving');
    }
    if (atEnd) return gather(viewport, scroll);

    // Keep the same pair and any airborne heart alive. A flick or an anchor link
    // can skip the whole header, so advance the journey on the animation clock.
    const step = delta * h * 1.15;
    heroScroll += Math.max(-step, Math.min(step, anchor - heroScroll));
    const target = toSides ? 1 : -1;
    direction =
      progress === 0 || progress === 1 ? target : mix(direction, target, 1 - Math.exp(-delta * 18));
    progress = clamp(progress + (direction * delta) / 0.84);
    const spread = smooth(progress);
    const shrink = 1 - (1 - spread) ** 2;
    const factor = r.height / 306;
    const top = r.top - heroScroll;
    const floor = top + r.height * 0.886;
    const lift = Math.min(h * 0.075, r.height * 0.16) * 4 * spread * (1 - spread);
    const scale = [factor, factor * 0.976].map((s, i) => mix(s, sides.scale[i], shrink));
    if (spread === 1) {
      const stageHeight = Math.ceil(Math.max(sides.size * 1.6 + 80, 252));
      setStage(w, stageHeight, 0, (h - stageHeight) / 2);
    } else if (spread === 0) {
      setStage(Math.ceil(r.width + 44), Math.ceil(r.height + 44), r.left - 22, top - 22);
    } else {
      const band = Math.min(h, Math.ceil(Math.max(252, r.height + 44, sides.size * 1.6 + 80)));
      const origin = top + (r.height - band) / 2;
      setStage(w, band, 0, mix(origin, (h - band) / 2, shrink) - lift);
    }
    return {
      spread,
      scale,
      hitWidth: sides.hitWidth,
      x: [0.288, 0.756].map((u, i) => mix(r.left + r.width * u, sides.x[i], spread)),
      feet: pair.map((p, i) => mix(floor, (h + p.height * sides.scale[i]) / 2, shrink) - lift),
      arc: mix(r.height * 0.37, sides.arc, shrink),
      heart: mix(factor * 20, sides.heart, shrink),
    };
  }

  function frame(now) {
    // A pending frame may see a media change before its change event is dispatched.
    if (lost || motion.matches || document.hidden || !video.paused) {
      syncPlayback();
      return;
    }
    const dt = last ? (now - last) / 1000 : 1 / 60;
    // Assess actual vsync intervals, never the gaps left by our own idle limiter.
    const interval = lastTick ? now - lastTick : 0;
    lastTick = now;
    const scrolling = prevScroll !== scrollY;
    const busy =
      dirty ||
      scrolling ||
      (progress > 0 && progress < 1) ||
      clock < activeUntil ||
      (flight && clock < flight.release + flight.duration + 1.46) ||
      (mode === 'together' && clock - entered < (canGather ? 1.32 : 0.46));
    const belowFold =
      !dirty &&
      !scrolling &&
      mode === 'play' &&
      progress === 0 &&
      !toSides &&
      heroScroll === scrollY &&
      viewport.photo.top - heroScroll - 22 >= viewport.h;
    if (belowFold || (!busy && now + 1 < idleDue)) {
      if (belowFold) last = now;
      raf = requestAnimationFrame(frame);
      return;
    }
    idleDue = busy ? 0 : (idleDue && now - idleDue < 33 ? idleDue : now) + 1000 / 30;
    const delta = Math.min(dt, 0.08);
    if (busy && interval > 0 && interval < 250) {
      pressure = clamp(pressure + (interval > 24 ? delta * 2.5 : -delta * 0.8));
    }
    // Shed microscopic fibres first. Preserve the stitched faces, paws and silhouettes.
    const desired = 1 - 0.84 * smooth((pressure - 0.28) / 0.64);
    detail = mix(detail, desired, 1 - Math.exp(-delta * 9));
    if (Math.abs(desired - detail) < 0.001) detail = desired;
    last = now;
    clock += delta;
    if (dirty) measure();
    const g = layout(delta);
    const { x, scale, feet, arc, spread, finale } = g;
    if (!finale && !flight && clock >= next) {
      if (queued !== null) {
        source = queued;
        queued = null;
      }
      flight = {
        release: clock + 0.48,
        duration: mix(0.92, Math.min(1.45, 0.53 + viewport.w / 1450), spread),
      };
      idleDue = 0;
    }
    const phase = flight ? clock - flight.release : -5;
    const receive = phase - (flight?.duration ?? 1);
    const travel = flight ? clamp(phase / flight.duration) : 0;
    pair.forEach(({ act }, i) =>
      act({
        x: x[i],
        scale: scale[i],
        floor: feet[i],
        spread,
        hitWidth: g.hitWidth,
        finale,
        phase: source === i ? phase : receive,
        receive: source === i ? -5 : receive,
        owner: source === i,
        travel,
        t: clock,
        delta,
        detail,
        tilt,
      }),
    );
    heart.visible = !!flight && phase > -0.18 && receive < 0.23;
    if (finale) {
      const { center, middle, size, pop, bounce } = finale;
      heart.visible = pop > 0;
      heart.position.set(center, -middle - size * 0.009 * bounce, 0.012 * size);
      heart.rotation.set(0, 0, -0.17 * (1 - pop));
      heart.scale.setScalar(size * 0.241 * pop * (1 + 0.042 * bounce));
      heart.scale.y *= 0.9;
    } else if (heart.visible) {
      const reveal = smooth((phase + 0.18) / 0.18) * smooth(1 - receive / 0.23);
      const a = pair[0].handPosition();
      const b = pair[1].handPosition();
      const f = source === 0 ? travel : 1 - travel;
      const parabola = 4 * travel * (1 - travel);
      heart.position.set(mix(a.x, b.x, f), mix(a.y, b.y, f) + parabola * arc, 200);
      heart.rotation.set(0.14, Math.sin(f * 6.28) * 0.58, 0.35 * (1 - 2 * f));
      heart.scale.setScalar(g.heart * reveal * (1 + 0.17 * parabola));
    }
    if (receive > 1.5 || (queued !== null && receive > 0.42)) {
      source = queued ?? 1 - source;
      flight = null;
      next = clock + (queued !== null ? 0 : 2.2);
      queued = null;
    }
    renderer.render(scene, camera);
    if (!document.body.classList.contains('plush-ready')) {
      document.body.classList.add('plush-ready');
    }
    raf = requestAnimationFrame(frame);
  }

  function syncPlayback() {
    cancelAnimationFrame(raf);
    const disabled = motion.matches || lost || !video.paused;
    if (disabled) {
      document.body.classList.remove('plush-ready', 'plush-arriving', 'plush-holding');
      mode = '';
    }
    canvas.hidden = disabled;
    if (disabled) pair.forEach((p) => (p.button.hidden = true));
    if (!disabled && !document.hidden) {
      dirty = true;
      last = lastTick = idleDue = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  const wake = () => {
    activeUntil = clock + 0.55;
  };
  for (const target of [visit, ...pair.map((p) => p.button)]) {
    for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
      target.addEventListener(event, wake);
    }
  }
  for (const [i, p] of pair.entries()) {
    p.button.addEventListener('click', () => {
      wake();
      p.react(clock);
      if (flight) queued = i;
      else {
        source = i;
        next = clock;
      }
    });
    p.button.hidden = true;
    document.body.append(p.button);
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    syncPlayback();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    syncPlayback();
  });
  document.body.append(canvas);
  document.addEventListener('visibilitychange', syncPlayback);
  motion.addEventListener('change', syncPlayback);
  video.addEventListener('play', syncPlayback);
  video.addEventListener('pause', syncPlayback);
  syncPlayback();
}
