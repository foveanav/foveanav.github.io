// Each archived frame has one measured history and 126 predictions for the current gaze.
(() => {
  const scenes = window.FOVEANAV_SCENES;
  const paths = window.FOVEANAV_PATHS;
  const byId = id => document.getElementById(id);
  const frame = byId('gaze-input');
  const photo = byId('gaze-photo');
  const canvas = byId('gaze-grid');
  const context = canvas.getContext('2d');
  const reset = byId('gaze-reset');
  const caption = byId('gaze-caption');
  const columns = 20, rows = 15;
  const margin = 3; // 112 px crop centered on a 16 px patch grid.
  const palette = [[22,39,54], [38,84,102], [63,137,143], [182,190,141], [255,222,140]];
  let scene, gx, gy, exploring;

  function color(weight) {
    const level = Math.max(0, Math.min(1, weight)) * (palette.length - 1);
    const i = Math.min(Math.floor(level), palette.length - 2);
    const rgb = palette[i].map((a, j) => Math.round(a + (palette[i + 1][j] - a) * (level - i)));
    return 'rgb(' + rgb.join(',') + ')';
  }
  function drawGrid() {
    const cell = canvas.width / columns;
    context.fillStyle = '#172d38';
    context.fillRect(0, 0, canvas.width, canvas.height);
    scene.prior.forEach((recorded, i) => {
      const x = i % columns, y = Math.floor(i / columns);
      const gaussian = Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / 8);
      const weight = exploring ? 0.7 * scene.previousPrior[i] + 0.3 * gaussian : recorded;
      context.fillStyle = color(weight);
      context.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
    });
    context.lineWidth = 2;
    context.strokeStyle = '#fff';
    context.strokeRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2);
  }
  // Robot frame: forward is up, positive lateral is left. Both axes use the same metric scale.
  function toPlot([forward, left]) { return [110 - 215 * left, 166 - 215 * forward]; }
  function route(points) {
    return 'M110 166 ' + points.map(point => 'L' + toPlot(point).join(' ')).join(' ');
  }
  function render() {
    const x = (gx + 0.5) / columns, y = (gy + 0.5) / rows;
    byId('gaze-marker').style.left = (x * 100) + '%';
    byId('gaze-marker').style.top = (y * 100) + '%';
    drawGrid();
    const data = paths[scene.frame];
    const choice = (gy - margin) * (columns - 2 * margin) + gx - margin;
    const atRecordedGaze = gx === Math.floor(scene.x * columns) && gy === Math.floor(scene.y * rows);
    const prediction = atRecordedGaze ? data.recorded : data.paths[choice];
    byId('gaze-model-line').setAttribute('d', route(prediction));
    const endpoint = prediction.at(-1);
    const [cx, cy] = toPlot(endpoint);
    byId('gaze-endpoint').setAttribute('cx', cx);
    byId('gaze-endpoint').setAttribute('cy', cy);
    const reference = data.recorded.at(-1);
    const shift = 100 * Math.hypot(endpoint[0] - reference[0], endpoint[1] - reference[1]);
    byId('gaze-shift').textContent = exploring ? shift.toFixed(1) + ' cm endpoint shift' : '';
    byId('gaze-mode').textContent = exploring ? 'Your gaze' : 'Recorded policy gaze';
    const note = exploring ? 'The endpoint shift is measured from the recorded prediction.' : scene.caption;
    if (caption.textContent !== note) caption.textContent = note;
    frame.setAttribute('aria-label', 'Camera gaze at column ' + (gx + 1) + ', row ' + (gy + 1) + '.');
    reset.disabled = !exploring;
  }
  function restore() {
    exploring = false;
    gx = Math.floor(scene.x * columns);
    gy = Math.floor(scene.y * rows);
    render();
  }
  function select(index) {
    scene = scenes[index];
    photo.src = scene.src;
    photo.alt = scene.alt;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    byId('gaze-expert-line').setAttribute('d', route(paths[scene.frame].expert));
    restore();
  }
  function explore(x, y) {
    const nextX = Math.max(margin, Math.min(columns - margin - 1, x));
    const nextY = Math.max(margin, Math.min(rows - margin - 1, y));
    if (exploring && gx === nextX && gy === nextY) return;
    gx = nextX;
    gy = nextY;
    exploring = true;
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
    if (event.key === 'Home') {
      event.preventDefault();
      restore();
    } else if (directions[event.key]) {
      event.preventDefault();
      const [dx, dy] = directions[event.key];
      explore(gx + dx, gy + dy);
    }
  });
  reset.addEventListener('click', () => { restore(); frame.focus({preventScroll: true}); });
  const buttons = scenes.map((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    const stamp = document.createElement('span');
    stamp.textContent = item.time.toFixed(1) + ' s';
    button.append(stamp, document.createTextNode(item.label));
    button.addEventListener('click', () => select(i));
    byId('gaze-moments').append(button);
    return button;
  });
  const replay = byId('gaze-replay');
  const replayVideo = byId('gaze-replay-video');
  replay.addEventListener('toggle', () => {
    if (replay.open) replayVideo.play().catch(() => {});
    else replayVideo.pause();
  });
  select(0);
})();
