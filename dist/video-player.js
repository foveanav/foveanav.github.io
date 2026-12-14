// Keep native controls until the inline transport is ready.
(() => {
  function setButton(button, label, icon) {
    if (button.title === label) return;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.querySelector('use').setAttribute('href', 'assets/playback.svg#' + icon);
  }
  function button(className, video) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.setAttribute('aria-controls', video.id);
    node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use/></svg>';
    return node;
  }
  function clock(seconds, tenths) {
    if (!Number.isFinite(seconds)) return '–:––';
    const minutes = Math.floor(seconds / 60);
    const whole = String(Math.floor(seconds) % 60).padStart(2, '0');
    return minutes + ':' + whole + (tenths ? '.' + Math.floor(seconds * 10 + 0.00001) % 10 : '');
  }
  for (const video of document.querySelectorAll('video[controls], #cover-replay')) {
    const shell = video.closest('.cover-window, .film-frame, .gaze-view, .overview-player');
    const isCover = video.id === 'cover-replay';
    if (!shell) continue;

    const bar = document.createElement('div');
    bar.className = 'video-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Video playback');
    const toggle = button('video-toggle', video);
    if (isCover) {
      toggle.id = 'cover-toggle';
      const hideTransport = () => { bar.hidden = true; };
      video.addEventListener('error', hideTransport);
      video.querySelector('source').addEventListener('error', hideTransport);
    }
    const timeline = document.createElement('input');
    timeline.type = 'range';
    timeline.className = 'video-timeline';
    timeline.min = '0';
    timeline.step = '0.1';
    timeline.setAttribute('aria-label', 'Seek video');
    timeline.setAttribute('aria-controls', video.id);
    const time = document.createElement('span');
    time.className = 'video-time';
    time.setAttribute('aria-hidden', 'true');
    bar.append(toggle, timeline, time);

    function intent(action) {
      video.dispatchEvent(new CustomEvent('mediaintent', {bubbles: true, detail: action}));
    }
    function togglePlayback() {
      if (video.paused) {
        intent('play');
        video.play().catch(update);
      } else {
        intent('pause');
        video.pause();
      }
    }
    toggle.addEventListener('click', togglePlayback);
    video.addEventListener('click', event => {
      if (!event.defaultPrevented) togglePlayback();
    });
    timeline.addEventListener('input', () => {
      intent('seek');
      video.currentTime = timeline.valueAsNumber;
      update();
    });

    if (video.id === 'overview-video') {
      const audio = button('video-action', video);
      function updateAudio() {
        setButton(audio, video.muted ? 'Unmute narration' : 'Mute narration', video.muted ? 'muted' : 'sound');
      }
      audio.addEventListener('click', () => { video.muted = !video.muted; });
      video.addEventListener('volumechange', updateAudio);
      updateAudio();
      bar.append(audio);
    }
    if (!isCover && (document.fullscreenEnabled || video.webkitEnterFullscreen)) {
      const fullscreen = button('video-action', video);
      function updateFullscreen() {
        const active = document.fullscreenElement === shell;
        setButton(fullscreen, active ? 'Exit fullscreen' : 'View fullscreen', active ? 'shrink' : 'expand');
      }
      fullscreen.addEventListener('click', () => {
        if (document.fullscreenElement === shell) document.exitFullscreen();
        else if (document.fullscreenEnabled) shell.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
        else video.webkitEnterFullscreen();
      });
      document.addEventListener('fullscreenchange', updateFullscreen);
      updateFullscreen();
      bar.append(fullscreen);
    }
    function update() {
      const ready = Number.isFinite(video.duration) && video.duration > 0;
      const position = ready ? video.currentTime : 0;
      const elapsed = clock(position, ready && video.duration < 60);
      const duration = clock(video.duration, ready && video.duration < 60);
      const action = video.paused ? 'Play' : 'Pause';
      setButton(toggle, action + (isCover ? ' gaze animation' : ' video'), action.toLowerCase());
      timeline.disabled = !ready;
      timeline.max = ready ? video.duration : 1;
      timeline.value = position;
      timeline.style.setProperty('--played', (ready ? 100 * position / video.duration : 0) + '%');
      timeline.setAttribute('aria-valuetext', elapsed + ' of ' + duration);
      time.textContent = elapsed + ' / ' + duration;
    }
    for (const event of ['play', 'pause', 'ended', 'durationchange', 'timeupdate', 'seeking', 'emptied']) {
      video.addEventListener(event, update);
    }
    update();
    shell.append(bar);
    shell.classList.add('video-player');
    video.controls = false;
  }

  let tappedPlayer = null;
  document.addEventListener('pointerdown', event => {
    if (tappedPlayer && !tappedPlayer.contains(event.target)) {
      tappedPlayer.classList.remove('controls-tapped');
      tappedPlayer = null;
    }
  });

  for (const shell of document.querySelectorAll('.video-player, .train-animation')) {
    const bar = shell.querySelector('.video-controls');
    let pointerType, idleTimer;
    shell.addEventListener('pointerdown', event => { pointerType = event.pointerType; });

    function fullscreenIdle() {
      clearTimeout(idleTimer);
      if (document.fullscreenElement === shell && !bar.matches(':hover')) {
        idleTimer = setTimeout(() => shell.classList.remove('controls-hovered'), 2400);
      }
    }
    function showOnHover(event) {
      if (event.pointerType !== 'mouse') return;
      shell.classList.add('controls-hovered');
      fullscreenIdle();
    }
    document.addEventListener('fullscreenchange', fullscreenIdle);
    shell.addEventListener('pointerenter', showOnHover);
    shell.addEventListener('pointermove', showOnHover);
    shell.addEventListener('pointerleave', () => {
      clearTimeout(idleTimer);
      shell.classList.remove('controls-hovered');
    });
    shell.addEventListener('click', event => {
      const source = event.pointerType || pointerType;
      if ((source !== 'touch' && source !== 'pen') || bar.contains(event.target)
          || event.target.closest('a, button, input, #gaze-input')) return;
      // A tap on the film reveals its controls without pausing the scene.
      event.preventDefault();
      tappedPlayer = shell.classList.toggle('controls-tapped') ? shell : null;
    }, true);
  }
})();
