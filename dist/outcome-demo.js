(() => {
  const cases = window.FOVEANAV_TRIALS;
  const demo = document.getElementById('outcome-demo');
  const find = selector => demo.querySelector(selector);
  const tasks = [...demo.querySelectorAll('[data-task]')];
  const variants = find('#trial-variants');
  const video = find('video');
  const paths = [...demo.querySelectorAll('.outcome-trace')];
  const dots = [...demo.querySelectorAll('.outcome-dot')];
  const moment = find('.trial-moment');
  let selected, animation;

  function showPositions(frameIndex) {
    paths.forEach((line, i) => {
      const point = line.points.getItem(Math.min(frameIndex, line.points.numberOfItems - 1));
      dots[i].setAttribute('cx', point.x);
      dots[i].setAttribute('cy', point.y);
    });
  }
  function plot(tracks) {
    const all = tracks.flat();
    const xs = all.map(([forward, left]) => -left);
    const ys = all.map(([forward]) => -forward);
    const xmin = Math.min(...xs), xmax = Math.max(...xs);
    const ymin = Math.min(...ys), ymax = Math.max(...ys);
    const scale = Math.min(182 / Math.max(1, xmax - xmin), 140 / Math.max(1, ymax - ymin));
    const originX = 108 - (xmin + xmax) * scale / 2;
    const originY = 82 - (ymin + ymax) * scale / 2;
    const step = [0.25, 0.5, 1, 2, 5, 10].find(meters => meters * scale >= 25);
    const grid = step * scale;
    const lines = [];
    for (let x = originX % grid; x < 216; x += grid) lines.push('M' + x + ' 3V161');
    for (let y = originY % grid; y < 162; y += grid) lines.push('M4 ' + y + 'H212');
    find('.outcome-grid').setAttribute('d', lines.join(' '));
    find('.outcome-scale').setAttribute('d', 'M' + (164 - grid) + ' 170v5h' + grid + 'v-5');
    find('#trial-scale').textContent = step + ' m';
    find('.outcome-origin').setAttribute('cx', originX);
    find('.outcome-origin').setAttribute('cy', originY);
    paths.forEach((line, i) => line.setAttribute('points', tracks[i].map(([forward, left]) =>
      (originX - left * scale).toFixed(2) + ',' + (originY - forward * scale).toFixed(2)).join(' ')));
    showPositions(Infinity); // The poster shows the last frame of each excerpt.
  }
  function stopAnimation() {
    if (animation != null) video.cancelVideoFrameCallback(animation);
    animation = null;
  }
  function drawFrame(_, frame) {
    showPositions(Math.floor(frame.mediaTime * selected.fps + .0001));
    animation = video.requestVideoFrameCallback(drawFrame);
  }
  video.addEventListener('play', () => {
    showPositions(Math.floor(video.currentTime * selected.fps));
    if (video.requestVideoFrameCallback && animation == null)
      animation = video.requestVideoFrameCallback(drawFrame);
  });
  ['pause','ended'].forEach(event => video.addEventListener(event, stopAnimation));
  video.addEventListener('seeked', () => showPositions(Math.floor(video.currentTime * selected.fps + .0001)));
  if (!video.requestVideoFrameCallback) video.addEventListener('timeupdate', () =>
    showPositions(Math.floor(video.currentTime * selected.fps + .0001)));

  function select(id, updateLink) {
    if (selected === cases[id]) return;
    cancelSeek(video);
    stopAnimation();
    video.pause();
    selected = cases[id];
    const {task, title, description, base, counts, scope, context, at, action} = selected;
    tasks.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.task === task)));
    const choices = Object.entries(cases).filter(([, item]) => item.task === task);
    variants.hidden = choices.length < 2;
    if (variants.dataset.task !== task) {
      variants.replaceChildren();
      for (const [key, item] of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.case = key;
        button.textContent = item.variant;
        button.addEventListener('click', () => select(key, true));
        variants.append(button);
      }
      variants.dataset.task = task;
    }
    for (const b of variants.children) b.setAttribute('aria-pressed', String(b.dataset.case === id));
    find('#trial-title').textContent = title;
    find('#trial-description').textContent = description;
    find('#trial-count-setting').textContent = scope;
    find('#trial-ours-count').textContent = counts[0];
    find('#trial-bc-count').textContent = counts[1];
    find('#trial-context').textContent = context;
    find('#trial-context').hidden = !context;
    find('#trial-drive-link').href = '#' + task;
    moment.dataset.time = at;
    find('#trial-caption').textContent = action;
    moment.textContent = at.toFixed(1) + ' s';
    moment.setAttribute('aria-label', action + ', ' + at.toFixed(1) + ' seconds');
    moment.hidden = false;
    video.setAttribute('aria-label', title + ' FoveaNav on the left and full-image behavior cloning on the right.');
    const movie = base + '.mp4?v=light';
    if (video.querySelector('source').getAttribute('src') !== movie) {
      video.poster = selected.poster + '?v=light';
      video.querySelector('source').src = movie;
      video.querySelector('a').href = movie;
      video.load();
    }
    heldFrames.delete(video);
    if (video === focusedFilm) schedulePlayback();
    plot(selected.tracks);
    if (updateLink) history.replaceState(null, '', '#trial-' + id);
  }
  function caseFromLink() {
    const key = location.hash.replace(/^#trial-/, '');
    if (!location.hash.startsWith('#trial-') || !Object.hasOwn(cases, key)) return false;
    select(key, false);
    demo.scrollIntoView({behavior:'instant'});
    return true;
  }
  tasks.forEach(button => button.addEventListener('click', () => {
    if (selected?.task !== button.dataset.task) select(button.dataset.task, true);
  }));
  find('.trial-tabs').hidden = false;
  find('.outcome-map').hidden = false;
  if (!caseFromLink()) select('obstacle', false);
  window.addEventListener('hashchange', caseFromLink);
})();
