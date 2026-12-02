(() => {
  const scenes = window.FOVEANAV_SCENES;
  const paths = window.FOVEANAV_PATHS;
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
  let scene, gx, gy, exploring, original, surround;
  let requestedAutoplay = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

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
    for (let i = 0; i < surround.length; i += 4) {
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
    if (surface.hidden) return;
    for (let i = 0; i < weights.length; i++) {
      const dx = i % columns - gx, dy = Math.floor(i / columns) - gy;
      weights[i] = exploring ? .7 * scene.previousPrior[i] + .3 * Math.exp(-(dx * dx + dy * dy) / 8) : scene.prior[i];
    }
    const rgba = output.data;
    for (let y = 0; y < height; y++) {
      const [top, bottom, ty] = ys[y];
      let leftSide = 0;
      for (let x = 0; x < width; x++) {
        const [left, right, tx] = xs[x];
        const a = weights[top * columns + left] * (1 - tx) + weights[top * columns + right] * tx;
        const b = weights[bottom * columns + left] * (1 - tx) + weights[bottom * columns + right] * tx;
        const w = a * (1 - ty) + b * ty;
        const mix = Math.min(1, 1.8 * w);
        const i = 4 * (y * width + x);
        const side = Number(w >= .17);
        if ((x > 0 && side !== leftSide) || (y > 0 && side !== aboveThreshold[x])) {
          rgba[i] = 255; rgba[i + 1] = 215; rgba[i + 2] = 120;
        } else {
          for (let k = i; k < i + 3; k++) rgba[k] = surround[k] + mix * (original[k] - surround[k]);
        }
        rgba[i + 3] = 255;
        leftSide = aboveThreshold[x] = side;
      }
    }
    ctx.putImageData(output, 0, 0);
  }
  function toPlot([forward, left]) { return [110 - 215 * left, 166 - 215 * forward]; }
  function route(points) { return 'M110 166 ' + points.map(p => 'L' + toPlot(p).join(' ')).join(' '); }
  function render() {
    byId('gaze-marker').style.left = (gx + .5) / columns * 100 + '%';
    byId('gaze-marker').style.top = (gy + .5) / rows * 100 + '%';
    paintWeights();
    const data = paths[scene.frame];
    const atPolicy = gx === Math.floor(scene.x * columns) && gy === Math.floor(scene.y * rows);
    const choice = (gy - margin) * (columns - 2 * margin) + gx - margin;
    const prediction = atPolicy ? data.recorded : data.paths[choice];
    byId('gaze-model-line').setAttribute('d', route(prediction));
    const endpoint = prediction.at(-1);
    const [cx, cy] = toPlot(endpoint);
    byId('gaze-endpoint').setAttribute('cx', cx);
    byId('gaze-endpoint').setAttribute('cy', cy);
    const ref = data.recorded.at(-1);
    const shift = 100 * Math.hypot(endpoint[0] - ref[0], endpoint[1] - ref[1]);
    byId('gaze-shift').textContent = shift.toFixed(1) + ' cm between endpoints';
    byId('gaze-mode').textContent = exploring ? 'Your gaze' : 'Policy gaze';
    const text = exploring ? 'The ring marks your selected patch.' : scene.caption;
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
    film.setAttribute('aria-pressed', String(isFilm));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(!isFilm && scenes[i] === scene)));
  }
  function select(index) {
    requestedAutoplay = true;
    replay.pause();
    scene = scenes[index];
    original = null;
    photo.src = scene.src;
    photo.alt = scene.alt;
    byId('gaze-reference-line').setAttribute('d', route(paths[scene.frame].recorded));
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
  frame.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.buttons === 1) atPointer(event);
  });
  frame.addEventListener('pointerdown', atPointer);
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
  const buttons = scenes.map((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    const stamp = document.createElement('span');
    stamp.textContent = item.time.toFixed(1) + ' s';
    button.append(stamp, document.createTextNode(item.label));
    button.addEventListener('click', () => select(i));
    byId('gaze-moments').append(button);
    return button;
  });
  film.addEventListener('click', () => {
    requestedAutoplay = true;
    switchView(true);
    replay.currentTime = 0;
    replay.play().catch(() => {});
  });
  // Start the recorded sequence once. Native controls retain pause and replay control.
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) { replay.pause(); return; }
    if (entry.intersectionRatio >= .4 && !requestedAutoplay && !document.hidden &&
        !reducedMotion.matches && !navigator.connection?.saveData) {
      requestedAutoplay = true;
      replay.play().catch(() => {});
    }
  }, {threshold: [0, .4]}).observe(byId('gaze-lab'));
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) replay.pause(); });
})();
