// A schematic iteration on a real camera frame. The two paths are constructed
// examples. Scalar feedback is computed from those same 20 waypoints.
(() => {
  const root = document.getElementById('training-demo');
  if (!root) return;

  const stages = [
    { start: 0, title: 'Sample a gaze and predict a path', text: 'Both models stay fixed during replay. Here the policy selects a wall patch.' },
    { start: 3, title: 'Compare the prediction with the demonstration', text: 'Matching the expert’s position and heading raises the gaze reward and lowers imitation loss.' },
    { start: 6, title: 'Update the gaze policy', text: 'After replay, PPO makes gaze choices with higher rewards more likely.' },
    { start: 9, title: 'Update the navigator', text: 'Behavior cloning trains the navigator on the expert path. The gaze policy stays fixed.' },
    { start: 12, title: 'Sample again with the updated models', text: 'This time the policy might select the cone. Here the predicted path runs closer to the expert’s.' }
  ];
  const duration = 16;
  const colors = { expert: '#29453e', predicted: '#007b80' };
  function makePath(bend) {
    return Array.from({length: 20}, (_, i) => {
      const t = (i + 1) / 20;
      return { forward: .75 * t, left: bend * t * t, yaw: Math.atan2(2 * bend * t, .75) };
    });
  }
  const expert = makePath(.33);
  const predictions = [makePath(.06), makePath(.27)];
  function feedback(prediction) {
    let displacement = 0, heading = 0, loss = 0, finalError = 0;
    const smoothL1 = d => Math.abs(d) < .5 ? d * d : Math.abs(d) - .25;
    prediction.forEach((p, i) => {
      const e = expert[i];
      const dist = Math.hypot(p.forward - e.forward, p.left - e.left);
      const angle = Math.abs(p.yaw - e.yaw) / Math.PI;
      displacement += dist;
      heading += angle;
      loss += (smoothL1(p.forward - e.forward) + smoothL1(p.left - e.left)
        + smoothL1(Math.cos(p.yaw) - Math.cos(e.yaw)) + smoothL1(Math.sin(p.yaw) - Math.sin(e.yaw))) / 2;
      finalError = dist + angle;
    });
    return { reward: '−' + ((displacement + heading) / prediction.length + .5 * finalError).toFixed(2),
      loss: (loss / prediction.length).toFixed(3) };
  }
  const signals = predictions.map(feedback);
  const plot = p => [165 - p.left * 230, 201 - p.forward * 230];
  const curve = path => 'M165 201 ' + path.map(p => 'L' + plot(p).join(' ')).join(' ');
  const errorLines = predictions.map(prediction => prediction.map((p, i) => {
    if (i % 3 !== 1) return '';
    return 'M' + plot(p).join(' ') + ' L' + plot(expert[i]).join(' ');
  }).join(' '));
  function signalRow(kind, label, model) {
    return `<div class="train-row" data-signal="${kind}">
      <span>${label}</span><div class="train-rail"><b class="train-value">…</b></div>
      <strong class="train-receiver">${model}</strong></div>`;
  }

  root.innerHTML = `
    <div class="train-animation">
      <p class="train-note">Illustration · schematic paths and values</p>
      <div class="train-panels">
        <figure class="train-camera"><figcaption>Sampled gaze</figcaption>
          <div class="train-image">
            <img src="assets/gaze-lab/redbag-096.webp" alt="A cone stands between the robot and a person carrying a red bag." width="320" height="240">
            <span class="train-gaze" aria-hidden="true"></span>
          </div>
        </figure>
        <figure class="train-paths"><figcaption>Path prediction</figcaption>
          <svg viewBox="0 0 278 234" role="img" aria-label="Illustrated expert path and the path predicted under the current gaze, viewed from above">
            <defs><pattern id="train-grid" patternUnits="userSpaceOnUse" width="23" height="23" x="4" y="17"><path d="M23 0H0V23" fill="none" stroke="#d0ddd9" stroke-width=".9"/></pattern></defs>
            <rect width="278" height="234" fill="url(#train-grid)"/>
            <path class="train-error" fill="none" stroke="#a75a17" stroke-width="1.4"/>
            <path d="${curve(expert)}" fill="none" stroke="${colors.expert}" stroke-width="3" stroke-dasharray="6 4"/>
            <path class="train-estimate" pathLength="1" fill="none" stroke="${colors.predicted}" stroke-width="4" stroke-linecap="round"/>
            <circle cx="165" cy="201" r="4" fill="#243a37"/>
            <text x="165" y="222" text-anchor="middle">Robot</text>
          </svg>
          <div class="train-key"><span>Expert</span><span>Prediction</span></div>
        </figure>
        <div class="train-feedback">
          <h3>Learning signals</h3>
          ${signalRow('reward', 'Reward', 'Gaze policy')}
          ${signalRow('loss', 'BC loss', 'Navigator')}
        </div>
      </div>
      <div class="train-caption"><h3></h3><p></p></div>
      <div class="train-timeline video-controls" role="group" aria-label="Training animation playback">
        <button type="button" id="train-play" class="video-toggle" aria-controls="training-demo"><svg viewBox="0 0 24 24" aria-hidden="true"><use/></svg></button>
        <input id="train-time" class="video-timeline" aria-label="Training loop" type="range" min="0" max="${duration}" value="0" step="0.1">
        <output class="video-time" for="train-time" aria-live="off"></output>
        <button type="button" id="train-restart" class="video-action" aria-controls="training-demo" aria-label="Restart training animation" title="Restart training animation"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/playback.svg#restart"/></svg></button>
      </div>
    </div>`;

  const find = selector => root.querySelector(selector);
  const slider = find('#train-time');
  const toggle = find('#train-play');
  const gaze = find('.train-gaze');
  const estimatedPath = find('.train-estimate');
  const errors = find('.train-error');
  const signalRows = Array.from(root.querySelectorAll('.train-row'));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = value => Math.max(0, Math.min(1, value));
  let time = 0, stage = -1, previousCase = -1, lastFrame = null, animation = null;
  let wantsPlayback = !motion.matches, visible = false;

  function render() {
    const current = stages.findLastIndex(s => time >= s.start);
    const phase = clamp((time - stages[current].start) / ((stages[current + 1]?.start ?? duration) - stages[current].start));
    const example = Number(current === 4 && phase >= .32);
    gaze.style.left = example ? '52.5%' : '72.5%';
    gaze.style.top = '30%';
    if (current !== stage) {
      stage = current;
      find('.train-caption h3').textContent = stages[stage].title;
      find('.train-caption p').textContent = stages[stage].text;
    }
    if (example !== previousCase) {
      previousCase = example;
      estimatedPath.setAttribute('d', curve(predictions[example]));
      errors.setAttribute('d', errorLines[example]);
    }
    const drawn = current === 0 ? clamp(phase * 1.7 + .15)
      : current === 4 && example === 1 ? clamp((phase - .32) * 3 + .15) : 1;
    estimatedPath.style.strokeDasharray = drawn + ' 1';
    errors.style.opacity = current === 0 ? 0 : current === 1 ? clamp(phase * 3) : drawn;
    signalRows.forEach((row, i) => {
      const active = current === i + 2;
      const arrived = current > i + 2 || (active && phase > .62);
      const progress = active ? clamp((phase - .1) / .58) : Number(arrived && current !== 4);
      row.classList.toggle('train-active', active);
      row.classList.toggle('train-arrived', active && arrived);
      row.style.setProperty('--travel', progress * 100 + '%');
      const label = row.querySelector('.train-value');
      const ready = (current > 0 && current < 4) || (example === 1 && drawn === 1);
      label.textContent = ready ? signals[example][i === 0 ? 'reward' : 'loss'] : '…';
    });
    slider.value = String(time);
    slider.style.setProperty('--played', (time / duration * 100) + '%');
    slider.setAttribute('aria-valuetext', stages[stage].title + ', ' + Math.floor(time) + ' seconds');
    const seconds = (Math.floor(time * 10) / 10).toFixed(1).padStart(4, '0');
    find('output').textContent = '0:' + seconds + ' / 0:' + duration.toFixed(1);
  }
  function tick(timestamp) {
    if (lastFrame !== null) time = (time + (timestamp - lastFrame) / 1000) % duration;
    lastFrame = timestamp;
    render();
    animation = requestAnimationFrame(tick);
  }
  function playback() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    lastFrame = null;
    const action = wantsPlayback ? 'Pause' : 'Play';
    toggle.title = action + ' training animation';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.querySelector('use').setAttribute('href', 'assets/playback.svg#' + action.toLowerCase());
    if (wantsPlayback && visible && !document.hidden) animation = requestAnimationFrame(tick);
  }
  toggle.addEventListener('click', () => { wantsPlayback = !wantsPlayback; playback(); });
  find('#train-restart').addEventListener('click', () => { time = 0; render(); playback(); });
  slider.addEventListener('input', () => {
    wantsPlayback = false;
    time = Number(slider.value);
    render();
    playback();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) { wantsPlayback = false; playback(); }
  });
  document.addEventListener('visibilitychange', playback);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .12;
    playback();
  }, {threshold: 0.12}).observe(root);
  render();
  playback();
})();
