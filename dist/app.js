/* Local static page: all media and scientific results are supplied assets. */
const project = window.FOVEANAV;
const byId = (id) => document.getElementById(id);
const desktopCover = matchMedia('(min-width: 1000px)');
let coverVariant = new URLSearchParams(location.search).get('cover');
function applyCoverVariant() {
  const useB = coverVariant === 'b' && desktopCover.matches;
  const hero = byId('top');
  if (hero.classList.contains('cover-b') === useB) return;
  hero.classList.toggle('cover-b', useB);
  byId('cover-b-photo').media = byId('cover-b-layout').media = useB ? 'all' : 'not all';
  // Move the text so the reading and keyboard order follow the visible layout.
  const title = hero.querySelector('.blog-title');
  if (useB) hero.prepend(title);
  else hero.append(title);
}
window.setCoverVariant = variant => {
  coverVariant = variant;
  applyCoverVariant();
};
desktopCover.addEventListener('change', applyCoverVariant);
applyCoverVariant();

const percent = (value) => `${value}%`;
const videos = [...document.querySelectorAll('video')];
const inlineVideos = videos.filter(video => !video.closest('dialog'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const phoneToggles = document.querySelectorAll('.phone-disclosure');
for (const button of phoneToggles) {
  const panels = button.getAttribute('aria-controls').split(' ').map(byId);
  function setExpanded(expanded) {
    button.setAttribute('aria-expanded', String(expanded));
    for (const panel of panels) panel.classList.toggle('phone-collapsed', !expanded);
  }
  const linkedPanel = byId(location.hash.slice(1));
  setExpanded(panels.some(panel => panel.contains(linkedPanel)));
  button.addEventListener('click', () => setExpanded(button.getAttribute('aria-expanded') !== 'true'));
}
const heldFrames = new Set();
const pendingSeeks = new Map();
const cover = byId('cover-replay');
const mainFilm = byId('main-film');
const filmStart = document.querySelector('#overview .film-start');
const filmSwitch = document.querySelector('#overview .film-switch');
const promoCaptions = mainFilm.querySelector('track');
const fullOverview = {
  href: filmStart.href, poster: mainFilm.poster,
  label: mainFilm.getAttribute('aria-label'), play: filmStart.getAttribute('aria-label')
};
const shortOverview = {
  href: 'assets/media/promo-en.mp4?v=7ae8b3db', poster: 'assets/posters/promo-en.webp',
  label: 'FoveaNav in one minute. English narration and optional captions.',
  play: 'Play the one-minute English overview'
};
filmSwitch.hidden = false;
filmSwitch.addEventListener('click', () => {
  const short = filmSwitch.getAttribute('aria-checked') !== 'true';
  const film = short ? shortOverview : fullOverview;
  mainFilm.pause();
  // Clear the active cue before resetting the video to its poster.
  promoCaptions.track.mode = 'disabled';
  promoCaptions.remove();
  mainFilm.removeAttribute('src');
  mainFilm.poster = film.poster;
  mainFilm.setAttribute('aria-label', film.label);
  mainFilm.load();
  filmSwitch.setAttribute('aria-checked', String(short));
  filmSwitch.title = short ? 'Switch to the 4-minute overview' : 'Switch to the 1-minute overview';
  filmSwitch.querySelector('span').textContent = short ? '1 min' : '4 min';
  filmStart.href = film.href;
  filmStart.setAttribute('aria-label', film.play);
  filmStart.querySelector('span').textContent = short ? '1:00' : '4:23';
  filmStart.hidden = false;
});
filmStart.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (filmSwitch.getAttribute('aria-checked') === 'true') mainFilm.append(promoCaptions);
  else promoCaptions.remove();
  mainFilm.src = filmStart.href;
  filmStart.hidden = true;
  mainFilm.play().catch(error => {
    if (error.name !== 'AbortError') filmStart.hidden = false;
  });
  if (!event.detail) mainFilm.parentElement.querySelector('.video-toggle')?.focus({preventScroll: true});
});
const coverToggle = byId('cover-toggle');
coverToggle.addEventListener('click', () => {
  const action = cover.paused ? 'play' : 'pause';
  cover.dispatchEvent(new CustomEvent('mediaintent', {bubbles: true, detail: action}));
  if (action === 'play') cover.play().catch(() => {});
  else cover.pause();
});
for (const event of ['play', 'pause']) {
  cover.addEventListener(event, () => coverToggle.setAttribute('aria-label',
    cover.paused ? 'Play illustrative gaze animation' : 'Pause illustrative gaze animation'));
}
videos.filter(video => video !== cover).forEach((video) => {
  const message = document.createElement('p');
  message.className = 'media-error';
  message.setAttribute('role', 'status');
  message.hidden = true;
  const link = document.createElement('a');
  link.textContent = 'Open the video directly ↗';
  message.append(document.createTextNode('This video could not be loaded. '), link);
  video.after(message);
  const showError = () => {
    link.href = video.src || video.querySelector('source').src;
    message.hidden = false;
  };
  video.addEventListener('error', showError);
  video.querySelector('source')?.addEventListener('error', showError);
  video.addEventListener('loadstart', () => { message.hidden = true; });
  if (video === mainFilm) video.addEventListener('emptied', () => { message.hidden = true; });
});
function cancelSeek(video) {
  const seek = pendingSeeks.get(video);
  if (seek) video.removeEventListener('canplay', seek);
  pendingSeeks.delete(video);
}
// Pick one visible film. Waiting briefly avoids starting every clip crossed by a long scroll.
const visibility = new Map();
let focusedFilm = null;
let startTimer;
function canAutoplay() {
  return !reducedMotion.matches && !navigator.connection?.saveData;
}
function schedulePlayback() {
  clearTimeout(startTimer);
  const video = focusedFilm;
  if (!video || video === mainFilm || !canAutoplay() || heldFrames.has(video) || !video.muted) return;
  startTimer = setTimeout(() => {
    if (!heldFrames.has(video) && !video.hidden && !document.hidden && !document.querySelector('dialog[open]')) {
      video.play().catch(() => {}); // Manual playback remains available if autoplay is blocked.
    }
  }, 150);
}
function updateVisibleFilm() {
  let next = null;
  let best = 0;
  if (!document.hidden && !document.querySelector('dialog[open]')) {
    for (const [video, ratio] of visibility) {
      if (!video.hidden && ratio >= .35 && ratio > best) {
        best = ratio;
        next = video;
      }
    }
  }
  if (next === focusedFilm) return;
  focusedFilm?.pause();
  focusedFilm = next;
  schedulePlayback();
}
const filmObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.target !== mainFilm && entry.isIntersecting && entry.target.preload === 'none' && !navigator.connection?.saveData) {
      entry.target.preload = 'metadata';
    }
    visibility.set(entry.target, entry.intersectionRatio);
    if (!entry.isIntersecting) entry.target.pause();
  }
  updateVisibleFilm();
}, {rootMargin: '-60px 0px 0px', threshold: [0, .35, .5, .75, 1]});
inlineVideos.forEach(video => filmObserver.observe(video));

videos.forEach(video => {
  video.addEventListener('mediaintent', event => {
    clearTimeout(startTimer);
    if (event.detail === 'play') videos.forEach(cancelSeek);
    else cancelSeek(video);
    if (event.detail === 'pause' || (event.detail === 'seek' && video.paused)) heldFrames.add(video);
    if (event.detail === 'play') heldFrames.delete(video);
  });
  video.addEventListener('play', () => {
    if (video.paused) return;
    cancelSeek(video);
    videos.forEach(other => { if (other !== video) other.pause(); });
  });
});
let previousPreference = canAutoplay();
function refreshPreference() {
  if (canAutoplay() === previousPreference) return;
  previousPreference = canAutoplay();
  if (!previousPreference) focusedFilm?.pause();
  schedulePlayback();
}
reducedMotion.addEventListener('change', refreshPreference);
navigator.connection?.addEventListener('change', refreshPreference);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) videos.forEach(video => video.pause());
  updateVisibleFilm();
});
document.querySelectorAll('[data-seek-player]').forEach((button) => button.addEventListener('click', () => {
  const video = byId(button.dataset.seekPlayer);
  videos.forEach((other) => { cancelSeek(other); other.pause(); });
  heldFrames.add(video);
  // Load a decoded frame even on the first click, while remaining paused.
  video.preload = 'auto';
  const seek = () => {
    cancelSeek(video);
    video.pause();
    video.currentTime = Math.max(0, Math.min(Number(button.dataset.time), video.duration - 0.05));
  };
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) seek();
  else {
    pendingSeeks.set(video, seek);
    video.addEventListener('canplay', seek, {once: true});
    if (video.readyState === HTMLMediaElement.HAVE_NOTHING && video.networkState !== HTMLMediaElement.NETWORK_LOADING) video.load();
  }
  video.scrollIntoView({block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth'});
}));
for (const group of document.querySelectorAll('.moment-links')) {
  const buttons = [...group.querySelectorAll('button')];
  const video = byId(buttons[0].dataset.seekPlayer);
  const caption = document.createElement('span');
  caption.className = 'moment-caption';
  caption.setAttribute('role', 'status');
  group.append(caption);
  for (const button of buttons) {
    button.setAttribute('aria-label', button.textContent + ' · ' + button.title);
  }
  function showMoment() {
    const selected = video.paused && !video.seeking && buttons.find(button => Math.abs(video.currentTime - Number(button.dataset.time)) < .05);
    for (const button of buttons) {
      if (button === selected) button.setAttribute('aria-current', 'time');
      else button.removeAttribute('aria-current');
    }
    const text = selected ? selected.title : 'Key moments';
    if (caption.textContent !== text) caption.textContent = text;
  }
  for (const event of ['play', 'pause', 'seeking', 'seeked', 'emptied']) video.addEventListener(event, showMoment);
  showMoment();
}
const dialog = byId('overview-dialog');
const overview = byId('overview-video');
const figureDialog = byId('figure-dialog');
const modalState = new WeakMap();
function openModal(modal, opener) {
  if (document.querySelector('dialog[open]')) return false;
  videos.forEach((video) => { cancelSeek(video); video.pause(); });
  modalState.set(modal, {opener, overflow: document.documentElement.style.overflow});
  document.documentElement.style.overflow = 'hidden';
  modal.showModal();
  updateVisibleFilm();
  return true;
}
const filmChapters = {
  supplement: [
    [0, '0:00  Overview'], [29, '0:29  Red bag'], [73, '1:13  Obstacles'],
    [110, '1:50  Arrow signs'], [133, '2:13  Screen cues'], [151, '2:31  Forest'],
    [168, '2:48  Results']
  ],
  experiments: [
    [0, '0:00  Setup'], [15, '0:15  Red bag'], [38, '0:38  Obstacles'],
    [57, '0:57  Arrow signs'], [76, '1:16  Screen cues'], [95, '1:35  Forest'],
    [120, '2:00  Results']
  ],
  design: [
    [0, '0:00  Two questions'], [14, '0:14  Bag and cone'], [39, '0:39  Path and reward'],
    [69, '1:09  Cropping'], [86, '1:26  Tokens and keys'], [127, '2:07  Gaussian gaze'],
    [142, '2:22  Design choices'], [157, '2:37  Scaling keys'], [173, '2:53  Score signs'],
    [184, '3:04  Adding a bias'], [213, '3:33  Sensitivity'], [229, '3:49  Scaled cosine'],
    [276, '4:36  Self-attention'], [296, '4:56  Image share'], [316, '5:16  Gaze at the cone'],
    [341, '5:41  Mix or multiply'], [369, '6:09  Patch ratios'], [387, '6:27  Cross-attention'],
    [408, '6:48  Final design'], [422, '7:02  Reward'], [428, '7:08  Gaze training'],
    [448, '7:28  Crop vs. full'], [459, '7:39  No bag labels']
  ]
};
const chapters = byId('film-chapters');
const supplementCaptions = overview.querySelector('track');
chapters.addEventListener('change', () => {
  overview.currentTime = Number(chapters.value);
  overview.play().catch(() => {});
});
overview.addEventListener('timeupdate', () => {
  if (CSS.supports('selector(:open)') && chapters.matches(':open')) return;
  const entries = filmChapters[overview.dataset.film];
  if (entries) chapters.selectedIndex = entries.findLastIndex(([start]) => start <= overview.currentTime);
});
document.querySelectorAll('[data-open-overview]').forEach((link) => link.addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const film = link.dataset.openOverview;
  byId('overview-title').textContent = link.dataset.title;
  if (!openModal(dialog, link)) return;
  if (overview.dataset.film !== film) {
    overview.dataset.film = film;
    const supplement = film === 'supplement';
    if (supplement) overview.append(supplementCaptions);
    else supplementCaptions.remove();
    const mediaPath = link.href.split('?')[0];
    overview.poster = mediaPath.replace('/media/', '/posters/').replace(/\.mp4$/, '.webp');
    overview.src = link.href;
    const transcript = byId('film-transcript');
    const entries = filmChapters[film];
    chapters.hidden = transcript.hidden = !entries;
    byId('run-note').hidden = film !== 'run';
    if (entries) {
      transcript.href = supplement ? 'assets/media/narration.txt?v=terms' : mediaPath.replace(/\.mp4$/, '.txt');
      chapters.replaceChildren(...entries.map(([start, label]) => new Option(label, start)));
    }
  }
  overview.play().catch(() => {});
}));
byId('close-overview').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => overview.pause());
document.querySelectorAll('[data-open-figure]').forEach((link) => link.addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.hasAttribute('data-mobile-original') && matchMedia('(max-width: 600px)').matches) return;
  event.preventDefault();
  if (!openModal(figureDialog, link)) return;
  byId('figure-title').textContent = link.dataset.figureTitle;
  byId('figure-image').src = link.href;
  byId('figure-image').alt = link.querySelector('img').alt;
  byId('figure-original').href = link.href;
}));
byId('close-figure').addEventListener('click', () => figureDialog.close());
[dialog, figureDialog].forEach((modal) => {
  modal.addEventListener('close', () => {
    const state = modalState.get(modal);
    document.documentElement.style.overflow = state.overflow;
    state.opener.focus({preventScroll: true});
    updateVisibleFilm();
  });
  modal.addEventListener('click', (event) => {
    if (event.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
  });
});

const chart = byId('results-chart');
const tbody = byId('results-table');
function addTableRow(task, setting, n, ours, bc) {
  const row = document.createElement('tr');
  [task.title, setting, n, ours, bc].forEach((value, index) => {
    const cell = document.createElement(index === 0 ? 'th' : 'td');
    if (index === 0) cell.scope = 'row';
    if (index === 3) cell.className = 'ours';
    cell.textContent = value;
    row.append(cell);
  });
  tbody.append(row);
}
project.tasks.forEach((task) => {
  if (task.setting === 'OOD') {
    const row = document.createElement('div');
    row.className = 'chart-row';
    row.setAttribute('role', 'listitem');
    const label = document.createElement('div');
    label.className = 'chart-label';
    const title = document.createElement('strong'); title.textContent = task.short;
    const note = document.createElement('span'); note.textContent = `${task.n} trials`;
    label.append(title, note); row.append(label);
    const bars = document.createElement('div'); bars.className = 'chart-bars';
    bars.setAttribute('role', 'img');
    bars.setAttribute('aria-label', `FoveaNav: ${percent(task.ours)}; BC: ${percent(task.bc)}`);
    [['ours',task.ours], ['baseline',task.bc]].forEach(([type,value]) => {
      const track = document.createElement('div'); track.className = `bar-track ${type}`;
      const fill = document.createElement('span'); fill.className = 'bar-fill'; fill.style.width = percent(value);
      const number = document.createElement('span'); number.className = 'bar-value'; number.textContent = percent(value);
      track.append(fill, number); bars.append(track);
    });
    row.append(bars); chart.append(row);
  }
  if (task.idResult) addTableRow(task, 'ID', ...task.idResult);
  addTableRow(task, task.setting, task.n, task.ours, task.bc);
});
document.querySelectorAll('.task-stat').forEach((container) => {
  const task = project.tasks.find((item) => item.id === container.dataset.task);
  const pair = document.createElement('div'); pair.className = 'stat-pair';
  [['FoveaNav','ours',task.ours], ['BC','baseline',task.bc]].forEach(([label,style,value]) => {
    const item = document.createElement('span'); item.className = style;
    const number = document.createElement('b'); number.textContent = percent(value);
    item.append(number, document.createTextNode(label)); pair.append(item);
  });
  const note = document.createElement('p'); note.className = 'small-note';
  note.textContent = `${task.setting} success rate · ${task.n} trials per method`;
  container.append(pair, note);
});
if (project.authors.length) {
  const container = byId("authors");
  project.authors.forEach((author) => {
    const item = document.createElement(author.url ? "a" : "span");
    item.textContent = author.name;
    if (author.url) item.href = author.url;
    if (author.affiliations?.length) {
      const indices = document.createElement("sup");
      indices.textContent = author.affiliations.join(",");
      item.append(indices);
    }
    container.append(item);
  });
  container.hidden = false;
}
if (project.affiliations.length) {
  byId("affiliations").textContent = project.affiliations.map((name, index) => `${index + 1} ${name}`).join(" · ");
  byId("affiliations").hidden = false;
}
if (project.links.code) {
  const link = document.createElement("a");
  link.className = "button button-light";
  link.href = project.links.code;
  link.textContent = "Code";
  byId("code-link").replaceWith(link);
}

const copyCitation = byId("copy-citation");
if (navigator.clipboard?.writeText) {
  copyCitation.hidden = false;
  let resetCopyLabel;
  copyCitation.addEventListener("click", async () => {
    const citation = byId("citation-text");
    try {
      await navigator.clipboard.writeText(citation.textContent);
      copyCitation.textContent = "Copied!";
    } catch {
      window.getSelection().selectAllChildren(citation);
      copyCitation.textContent = "Selected for copying";
    }
    clearTimeout(resetCopyLabel);
    resetCopyLabel = setTimeout(() => { copyCitation.textContent = "Copy BibTeX"; }, 2500);
  });
}

const scenePicker = document.querySelector('.evidence-picker');
const sceneButtons = [...scenePicker.querySelectorAll('button')];
function showEvidence(active) {
  for (const button of sceneButtons) {
    const selected = button === active;
    button.setAttribute('aria-pressed', String(selected));
    byId(button.getAttribute('aria-controls')).hidden = !selected;
  }
}
sceneButtons.forEach(button => button.addEventListener('click', () => showEvidence(button)));
showEvidence(sceneButtons[0]);
scenePicker.hidden = false;

const mosaic = byId('trial-mosaic');
const mosaicStage = mosaic.querySelector('.mosaic-stage');
mosaic.classList.add('scroll-zoom');
function updateMosaicZoom() {
  const section = mosaic.getBoundingClientRect();
  const stage = mosaicStage.getBoundingClientRect();
  const travel = section.height - stage.height;
  if (travel <= 0) return;
  const progress = Math.max(0, Math.min(1, (stage.top - section.top) / travel));
  mosaicStage.style.setProperty('--mosaic-scale', 4 ** (1 - progress));
}
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) {
    updateMosaicZoom();
    window.addEventListener('scroll', updateMosaicZoom, {passive: true});
  } else {
    window.removeEventListener('scroll', updateMosaicZoom);
  }
}).observe(mosaic);
window.addEventListener('resize', updateMosaicZoom);
reducedMotion.addEventListener('change', updateMosaicZoom);
