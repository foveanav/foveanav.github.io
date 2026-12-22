// Keep native controls until the inline transport is ready.
(() => {
  function setButton(button, label, icon) {
    if (button.title === label) return;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.querySelector('use').setAttribute('href', 'assets/playback.svg#' + icon);
  }
  function button(className, target) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.setAttribute('aria-controls', target.id);
    node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use/></svg>';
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

    if (shell.classList.contains('overview-player')) {
      const audio = button('video-action', video);
      function updateAudio() {
        setButton(audio, video.muted ? 'Unmute narration' : 'Mute narration', video.muted ? 'muted' : 'sound');
      }
      audio.addEventListener('click', () => { video.muted = !video.muted; });
      video.addEventListener('volumechange', updateAudio);
      updateAudio();
      bar.append(audio);
    }
    if (video.querySelector('track[kind="captions"]')) {
      const captions = button('video-action', video);
      captions.textContent = 'CC';
      captions.title = 'English captions';
      captions.setAttribute('aria-label', captions.title);
      const track = video.querySelector('track[kind="captions"]').track;
      const syncCaptions = () => captions.setAttribute('aria-pressed', String(track.mode === 'showing'));
      captions.addEventListener('click', () => {
        track.mode = track.mode === 'showing' ? 'disabled' : 'showing';
        syncCaptions();
      });
      video.textTracks.addEventListener('change', syncCaptions);
      syncCaptions();
      bar.append(captions);
    }
    function update() {
      const ready = Number.isFinite(video.duration) && video.duration > 0;
      const position = ready ? video.currentTime : 0;
      const elapsed = clock(position, ready && video.duration < 60);
      const duration = clock(video.duration, ready && video.duration < 60);
      const action = video.paused ? 'Play' : 'Pause';
      setButton(toggle, action + ' video', action.toLowerCase());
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
    const video = shell.querySelector('video');
    const dialog = shell.parentElement.querySelector(':scope > .train-fullscreen-dialog');
    const isFullscreen = () => document.fullscreenElement === shell || !!dialog?.open;
    if (document.fullscreenEnabled || video?.webkitEnterFullscreen || dialog?.showModal) {
      const fullscreen = button('video-action', video || shell);
      function updateFullscreen() {
        const active = isFullscreen();
        setButton(fullscreen, active ? 'Exit fullscreen' : 'View fullscreen', active ? 'shrink' : 'expand');
      }
      function enterFallback() {
        if (dialog) {
          dialog.append(shell);
          dialog.showModal();
          fullscreen.focus({preventScroll: true});
          updateFullscreen();
        } else video.webkitEnterFullscreen?.();
      }
      fullscreen.addEventListener('click', () => {
        if (dialog?.open) dialog.close();
        else if (document.fullscreenElement === shell) document.exitFullscreen();
        else if (document.fullscreenEnabled) shell.requestFullscreen().catch(enterFallback);
        else enterFallback();
      });
      dialog?.addEventListener('close', () => {
        dialog.before(shell);
        fullscreen.focus({preventScroll: true});
        updateFullscreen();
      });
      document.addEventListener('fullscreenchange', updateFullscreen);
      updateFullscreen();
      bar.append(fullscreen);
    }
    let pointerType, idleTimer;
    shell.addEventListener('pointerdown', event => { pointerType = event.pointerType; });

    function fullscreenIdle() {
      clearTimeout(idleTimer);
      if (isFullscreen() && !bar.matches(':hover')) {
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
