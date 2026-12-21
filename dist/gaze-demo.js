(() => {
  const scenes = window.FOVEANAV_SCENES;
  const paths = window.FOVEANAV_PATHS;
  const currentPaths = window.FOVEANAV_CURRENT;
  const byId = id => document.getElementById(id);
  const frame = byId('gaze-input');
  const photo = byId('gaze-photo');
  const surface = byId('gaze-surface');
  const ctx = surface.getContext('2d');
  const reset = byId('gaze-reset');
  const overlay = byId('gaze-overlay');
  const caption = byId('gaze-caption');
  const replay = byId('gaze-replay-video');
  const film = byId('gaze-film');
  const mediaFrame = document.createElement('canvas');
  const width = mediaFrame.width = surface.width;
  const height = mediaFrame.height = surface.height;
  const pixels = mediaFrame.getContext('2d', {willReadFrequently: true});
  const output = ctx.createImageData(width, height);
  const columns = 20, rows = 15, margin = 3;
  const weights = new Float32Array(columns * rows);
  const aboveThreshold = new Uint8Array(width);
  let scene, gx, gy, exploring, original, surround, patchSurround;
  const viewButtons = [...document.querySelectorAll('[data-gaze-view]')];
  const historyButtons = [...document.querySelectorAll('[data-gaze-history]')];
  let currentOnly = false;
  const viewGuide = byId('gaze-view-guide');
  const maps = window.FOVEANAV_MODEL_MAPS;
  const trace = window.FOVEANAV_TOKEN_FILM;
  const trialHeading = byId('gaze-trial');
  const momentCue = byId('gaze-moment-cue');
  const bytes = encoded => Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const centers = bytes(trace.centers), tokenColors = bytes(trace.pca);
  const filmWeights = new DataView(bytes(trace.prior).buffer);
  const filmAttention = new DataView(bytes(trace.attention).buffer);
  let filmIndex = -1, videoCallback = null;
  const attention = new Map();
  let view = 'patch', pendingFilm = null;

  // Linear interpolation between centers of the 16-pixel patches.
  function interpolationAxis(size, count) {
    return Array.from({length: size}, (_, i) => {
      const p = Math.min(count - 1, Math.max(0, (i + 0.5) / 16 - 0.5));
      const low = Math.floor(p);
      return [low, Math.min(low + 1, count - 1), p - low];
    });
  }
  const xs = interpolationAxis(width, columns), ys = interpolationAxis(height, rows);

  function preparePhoto() {
    if (!photo.naturalWidth || !scene || !photo.currentSrc.endsWith('/' + scene.src)) return;
    pixels.filter = 'none';
    pixels.drawImage(photo, 0, 0, width, height);
    original = pixels.getImageData(0, 0, width, height).data;
    pixels.filter = 'blur(2px)';
    pixels.drawImage(photo, 0, 0, width, height);
    surround = pixels.getImageData(0, 0, width, height).data;
    patchSurround = new Uint8ClampedArray(surround.length);
    for (let i = 0; i < surround.length; i += 4) {
      const base = .29 * (.2126 * original[i] + .7152 * original[i+1] + .0722 * original[i+2]);
      patchSurround[i] = base + 4;
      patchSurround[i+1] = base + 9;
      patchSurround[i+2] = base + 12;
      const luma = .55 * (.2126 * surround[i] + .7152 * surround[i + 1] + .0722 * surround[i + 2]);
      surround[i] = luma + .45 * 18;
      surround[i + 1] = luma + .45 * 37;
      surround[i + 2] = luma + .45 * 48;
    }
    paintWeights();
  }
  photo.addEventListener('load', preparePhoto);

  function paintWeights() {
    surface.hidden = !original || !overlay.checked;
    frame.classList.toggle('show-grid', !surface.hidden && view === 'patch');
    for (let i = 0; i < weights.length; i++) {
      const dx = i % columns - gx, dy = Math.floor(i / columns) - gy;
      const gaussian = Math.exp(-(dx * dx + dy * dy) / 8);
      weights[i] = currentOnly ? gaussian : .7 * scene.previousPrior[i] + .3 * gaussian;
    }
    if (surface.hidden) return;
    const rgba = output.data;
    const discrete = view === 'patch';
    const background = discrete ? patchSurround : surround;
    for (let y = 0; y < height; y++) {
      const [top, bottom, ty] = ys[y];
      let leftSide = 0;
      for (let x = 0; x < width; x++) {
        let w = weights[(y >> 4) * columns + (x >> 4)];
        if (!discrete) {
          const [left, right, tx] = xs[x];
          const a = weights[top * columns + left] * (1 - tx) + weights[top * columns + right] * tx;
          const b = weights[bottom * columns + left] * (1 - tx) + weights[bottom * columns + right] * tx;
          w = a * (1 - ty) + b * ty;
        }
        const mix = Math.min(1, 1.8 * w);
        const i = 4 * (y * width + x);
        const side = Number(w >= .17);
        if (!discrete && ((x && side !== leftSide) || (y && side !== aboveThreshold[x]))) {
          rgba[i] = 255; rgba[i + 1] = 215; rgba[i + 2] = 120;
        } else {
          for (let k = i; k < i + 3; k++) rgba[k] = background[k] + mix * (original[k] - background[k]);
        }
        rgba[i + 3] = 255;
        leftSide = aboveThreshold[x] = side;
      }
    }
    ctx.putImageData(output, 0, 0);
  }
  function toPlot([forward, left]) { return [110 - 215 * left, 166 - 215 * forward]; }
  function route(points) { return 'M110 166 ' + points.map(p => 'L' + toPlot(p).join(' ')).join(' '); }
  function paintMap(id, rgb) {
    const target = byId(id).getContext('2d');
    const bitmap = target.createImageData(columns, rows);
    for (let i = 0; i < columns * rows; i++) {
      bitmap.data.set(rgb(i), i * 4);
      bitmap.data[i * 4 + 3] = 255;
    }
    target.putImageData(bitmap, 0, 0);
  }
  // One fixed transfer function per quantity across all gaze locations and scenes.
  function shade(value, ceiling) {
    const t = Math.sqrt(Math.min(1, Math.max(0, value / ceiling)));
    return [15 + 214 * t, 39 + 209 * t, 57 + 195 * t];
  }
  function markMove(previous, x, y, recorded) {
    const move = byId('token-move');
    for (const id of ['token-choice', 'token-feature-choice']) {
      byId(id).setAttribute('x', 16 * x);
      byId(id).setAttribute('y', 16 * y);
    }
    // The connecting segment denotes a recorded action only.
    const moved = previous && (previous[0] !== x || previous[1] !== y);
    move.style.visibility = moved ? 'visible' : 'hidden';
    if (!moved) return;
    const px = 16 * previous[0] + 8, py = 16 * previous[1] + 8;
    const line = move.querySelector('line'), dot = move.querySelector('circle');
    line.style.display = recorded ? '' : 'none';
    line.setAttribute('x1', px); line.setAttribute('y1', py);
    line.setAttribute('x2', 16*x+8); line.setAttribute('y2', 16*y+8);
    dot.setAttribute('cx', px); dot.setAttribute('cy', py);
  }
  function drawWeights(priorAt, attentionAt) {
    paintMap('token-prior', i => shade(priorAt(i), 1));
    paintMap('token-attention', i => shade(attentionAt(i), .20));
  }
  function drawModelMaps(choice) {
    const map = currentOnly ? currentPaths[scene.frame] : maps[scene.frame];
    if (!attention.has(map))
      attention.set(map, new DataView(bytes(map.attention).buffer));
    if (byId('token-embeddings').dataset.frame !== String(scene.frame)) {
      paintMap('token-embeddings', i => maps[scene.frame].pca.slice(i * 3, i * 3 + 3));
      byId('token-embeddings').dataset.frame = scene.frame;
    }
    const measured = attention.get(map);
    drawWeights(i => weights[i], i => measured.getUint16(2 * (choice * 300 + i), true) / 65535);
    markMove(scene.previousCenter, gx, gy, !exploring);
  }
  function showTrialAt(index) {
    const segment = trace.segments.findLast(part => part.start <= index);
    const title = segment.label + ' trial';
    if (trialHeading.textContent !== title) trialHeading.textContent = title;
    return segment;
  }
  function syncFilm(time) {
    if (replay.hidden || pendingFilm) return;
    const index = Math.min(trace.count - 1, Math.floor(time * trace.fps + .0001));
    if (filmIndex === index) return;
    filmIndex = index;
    const segment = showTrialAt(index);
    const offset = index * columns * rows;
    paintMap('token-embeddings', i => tokenColors.subarray(3*(offset+i), 3*(offset+i)+3));
    byId('token-embeddings').dataset.frame = segment.first + index - segment.start;
    drawWeights(i => filmWeights.getUint16(2*(offset+i), true) / 65535,
                i => filmAttention.getUint16(2*(offset+i), true) / 65535);
    const xy = index * 2;
    markMove(index > segment.start ? centers.subarray(xy-2,xy) : null, centers[xy], centers[xy+1], true);
  }
  function followFrame(_, metadata) {
    syncFilm(metadata.mediaTime);
    videoCallback = replay.requestVideoFrameCallback(followFrame);
  }
  replay.addEventListener('play', () => {
    if (replay.requestVideoFrameCallback && videoCallback === null)
      videoCallback = replay.requestVideoFrameCallback(followFrame);
  });
  replay.addEventListener('pause', () => {
    if (videoCallback !== null) replay.cancelVideoFrameCallback(videoCallback);
    videoCallback = null;
  });
  for (const event of ['seeked', 'ended']) replay.addEventListener(event, () => syncFilm(replay.currentTime));
  if (!replay.requestVideoFrameCallback)
    replay.addEventListener('timeupdate', () => syncFilm(replay.currentTime));

  function choiceIndex(x, y) {
    return (y - margin) * (columns - 2 * margin) + x - margin;
  }
  function render() {
    byId('gaze-marker').style.left = (gx + .5) / columns * 100 + '%';
    byId('gaze-marker').style.top = (gy + .5) / rows * 100 + '%';
    paintWeights();
    // Compare two predictions from the same batch sweep, including its policy location.
    const data = (currentOnly ? currentPaths : paths)[scene.frame].paths;
    const policy = choiceIndex(Math.floor(scene.x * columns), Math.floor(scene.y * rows));
    const choice = choiceIndex(gx, gy);
    drawModelMaps(choice);
    const prediction = data[choice];
    byId('gaze-reference-line').setAttribute('d', route(data[policy]));
    byId('gaze-model-line').setAttribute('d', route(prediction));
    const ref = data[policy].at(-1);
    for (const [id, point] of [['gaze-endpoint', prediction.at(-1)], ['gaze-reference-endpoint', ref]]) {
      const [cx, cy] = toPlot(point);
      byId(id).setAttribute('cx', cx);
      byId(id).setAttribute('cy', cy);
    }
    const shift = path => 100 * Math.hypot(path.at(-1)[0] - ref[0], path.at(-1)[1] - ref[1]);
    byId('gaze-shift').textContent = shift(prediction).toFixed(2) + ' cm between endpoints';
    byId('gaze-range').textContent = 'Up to ' + Math.max(...data.map(shift)).toFixed(2) + ' cm across 126 test positions.';
    byId('gaze-mode').textContent = exploring ? 'Your gaze' : 'Policy gaze';
    const text = exploring ? 'The camera frame stays fixed as you move the gaze.' : scene.caption + ' ' + scene.step;
    if (caption.textContent !== text) caption.textContent = text;
    frame.setAttribute('aria-label', 'Camera gaze at column ' + (gx + 1) + ', row ' + (gy + 1) + '.');
    reset.disabled = !exploring;
  }
  function restore() {
    exploring = false;
    gx = Math.floor(scene.x * columns);
    gy = Math.floor(scene.y * rows);
    render();
  }
  function switchView(isFilm) {
    frame.hidden = isFilm;
    replay.hidden = !isFilm;
    byId('gaze-readout').hidden = isFilm;
    byId('gaze-path-details').hidden = isFilm;
    filmIndex = -1;
    momentCue.hidden = isFilm;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(!isFilm && scenes[i] === scene)));
  }
  function select(index) {
    pendingFilm = null;
    replay.pause();
    scene = scenes[index];
    momentCue.textContent = scene.label;
    showTrialAt(Math.round(scene.time * trace.fps));
    original = null;
    photo.src = scene.src;
    photo.alt = scene.alt;
    switchView(false);
    restore();
    if (photo.complete) preparePhoto();
  }
  function explore(x, y) {
    const nextX = Math.max(margin, Math.min(columns - margin - 1, x));
    const nextY = Math.max(margin, Math.min(rows - margin - 1, y));
    if (exploring && gx === nextX && gy === nextY) return;
    gx = nextX; gy = nextY; exploring = true;
    render();
  }
  function atPointer(event) {
    const rect = frame.getBoundingClientRect();
    explore(Math.floor((event.clientX - rect.left) * columns / rect.width),
            Math.floor((event.clientY - rect.top) * rows / rect.height));
  }
  // Keep the chosen patch while the mouse travels to the comparison controls.
  let picked = false;
  frame.addEventListener('pointermove', event => {
    if ((!picked && event.pointerType === 'mouse') || event.buttons === 1) atPointer(event);
  });
  frame.addEventListener('pointerdown', event => {
    picked = event.pointerType === 'mouse';
    atPointer(event);
  });
  frame.addEventListener('pointerleave', () => { picked = false; });
  const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  frame.addEventListener('keydown', event => {
    if (event.key === 'Home') { event.preventDefault(); restore(); }
    else if (directions[event.key]) {
      event.preventDefault();
      const [dx, dy] = directions[event.key];
      explore(gx + dx, gy + dy);
    }
  });
  reset.addEventListener('click', () => { restore(); frame.focus({preventScroll: true}); });
  overlay.addEventListener('change', paintWeights);
  function setHistory(mode) {
    currentOnly = mode === 'off';
    historyButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.gazeHistory === mode)));
    byId('gaze-history-guide').textContent = currentOnly
      ? 'Diagnostic · 100% current gaze, with no past weights.'
      : 'Robot setting · 70% previous map + 30% current gaze.';
  }
  setHistory('on');
  historyButtons.forEach(button => button.addEventListener('click', () => {
    setHistory(button.dataset.gazeHistory);
    render();
  }));
  const buttons = scenes.map((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.textContent = item.time.toFixed(1) + ' s';
    button.setAttribute('aria-label', button.textContent + ' · ' + item.label);
    button.addEventListener('click', () => select(i));
    byId('gaze-moments').append(button);
    return button;
  });
  function setStyle(next) {
    if (next === view) return;
    view = next;
    const patch = view === 'patch';
    frame.classList.toggle('smooth-gaze', !patch);
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gazeView === view)));
    viewGuide.textContent = patch
      ? 'The square marks the selected patch. Low-weight patches are dimmed.'
      : 'The ring marks the gaze point. The gold line connects points of equal gaze weight.';
    const url = 'assets/gaze-lab/' + (patch ? 'patch-gaze.mp4?v=contrast' : 'recorded-gaze.mp4?v=clean-cone');
    pendingFilm = replay.hidden ? null : pendingFilm || { time: replay.currentTime, play: !replay.paused };
    replay.pause();
    replay.querySelector('source').src = url;
    replay.querySelector('a').href = url;
    replay.poster = 'assets/gaze-lab/' + (patch ? 'patch-gaze.webp?v=contrast' : 'replay-poster.webp');
    replay.setAttribute('aria-label', patch ? 'Recorded gaze weights on the 20 by 15 camera patch grid' : 'Recorded gaze weights with smooth interpolation');
    replay.load();
    if (scene && !frame.hidden) paintWeights();
  }
  replay.addEventListener('loadedmetadata', () => {
    if (!pendingFilm || replay.hidden) return;
    const {time, play} = pendingFilm;
    pendingFilm = null;
    replay.currentTime = Math.min(time, replay.duration);
    if (play && replay === focusedFilm && !heldFrames.has(replay)) replay.play().catch(() => {});
  });
  viewButtons.forEach(b => b.addEventListener('click', () => setStyle(b.dataset.gazeView)));
  function inspectFrame() {
    const toggle = document.querySelector('.phone-disclosure[aria-controls="patch-tokens"]');
    if (toggle.getAttribute('aria-expanded') === 'false') toggle.click();
    if (frame.hidden) select(1);
  }
  document.querySelector('a[href="#patch-tokens"]').addEventListener('click', inspectFrame);
  if (location.hash === '#patch-tokens') {
    inspectFrame();
    byId('patch-tokens').hidden = false;
    byId('patch-tokens').scrollIntoView({behavior:'instant'});
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#patch-tokens') {
      inspectFrame();
      byId('patch-tokens').scrollIntoView({behavior:'instant'});
    }
  });
  film.addEventListener('click', () => {
    pendingFilm = null;
    setHistory('on');
    replay.dispatchEvent(new CustomEvent('mediaintent', {detail: 'play'}));
    switchView(true);
    replay.currentTime = 0;
    syncFilm(0);
    replay.play().catch(() => {});
  });
  byId('patch-tokens').hidden = false;
  syncFilm(0);
})();
