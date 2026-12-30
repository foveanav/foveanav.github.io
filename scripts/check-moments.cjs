// Run with Node 22+ and Google Chrome: node scripts/check-moments.cjs
// Uses real decoded local media, including range requests and cold-load races.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../dist');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.mp4':'video/mp4','.vtt':'text/vtt'};
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\//, '') || 'index.html');
  if (!file.startsWith(root + '/') || !fs.existsSync(file) || !fs.statSync(file).isFile()) {res.writeHead(404).end();return;}
  const size = fs.statSync(file).size;
  const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  const headers = {'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Content-Length':end-start+1, 'Accept-Ranges':'bytes'};
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  // Give consecutive clicks time to race against an actual media load.
  setTimeout(() => {
    if (res.destroyed) return;
    res.writeHead(range ? 206 : 200, headers);
    const stream = fs.createReadStream(file, {start, end});
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  }, path.extname(file) === '.mp4' ? 150 : 0);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'foveanav-moments-'));
  const chrome = spawn('google-chrome', ['--headless','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'], {stdio:['ignore','ignore','pipe']});
  let ws;
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let output = '';
      chrome.stderr.on('data', data => {output += data; const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if (match) resolve(match[1]);});
      chrome.once('exit', code => reject(new Error(`Chrome exited: ${code}`)));
      setTimeout(() => reject(new Error('Chrome startup timeout')), 10000).unref();
    });
    ws = new WebSocket(endpoint);
    await new Promise(resolve => ws.addEventListener('open', resolve, {once:true}));
    let sequence = 0;
    const pending = new Map(), errors = [];
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {const entry = pending.get(message.id);pending.delete(message.id);message.error ? entry.reject(new Error(JSON.stringify(message.error))) : entry.resolve(message.result);}
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {const id = ++sequence;pending.set(id, {resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId ? {sessionId} : {})}));});
    const {targetId} = await send('Target.createTarget', {url:'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId,flatten:true});
    const cdp = (method, params) => send(method, params, sessionId);
    const evaluate = async expression => {
      const result = await cdp('Runtime.evaluate', {expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Network.enable');
    await cdp('Network.setCacheDisabled', {cacheDisabled:true});
    await cdp('Emulation.setDeviceMetricsOverride', {width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    const until = async (expression, label) => {
      for (let i = 0; i < 100; i++) {if (await evaluate(expression)) return;await wait(100);}
      throw new Error(`Timed out: ${label}; ${JSON.stringify(await evaluate('window.mediaEvents'))}`);
    };
    const fresh = async () => {
      await cdp('Page.navigate', {url:`http://127.0.0.1:${server.address().port}/`});
      await until("document.querySelectorAll('#results-table tr').length === 9", 'page');
      await evaluate(`window.mediaEvents=[];for(const id of ['forest-video','redbag-video']){const v=document.getElementById(id);for(const type of ['loadedmetadata','loadeddata','canplay','seeking','seeked','play','pause'])v.addEventListener(type,()=>mediaEvents.push({id,type,t:v.currentTime,rs:v.readyState}));}`);
    };
    const click = (id, time) => `document.querySelector('[data-seek-player="${id}"][data-time="${time}"]').click()`;
    const verify = async (id, time, label) => {
      await until(`(()=>{const v=document.getElementById('${id}');return v.readyState>=2&&!v.seeking&&v.paused&&Math.abs(v.currentTime-${time})<0.12})()`, label);
      await until(`(() => {
        const group = document.getElementById('${id}').closest('.player-shell').querySelector('.moment-links');
        const button = group.querySelector('[aria-current="time"]');
        return button?.dataset.time === '${time}' && group.querySelector('.moment-caption').textContent === button.title;
      })()`, label + ' caption');
      const frame = await evaluate(`(()=>{const v=document.getElementById('${id}'),c=document.createElement('canvas');c.width=64;c.height=36;const x=c.getContext('2d');x.drawImage(v,0,0,64,36);const a=x.getImageData(0,0,64,36).data;let h=2166136261,lit=0;for(let i=0;i<a.length;i+=4){h=Math.imul(h^a[i],16777619);if(a[i]+a[i+1]+a[i+2]>40)lit++;}return {hash:h,lit,t:v.currentTime}})()`);
      assert(frame.lit > 100, `${label}: decoded image must not be blank`);
      await wait(1000);
      assert(await evaluate(`(()=>{const v=document.getElementById('${id}');return v.paused&&!v.seeking&&Math.abs(v.currentTime-${time})<0.12})()`), `${label}: remains paused at requested time`);
      console.log(`PASS ${label}: time=${frame.t.toFixed(3)} frame=${frame.hash}`);
      return frame.hash;
    };
    await fresh();
    assert.deepEqual(await evaluate("[...document.querySelectorAll('main > section')].map(s => s.id)"), [
      'top', 'overview', 'gaze', 'method', 'training', 'outcome-demo', 'results',
      'visual-evidence', 'conditioning', 'analysis', 'stories', 'citation', 'trial-mosaic'
    ]);
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.nav-links a')].map(a => [a.textContent.trim(), a.hash || a.pathname])"), [
      ['Method', '#gaze'], ['Results', '#outcome-demo'], ['Analysis', '#visual-evidence'],
      ['Demos', '#stories'], ['Paper', '/abs/2612.42457']
    ]);
    assert(await evaluate("!!document.querySelector('#results #trial-counts #results-table') && !document.querySelector('#teaser-video, #teaser-chapter, #teaser-cue')"), 'trial totals follow the interactive comparison without a second teaser');
    const paper = 'https://arxiv.org/abs/2612.42457';
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.nav-paper, #resource-links .button-dark, .footer-content > a:last-child')].map(a => a.href)"), [paper, paper, paper]);
    assert.equal(await evaluate("document.querySelector('#resource-links a[href=\"#citation\"]').hash"), '#citation');
    assert(await evaluate("!!document.querySelector('#citation-text').getClientRects().length"));
    const citation = await evaluate("document.querySelector('#citation-text').textContent");
    assert(citation.includes('eprint={2612.42457}') && citation.includes(paper));
    assert(!await evaluate("document.querySelector('meta[name=robots]')?.content.includes('noindex')"));
    console.log('PASS section order, navigation, arXiv citation and combined results');
    assert.deepEqual(await evaluate("[...document.querySelectorAll('video')].filter(video => !video.loop).map(video => video.id)"), [], 'every film repeats at its end');
    await until("!document.getElementById('cover-replay').paused && document.getElementById('cover-replay').currentTime > 0", 'cover animation starts');
    assert(await evaluate("!document.querySelector('.cover-window .video-controls') && !document.getElementById('cover-replay').controls"), 'cover inset has no playback bar');
    await evaluate("document.getElementById('cover-toggle').click()");
    assert(await evaluate("document.getElementById('cover-replay').paused"));
    await evaluate("document.getElementById('cover-toggle').click()");
    await until("!document.getElementById('cover-replay').paused", 'cover animation resumes');
    const missingTransports = await evaluate(`[...document.querySelectorAll('video:not(#cover-replay)')].filter(video => {
      const bar = video.closest('.video-player')?.querySelector('.video-controls');
      return !bar?.querySelector('.video-toggle use') || !bar.querySelector('.video-timeline');
    }).map(video => video.id)`);
    assert.deepEqual(missingTransports, [], 'all project films have an icon and seek bar');
    await evaluate(`document.querySelector('#train-play').click();
      const time = document.querySelector('#train-time');
      time.value = 5.5;
      time.dispatchEvent(new Event('input'));`);
    assert.equal(await evaluate("document.querySelector('#train-play use').getAttribute('href')"), 'assets/playback.svg#play');
    assert.equal(await evaluate("document.querySelector('.train-timeline output').textContent"), '0:05.5 / 0:16.0');
    await evaluate("document.querySelector('.train-animation .video-action').click()");
    await until("document.fullscreenElement === document.querySelector('.train-animation') && document.querySelector('.train-animation .video-action use').getAttribute('href').endsWith('#shrink')", 'training fullscreen');
    await evaluate("document.querySelector('.train-animation .video-action').click()");
    await until("!document.fullscreenElement && document.querySelector('.train-animation .video-action use').getAttribute('href').endsWith('#expand')", 'training exits fullscreen');
    assert.equal(await evaluate("document.querySelector('#train-time').valueAsNumber"), 5.5);
    console.log('PASS shared film controls and training seek/fullscreen');
    const cameraLabels = await evaluate(`[...document.querySelectorAll('#stories .drive .external-label')]
      .map(label => [label.closest('.drive').id, label.textContent.trim()])`);
    assert.deepEqual(cameraLabels, ['forest', 'obstacle', 'sign', 'screen'].map(id =>
      [id, 'External camera viewpoint (not policy input)']));
    const bookmarks = await evaluate(`Object.fromEntries([...document.querySelectorAll('#stories .drive')].map(article => [
      article.querySelector('video').id, [...article.querySelectorAll('[data-time]')].map(b => Number(b.dataset.time))
    ]))`);
    assert.equal(Object.keys(bookmarks).length, 5);
    const hashes = {};
    for (const [id, times] of Object.entries(bookmarks)) {
      hashes[id] = [];
      for (const time of times) {
        await fresh();
        assert.equal(await evaluate(`document.getElementById('${id}').readyState`), 0, 'cold before click');
        await evaluate(click(id,time));hashes[id].push(await verify(id,time,`${id} cold ${time}`));
      }
      assert.equal(new Set(hashes[id]).size, times.length, `${id}: selected moments show different frames`);
    }
    const [cart, gaze, choice] = bookmarks['redbag-video'];
    await evaluate("document.getElementById('redbag-video').play()");
    await wait(250);await evaluate(click('redbag-video',gaze));await verify('redbag-video',gaze,'playing → paused moment');
    await evaluate(`${click('redbag-video',cart)};${click('redbag-video',choice)};${click('redbag-video',gaze)}`);
    await verify('redbag-video',gaze,'rapid warm clicks: last wins');
    const [entrance, turn, lastMoment] = bookmarks['forest-video'];
    await fresh();await evaluate(`${click('forest-video',entrance)};${click('forest-video',lastMoment)}`);
    await verify('forest-video',lastMoment,'rapid cold clicks: last wins');
    await fresh();await evaluate(`${click('forest-video',turn)};${click('redbag-video',choice)}`);
    await verify('redbag-video',choice,'switching clips cancels previous seek');
    assert(await evaluate("document.getElementById('forest-video').currentTime === 0"));
    await evaluate("document.querySelector('[aria-controls=maps-barrier]').click();document.querySelector('#maps-barrier a').click()");
    assert(await evaluate("document.querySelector('#figure-dialog').open && document.querySelector('#figure-image').src.endsWith('barrier-ours-input.webp')"));
    await evaluate("document.getElementById('close-figure').click()");
    for(const width of [320,390,760,980,1280]) {
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
      assert(await evaluate("document.documentElement.scrollWidth <= innerWidth && !document.querySelector('#maps-barrier').hidden && document.querySelector('#maps-bag').hidden"));
      assert.equal(await evaluate("document.querySelector('#patch-tokens').checkVisibility()"), width > 600);
      if (width === 320) {
        await evaluate("document.querySelector('a[href=\"#patch-tokens\"]').click()");
        await until("document.querySelector('#patch-tokens').checkVisibility()", 'phone link reveals the patch maps');
        await evaluate("document.querySelector('.phone-disclosure[aria-controls=patch-tokens]').click()");
        assert.equal(await evaluate("document.querySelector('#patch-tokens').checkVisibility()"), false);
      }
      const positions = await evaluate(`[
        ['#gaze-title', '.gaze-view'],
        ['#outcome-title', '.trial-layout'],
        ['#training-title', '.train-panels']
      ].map(pair => pair.map(selector => document.querySelector(selector).getBoundingClientRect().left))`);
      for (const [heading, panel] of positions) {
        assert(Math.abs(heading - panel) < 1, `heading and panel align at ${width}px`);
      }
      for (const header of ['.outcome-intro', '.gaze-heading']) {
        const stacked = await evaluate(`(() => {
          const header = document.querySelector('${header}');
          const title = header.querySelector('h2').getBoundingClientRect();
          const copy = header.querySelector('p').getBoundingClientRect();
          return Math.abs(copy.left - title.left) < 1 && copy.top >= title.bottom;
        })()`);
        assert(stacked, `${header} description follows the title at ${width}px`);
      }
    }
    await fresh();
    const visit = id => evaluate(`document.getElementById('${id}').scrollIntoView({behavior:'instant', block:'center'})`);
    const playing = id => `!document.getElementById('${id}').paused && document.getElementById('${id}').currentTime > .1`;
    await visit('forest-video');
    await until(playing('forest-video'), 'visible forest film autoplays');
    const controls = "getComputedStyle(document.querySelector('#forest .video-controls')).opacity";
    await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', x:1, y:1});
    await until(controls + " === '0'", 'video controls hidden away from the film');
    const center = await evaluate("(() => { const r = document.getElementById('forest-video').getBoundingClientRect(); return {x:r.left + r.width / 2, y:r.top + r.height / 2}; })()");
    await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', ...center});
    await until(controls + " === '1'", 'video controls appear on hover');
    await cdp('Input.dispatchMouseEvent', {type:'mouseMoved', x:1, y:1});
    await until(controls + " === '0'", 'video controls hide after the pointer leaves');
    await evaluate("const forestFilm = document.getElementById('forest-video'); forestFilm.currentTime = forestFilm.duration - .35");
    await until("!forestFilm.paused && !forestFilm.seeking && forestFilm.currentTime > .05 && forestFilm.currentTime < 1", 'forest film loops and continues playing');
    console.log('PASS automatic repeat at the end of the film');
    await visit('screen-video');
    await until(playing('screen-video'), 'new scene autoplays');
    assert(await evaluate("document.getElementById('forest-video').paused"));
    await evaluate("document.querySelector('.video-toggle[aria-controls=screen-video]').click()");
    await visit('forest-video');
    await until(playing('forest-video'), 'forest film resumes');
    await visit('screen-video'); await wait(600);
    assert(await evaluate("document.getElementById('screen-video').paused"), 'manual pause survives a return visit');
    await cdp('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await visit('sign-video'); await wait(600);
    assert(await evaluate("document.getElementById('sign-video').paused"), 'reduced motion disables autoplay');
    console.log('PASS viewport autoplay, offscreen pause, explicit pause and reduced motion');
    await visit('gaze-replay-video');
    await evaluate("const gazeReplay = document.getElementById('gaze-replay-video'); gazeReplay.preload = 'auto'; gazeReplay.load()");
    await until("gazeReplay.readyState >= 2", 'gaze replay decoded');
    assert.equal(await evaluate("gazeReplay.duration"), 18.5);
    for (const [time, frame, title] of [[0, 300, 'Green cart trial'], [10, 84, 'Traffic cone trial'], [13.3, 128, 'Traffic cone trial']]) {
      await evaluate(`gazeReplay.currentTime = ${time}`);
      await until(`!gazeReplay.seeking && document.getElementById('token-embeddings').dataset.frame === '${frame}'`, 'maps match the source frame after a cut');
      assert.equal(await evaluate("document.getElementById('gaze-trial').textContent"), title);
      assert.equal(await evaluate("document.getElementById('token-move').style.visibility"), 'hidden');
    }
    console.log('PASS gaze replay uses the correct source frame and trial at each cut');
    const atStart = await evaluate(`(() => {
      const id = name => document.getElementById(name);
      document.querySelectorAll('#gaze-moments button')[3].click();
      const frame = id('gaze-input');
      window.sampleAt = (x, y) => {
        const box = frame.getBoundingClientRect();
        frame.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse',
          clientX:box.left+(x+.5)*box.width/20, clientY:box.top+(y+.5)*box.height/15}));
      };
      window.gazeState = () => {
        const colors = id('token-prior').getContext('2d').getImageData(0,0,20,15).data;
        const red = Array.from(colors).filter((_, i) => i % 4 === 0);
        return [parseFloat(id('gaze-shift').textContent), red.indexOf(Math.max(...red)),
          id('token-move').querySelector('circle').getAttribute('cy'),
          id('token-choice').getAttribute('y'), id('token-attention').toDataURL(),
          id('gaze-reference-line').getAttribute('d'),id('gaze-model-line').getAttribute('d')];
      };
      sampleAt(10,8);
      return gazeState();
    })()`);
    assert.deepEqual(atStart.slice(0,2), [2.6,129], 'first sample uses the preceding recorded map');
    await until('gazeState()[0] > 4.5 && gazeState()[1] === 170', 'holding the gaze updates the path');
    const held = await evaluate('gazeState()');
    assert.notEqual(held[4], atStart[4], 'attention changed while holding');
    assert.notEqual(held[6], atStart[6], 'path changed while holding');
    assert.equal(held[5], atStart[5], 'reference stays fixed');
    await evaluate('sampleAt(7,6)');
    await until('gazeState()[3] === "96"', 'move from the cone');
    assert.equal((await evaluate('gazeState()'))[2], '136', 'dot follows last sampled position');
    await evaluate('sampleAt(10,8)');
    await until('gazeState()[3] === "128"', 'move back to the cone');
    const back = await evaluate('gazeState()');
    assert.equal(back[2], '104');
    assert.notEqual(back[6], atStart[6], 'different history changes the path at the same position');
    await evaluate("document.getElementById('gaze-reset').click()");
    await wait(260);
    const restored = await evaluate('gazeState()');
    assert.equal(restored[0], 0);
    assert.equal(restored[5], restored[6]);
    console.log('PASS sequential gaze history, fixation, attention, reference and reset');
    await evaluate("document.querySelector('#top + #overview').scrollIntoView({behavior:'instant'})");
    await wait(350);
    assert(await evaluate("!mainFilm.currentSrc && mainFilm.paused"), 'the narrated film waits for a click');
    await evaluate("document.querySelector('#overview .film-start').click()");
    await until("mainFilm.currentTime > 0 && !mainFilm.muted", 'inline overview with narration');
    await evaluate("document.querySelector('#overview .video-toggle').click(); document.querySelector('#overview .video-action').click()");
    assert(await evaluate("mainFilm.paused && mainFilm.muted"), 'overview playback and sound controls');
    console.log('PASS inline overview waits for a click and plays with sound');
    await evaluate("const filmLength = document.querySelector('#overview .film-switch'); filmLength.click()");
    assert(await evaluate("filmLength.getAttribute('aria-checked') === 'true' && filmStart.textContent.trim() === '1:00' && !mainFilm.src && !filmStart.hidden && mainFilm.poster.endsWith('/promo-en.webp')"), 'short overview waits on its poster');
    await evaluate("filmStart.click()");
    await until("mainFilm.currentTime > 0 && mainFilm.duration === 60 && mainFilm.currentSrc.split('?')[0].endsWith('/promo-en.mp4')", 'one-minute overview plays');
    await evaluate("document.querySelector('#overview [aria-label=\"English captions\"]').click()");
    await until("mainFilm.textTracks[0].mode === 'showing' && mainFilm.textTracks[0].cues?.[0]?.startTime === 5", 'short overview captions');
    await evaluate("mainFilm.currentTime = 6");
    await until("mainFilm.textTracks[0].activeCues?.[0]?.text === 'Both models turn left.'", 'captions begin after the title');
    await visit('forest-video');
    await until("mainFilm.paused", 'offscreen overview pauses');
    await visit('main-film');
    await wait(400);
    assert(await evaluate("mainFilm.paused && mainFilm.currentTime >= 6"), 'returning preserves the paused overview position');
    await evaluate("filmLength.click()");
    assert(await evaluate("!mainFilm.textTracks.length && promoCaptions.track.mode === 'disabled'"), 'no captions remain over the poster');
    assert(await evaluate("mainFilm.paused && mainFilm.readyState === 0 && !mainFilm.src && !filmStart.hidden && filmStart.textContent.trim() === '4:23'"), 'switch stops the old video');
    await evaluate("filmStart.click(); filmLength.click(); filmStart.click(); filmLength.click(); filmStart.click()");
    await until("mainFilm.currentTime > 0 && mainFilm.duration === 263 && filmStart.hidden && !mainFilm.textTracks.length", 'only the last selection plays');
    await evaluate("mainFilm.pause()");
    console.log('PASS short overview, captions, return to full film and rapid switches');
    await evaluate("const overviewFilm = document.getElementById('overview-video'); const chapterMenu = document.getElementById('film-chapters')");
    assert(await evaluate("!overviewFilm.currentSrc"), 'extra films wait for a click');
    await evaluate("document.querySelector('#stories .stories-intro [data-open-overview=supplement] img').click()");
    await until("overviewFilm.currentTime > 0 && overviewFilm.currentSrc.endsWith('/overview.mp4')", 'supplement plays');
    await evaluate("document.querySelector('#overview-dialog [aria-label=\"English captions\"]').click()");
    await until("overviewFilm.textTracks[0].mode === 'showing' && overviewFilm.textTracks[0].cues?.length > 0", 'supplement captions');
    await evaluate("document.getElementById('close-overview').click()");
    await until("overviewFilm.paused", 'supplement pauses on close');
    await evaluate("document.querySelector('#obstacle #field img').click()");
    await until("overviewFilm.currentSrc.endsWith('/obstacle-long.mp4') && overviewFilm.duration === 55.5 && !overviewFilm.paused", 'continuous run plays from the obstacle demo');
    assert(await evaluate("chapterMenu.hidden && document.getElementById('film-transcript').hidden && !document.getElementById('run-note').hidden"), 'silent run shows the speed note without chapters or transcript');
    await evaluate("document.getElementById('close-overview').click()");
    await until("overviewFilm.paused", 'continuous run pauses on close');
    for (const [section, film, duration, count, at] of [['outcome-demo', 'experiments', 136, 7, 76], ['method', 'design', 481, 23, 229]]) {
      await evaluate(`document.querySelector('#${section} [data-open-overview="${film}"] img').click()`);
      await until(`overviewFilm.currentSrc.split('?')[0].endsWith('/${film}-en.mp4') && overviewFilm.duration === ${duration} && !overviewFilm.paused`, film + ' plays');
      assert(await evaluate(`overviewFilm.poster.endsWith('/${film}-en.webp')`));
      assert(await evaluate("!chapterMenu.hidden && !document.getElementById('film-transcript').hidden && document.getElementById('run-note').hidden"), 'narrated film restores chapters and transcript');
      assert.equal(await evaluate("chapterMenu.length"), count);
      assert(await evaluate("overviewFilm.textTracks.length === 0"), 'embedded captions only');
      assert(await evaluate(`document.getElementById('film-transcript').href.endsWith('/${film}-en.txt')`));
      await evaluate(`chapterMenu.value = '${at}'; chapterMenu.dispatchEvent(new Event('change'))`);
      await until(`!overviewFilm.seeking && overviewFilm.currentTime >= ${at} && overviewFilm.currentTime < ${at}+2`, film + ' chapter seek');
      await evaluate("document.getElementById('close-overview').click()");
      await until("overviewFilm.paused", film + ' pauses on close');
    }
    await cdp('Page.navigate', {url:`http://127.0.0.1:${server.address().port}/preview/desktop.html?device=mobile#gaze`});
    await until("document.getElementById('preview-frame')?.contentDocument?.getElementById('gaze-lab') && document.getElementById('preview-frame').contentWindow.innerWidth === 390", 'live mobile preview');
    await evaluate("document.querySelector('[data-view=b]').click()");
    await until("document.getElementById('preview-frame').contentWindow.innerWidth === 1440 && document.getElementById('preview-frame').contentDocument.querySelector('#top.cover-b')", 'desktop B from mobile preview');
    console.log('PASS English films, chapter selection and live device preview');
    assert.deepEqual(errors, []);
    console.log('PASS all real-media moment regressions; no JavaScript errors');
  } finally {
    ws?.close();chrome.kill('SIGTERM');server.closeAllConnections();server.close();await wait(300);fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(error => {console.error(error);process.exitCode=1;server.close();});
