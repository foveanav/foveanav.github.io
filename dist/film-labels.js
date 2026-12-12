(() => {
  const trial = document.getElementById('outcome-video');
  const ended = document.getElementById('trial-film-ended');
  let currentTrial, showingPoster = true;
  function updateTrial(sourceChanged) {
    if (sourceChanged) {
      const url = trial.querySelector('source').getAttribute('src').split('?')[0];
      currentTrial = Object.values(window.FOVEANAV_TRIALS).find(scene => url === scene.base + '.mp4');
    }
    if (!currentTrial) return;
    const [ours, bc] = currentTrial.tracks;
    const holding = bc.length < ours.length && (showingPoster || trial.currentTime >= bc.length / currentTrial.fps);
    ended.textContent = holding ? (currentTrial.task === 'screen' ? 'Clip ended' : 'Run ended') : '';
  }
  trial.addEventListener('loadstart', () => { showingPoster = true; updateTrial(true); });
  for (const event of ['play','seeking','seeked']) trial.addEventListener(event, () => { showingPoster = false; updateTrial(false); });
  for (const event of ['timeupdate','ended']) trial.addEventListener(event, () => updateTrial(false));
  updateTrial(true);

  const teaser = document.getElementById('teaser-video');
  const title = document.getElementById('teaser-chapter');
  const cue = document.getElementById('teaser-cue');
  let chapter;
  function updateTeaser() {
    const item = window.FOVEANAV_MONTAGE.find(part => teaser.currentTime < part.end) || window.FOVEANAV_MONTAGE.at(-1);
    if (item === chapter) return;
    chapter = item;
    title.textContent = item.title;
    cue.textContent = item.caption;
  }
  teaser.addEventListener('timeupdate', updateTeaser);
  teaser.addEventListener('seeked', updateTeaser);
  updateTeaser();
})();
