// Red-bag run 260401_red_bag_eval_01_01, sequence frame 145 (10 Hz).
// XY and yaw in the robot's local frame. Prediction: row 16 of
// evaluation/open_loop/train_set/BCRL_6400_5_seed42/predictions.npz.
// Expert: the next 20 samples of dataset/data/<run>/odom_pose_interpolated.npy,
// transformed with the same convention as build_traj_target_from_poses.
// Training-rule values on this saved prediction: reward = -(ADE + 0.5 FDE
// + AHE + 0.5 FHE), with heading errors divided by pi. BC loss from per_frame.csv.
(() => {
  const root = document.getElementById('training-demo');
  if (!root) return;
  const expert = [
    [0.03089,-0.00416,-0.05237], [0.06291,-0.00875,-0.10643], [0.10084,-0.02145,-0.17259], [0.13557,-0.03134,-0.25418],
    [0.15907,-0.03989,-0.34292], [0.18736,-0.06384,-0.43384], [0.22803,-0.09593,-0.52278], [0.25870,-0.12330,-0.61358],
    [0.28420,-0.15358,-0.70454], [0.31210,-0.18487,-0.79326], [0.33342,-0.21200,-0.86989], [0.35197,-0.24650,-0.94439],
    [0.36210,-0.27504,-1.02050], [0.37160,-0.30233,-1.06811], [0.37497,-0.32843,-1.11800], [0.38591,-0.35853,-1.16583],
    [0.40043,-0.38938,-1.21704], [0.41172,-0.41642,-1.26317], [0.41590,-0.44554,-1.30474], [0.42390,-0.47845,-1.33799]
  ];
  const predicted = [
    [0.03662,-0.00439,-0.04731], [0.07294,-0.01102,-0.10153], [0.11005,-0.01938,-0.16225], [0.14648,-0.02875,-0.23890],
    [0.17834,-0.03918,-0.31778], [0.20923,-0.05225,-0.39574], [0.23975,-0.06976,-0.47642], [0.26758,-0.09253,-0.56131],
    [0.29346,-0.11926,-0.64869], [0.31860,-0.14905,-0.73441], [0.34351,-0.18127,-0.81765], [0.36841,-0.21631,-0.89477],
    [0.39136,-0.25244,-0.96831], [0.40942,-0.28638,-1.03535], [0.42334,-0.31665,-1.09569], [0.43286,-0.34326,-1.14761],
    [0.43994,-0.36768,-1.19662], [0.44604,-0.39331,-1.24866], [0.45117,-0.42041,-1.30189], [0.45630,-0.44702,-1.35277]
  ];

  const stages = [
    {
      tab: 'Collect a rollout', title: 'Predict the expert’s path',
      body: 'Both models stay fixed while FoveaNav reads recorded camera frames. The gaze policy picks where to look. The navigator uses that gaze to predict the expert’s next 20 waypoints.',
      input: 'Camera frames', output: 'Gaze and predicted path'
    },
    {
      tab: 'Update gaze', title: 'Reward a useful glance',
      body: 'The gaze policy earns a higher reward when the predicted positions and headings match the expert more closely. PPO updates the gaze policy using these rewards across the rollout.',
      input: 'Reward −0.066', output: 'Gaze policy · PPO'
    },
    {
      tab: 'Update navigation', title: 'Learn the demonstrated motion',
      body: 'With the gaze policy fixed, behavior cloning updates the navigation transformer. A Smooth L1 loss compares the predicted waypoints with the expert’s. The next rollout uses the updated models.',
      input: 'BC loss 0.00124', output: 'Navigator · BC'
    }
  ];
  const origin = [45, 180];
  const scale = 323;
  const plotPoint = ([x, y]) => [origin[0] - y * scale, origin[1] - x * scale];
  const points = path => [origin, ...path.map(plotPoint)].map(point => point.join(',')).join(' ');
  root.innerHTML = `
    <div class="train-tabs" role="group" aria-label="Training stages">
      ${stages.map((s, i) => `<button type="button" data-stage="${i}" aria-pressed="false">${s.tab}</button>`).join('')}
    </div>
    <div class="train-body">
      <figure class="train-figure">
        <div class="train-legend"><span>Expert path</span><span>Predicted path</span></div>
        <svg viewBox="0 0 246 214" class="train-plot" role="img" aria-label="Top-down view of an expert right turn and the corresponding FoveaNav prediction">
          <defs><pattern id="train-grid" width="32.3" height="32.3" x="45" y="180" patternUnits="userSpaceOnUse">
            <path d="M 32.3 0 L 0 0 0 32.3" fill="none" stroke="#d7e1e1" stroke-width=".9"/>
          </pattern></defs>
          <rect width="246" height="214" rx="4" fill="#f8fafa"/>
          <rect width="246" height="214" fill="url(#train-grid)"/>
          <g class="train-error-lines">${predicted.map((point, i) => `<line x1="${plotPoint(point)[0]}" y1="${plotPoint(point)[1]}" x2="${plotPoint(expert[i])[0]}" y2="${plotPoint(expert[i])[1]}"/>`).join('')}</g>
          <polyline points="${points(expert)}" class="train-path train-expert"/>
          <polyline points="${points(predicted)}" class="train-path train-predicted"/>
          <circle cx="45" cy="180" r="4" fill="#233632"/>
          <text x="33" y="201">Robot</text>
          <path d="M189 193 v4 h32.3 v-4" stroke="#5a6b6a" fill="none"/>
          <text x="205" y="188" text-anchor="middle">10 cm</text>
          <g class="train-markers"></g>
        </svg>
        <figcaption>Red-bag following · One open-loop prediction on a recorded turn.</figcaption>
      </figure>
      <div class="train-detail">
        <div class="train-story" aria-live="polite" aria-atomic="true">
          <h3></h3><p></p><div class="train-signal"></div>
        </div>
        <div class="train-inspect">
          <div class="train-time"><label for="train-waypoint">Inspect a waypoint</label><output for="train-waypoint" class="train-seconds"></output></div>
          <input type="range" id="train-waypoint" min="1" max="20" step="1" value="15">
          <div class="train-values"><span>Position error <b class="train-dist"></b></span><span>Heading error <b class="train-angle"></b></span></div>
        </div>
      </div>
    </div>
    <p class="train-warmup">Before this loop, the navigator learns to imitate expert paths using the full image. The expert provides the motion. Gaze locations are learned without gaze labels.</p>`;

  const find = selector => root.querySelector(selector);
  const slider = find('#train-waypoint');
  function inspectWaypoint() {
    const index = Number(slider.value) - 1;
    const pair = [expert[index], predicted[index]];
    const [truth, estimate] = pair;
    const positionError = Math.hypot(estimate[0] - truth[0], estimate[1] - truth[1]);
    const headingError = Math.abs(estimate[2] - truth[2]) * 180 / Math.PI;
    const markers = pair.map((point, i) => {
      const [x, y] = plotPoint(point);
      return `<g transform="translate(${x} ${y}) rotate(${-point[2] * 180 / Math.PI})" class="${i ? 'train-predicted' : 'train-expert'}"><path d="M0 0 V-13 M-3 -9 L0 -13 L3 -9" class="train-heading"/><circle r="3.4"/></g>`;
    });
    find('.train-markers').innerHTML = markers.join('');
    const time = ((index + 1) / 10).toFixed(1) + ' s';
    slider.setAttribute('aria-valuetext', `${time}, position error ${(positionError * 100).toFixed(1)} centimeters, heading error ${headingError.toFixed(1)} degrees`);
    find('.train-seconds').textContent = time;
    find('.train-dist').textContent = (positionError * 100).toFixed(1) + ' cm';
    find('.train-angle').textContent = headingError.toFixed(1) + '°';
  }
  function selectStage(index) {
    const stage = stages[index];
    root.dataset.stage = String(index);
    root.querySelectorAll('.train-tabs button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    find('.train-story h3').textContent = stage.title;
    find('.train-story p').textContent = stage.body;
    find('.train-signal').innerHTML = `<span>${stage.input}</span><span aria-hidden="true">→</span><strong>${stage.output}</strong>`;
  }
  root.querySelectorAll('.train-tabs button').forEach((button, i) => button.addEventListener('click', () => selectStage(i)));
  slider.addEventListener('input', inspectWaypoint);
  selectStage(0);
  inspectWaypoint();
})();
