// Keep native controls until the inline transport is ready.
(() => {
  const paths = {
    play: 'M7 4.5 19 12 7 19.5z',
    pause: 'M6 5h4v14H6z M14 5h4v14h-4z',
    expand: 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5',
    shrink: 'M4 9h5V4 M15 4v5h5 M9 20v-5H4 M20 15h-5v5',
    sound: 'M4 9h4l5-4v14l-5-4H4z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
    muted: 'M4 9h4l5-4v14l-5-4H4z M16 9l5 6 M21 9l-5 6'
  };
  function setButton(button, label, icon) {
    if (button.title === label) return;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.querySelector('path').setAttribute('d', paths[icon]);
  }
  function button(className, video) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.setAttribute('aria-controls', video.id);
    node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path/></svg>';
    return node;
  }
  function clock(seconds, tenths) {
    if (!Number.isFinite(seconds)) return '–:––';
    const minutes = Math.floor(seconds / 60);
    const whole = String(Math.floor(seconds) % 60).padStart(2, '0');
    return minutes + ':' + whole + (tenths ? '.' + Math.floor(seconds * 10 + 0.00001) % 10 : '');
  }
  for (const video of document.querySelectorAll('video[controls]')) {
    const shell = video.closest('.film-frame, .gaze-view, .overview-player');
    if (!shell) continue;

    const bar = document.createElement('div');
    bar.className = 'video-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Video playback');
    const toggle = button('video-toggle', video);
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
    if (document.fullscreenEnabled || video.webkitEnterFullscreen) {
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
      setButton(toggle, video.paused ? 'Play video' : 'Pause video', video.paused ? 'play' : 'pause');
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
