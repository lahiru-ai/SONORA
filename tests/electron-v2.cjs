const { app, BrowserWindow, WebContentsView, session } = require('electron');
const { spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const fixtureDir = path.join(__dirname, 'fixtures-phase2');
const phase = process.env.SONORA_V2_PHASE || 'app';
const temp = process.env.SONORA_V2_TEMP || fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-v2-'));
const userData = process.env.SONORA_V2_USERDATA || path.join(temp, 'userdata');
const downloads = path.join(temp, 'downloads');
const resultPath =
  process.env.SONORA_V2_PHASE_RESULT || path.join(__dirname, `sonora-v2-${phase}-results.json`);

fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(downloads, { recursive: true });
app.setPath('userData', userData);
app.setPath('downloads', downloads);

// Load the production build exactly as `npm start` does.
require(path.join(root, 'dist-electron/main/index.js'));
const repos = require(path.join(root, 'dist-electron/database/repositories.js'));
const db = require(path.join(root, 'dist-electron/database/db.js'));
const importer = require(path.join(root, 'dist-electron/audio-import/importer.js'));
const media = require(path.join(root, 'dist-electron/media/ffmpeg.js'));

const results = [];
const errors = [];
const mark = (label) => console.log(`[phase:${phase}] ${label}`);
const record = (name, passed, detail = '') => results.push({ name, passed: Boolean(passed), detail });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let server;

async function waitFor(fn, label, timeout = 15000) {
  const until = Date.now() + timeout;
  let lastError = null;
  while (Date.now() < until) {
    try {
      if (await fn()) return true;
    } catch (error) {
      lastError = error;
    }
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

async function js(win, code, userGesture = false) {
  return win.webContents.executeJavaScript(code, userGesture);
}

async function bodyText(win) {
  return js(win, 'document.body.innerText');
}

async function waitForBody(win, needle, timeout = 15000) {
  return waitFor(async () => (await bodyText(win)).includes(needle), `body to contain ${needle}`, timeout);
}

async function clickExpression(win, expression) {
  const canScroll = await js(
    win,
    `(()=>{const el=(${expression}); if(!el) return false; el.scrollIntoView({block:'center', inline:'center'}); return true;})()`
  );
  if (!canScroll) throw new Error(`Element not found: ${expression}`);
  await wait(150);
  const point = await js(
    win,
    `(()=>{const el=(${expression}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,text:(el.textContent||'').trim().slice(0,80)};})()`
  );
  if (!point) throw new Error(`Element disappeared: ${expression}`);
  win.focus();
  const x = Math.round(point.x);
  const y = Math.round(point.y);
  win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
  win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  await wait(120);
  return point.text;
}

const buttonTextExpression = (text) =>
  `[...document.querySelectorAll('button')].find(b=>(b.textContent||'').trim()===${JSON.stringify(text)})`;
const buttonIncludesExpression = (text) =>
  `[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes(${JSON.stringify(text)}))`;
const titleExpression = (title) =>
  `[...document.querySelectorAll('[title]')].find(el=>el.getAttribute('title')===${JSON.stringify(title)})`;

async function clickText(win, text) {
  return clickExpression(win, buttonTextExpression(text));
}

async function clickTextIncludes(win, text) {
  return clickExpression(win, buttonIncludesExpression(text));
}

async function clickTitle(win, title) {
  return clickExpression(win, titleExpression(title));
}

async function clickNav(win, label) {
  return clickExpression(
    win,
    `[...document.querySelectorAll('aside button')].find(b=>(b.textContent||'').trim()===${JSON.stringify(label)})`
  );
}

async function clickCardAction(win, title) {
  return clickExpression(
    win,
    `(()=>{const h=[...document.querySelectorAll('h3')].find(x=>(x.textContent||'').trim()===${JSON.stringify(title)}); if(!h) return null; const card=h.closest('.group')||h.parentElement; return [...card.querySelectorAll('button')].find(b=>/Play|Resume/.test(b.textContent||''));})()`
  );
}

async function clickInView(wc, selector, win) {
  await wc.executeJavaScript(
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(el) el.scrollIntoView({block:'center',inline:'center'});})()`
  );
  await wait(150);
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
  }
  wc.focus();
  await wait(100);
  // Synthetic OS-level input into a WebContentsView is unreliable on some
  // Windows sessions; a user-gesture DOM click exercises the same navigation,
  // download-blocking, and fullscreen paths deterministically.
  await wc.executeJavaScript(
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el) throw new Error('Remote element not found'); el.click();})()`,
    true
  );
  await wait(300);
}

async function nativeClickInView(wc, selector, win) {
  await wc.executeJavaScript(
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(el) el.scrollIntoView({block:'center',inline:'center'});})()`
  );
  await wait(150);
  const point = await wc.executeJavaScript(
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()`
  );
  if (!point) throw new Error(`Remote element not found: ${selector}`);
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
  }
  wc.focus();
  await wait(150);
  const x = Math.round(point.x * (wc.getZoomFactor() || 1));
  const y = Math.round(point.y * (wc.getZoomFactor() || 1));
  wc.sendInputEvent({ type: 'mouseMove', x, y });
  await wait(30);
  wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  await wait(30);
  wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  await wait(300);
}

async function setField(win, selector, value, kind = 'input') {
  const proto = kind === 'select' ? 'HTMLSelectElement' : 'HTMLInputElement';
  const eventName = kind === 'select' ? 'change' : 'input';
  const ok = await js(
    win,
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false;
      const setter=Object.getOwnPropertyDescriptor(${proto}.prototype,'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event(${JSON.stringify(eventName)},{bubbles:true}));
      return true;})()`
  );
  if (!ok) throw new Error(`Input not found: ${selector}`);
  await wait(120);
}

function startServer(port = 0) {
  let pageOneLoads = 0;
  const fixture = (name) => path.join(fixtureDir, name);

  server = http.createServer((req, res) => {
    const parsed = new URL(req.url, 'http://127.0.0.1');
    const pathname = parsed.pathname;

    if (pathname === '/') {
      pageOneLoads += 1;
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': 'sonora_session=persisted; Max-Age=3600; Path=/; SameSite=Lax',
      });
      res.end(`<!doctype html><html><head><title>Page One</title></head><body>
        <h1>Controlled Page One</h1>
        <a href="/two" id="two">Go to page two</a>
        <a href="file:///C:/Windows/win.ini" id="evil">Unsupported link</a>
        <button id="fs" style="margin-top:20px">Fullscreen video</button>
        <video id="v" width="320" height="180" muted src="/media/test.mp4"></video>
        <audio id="a" src="/media/test.mp3"></audio>
        <script>
          window.remoteProbe={api:typeof window.sonoraAPI,require:typeof window.require,process:typeof window.process,ipc:typeof window.ipcRenderer};
          window.fsState={clicks:0,result:null,error:null};
          document.getElementById('fs').addEventListener('click', () => {
            window.fsState.clicks++;
            document.getElementById('v').requestFullscreen()
              .then(() => { window.fsState.result = 'ok'; })
              .catch((error) => { window.fsState.error = error.name + ': ' + error.message; });
          });
        </script>
      </body></html>`);
      return;
    }

    if (pathname === '/two') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><head><title>Page Two</title></head><body><h1>Second Page</h1></body></html>');
      return;
    }

    if (pathname === '/reload-count') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ pageOneLoads }));
      return;
    }

    if (pathname === '/slow') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.write('<title>Slow Page</title>');
      let count = 0;
      const timer = setInterval(() => {
        if (++count > 100) {
          clearInterval(timer);
          res.end('</body>');
        } else {
          res.write('x'.repeat(16384));
        }
      }, 100);
      req.on('close', () => clearInterval(timer));
      return;
    }

    if (pathname.startsWith('/media/')) {
      const file = fixture(path.basename(pathname));
      if (!fs.existsSync(file)) {
        res.writeHead(404).end('missing');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      const mime =
        ext === '.mp4' ? 'video/mp4' : ext === '.webm' ? 'video/webm' : 'audio/mpeg';
      const stat = fs.statSync(file);
      const range = req.headers.range;
      if (range && /^bytes=\d+-\d*$/.test(range)) {
        const [, startRaw, endRaw] = /^bytes=(\d+)-(\d*)$/.exec(range);
        const start = Number(startRaw);
        const end = endRaw ? Math.min(Number(endRaw), stat.size - 1) : stat.size - 1;
        if (start >= stat.size || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': mime,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
        });
        fs.createReadStream(file, { start, end }).pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
        });
        fs.createReadStream(file).pipe(res);
      }
      return;
    }

    if (pathname === '/download/test.mp3') {
      const file = fixture('test.mp3');
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': 'attachment; filename="blocked-test.mp3"',
        'Content-Length': fs.statSync(file).size,
      });
      fs.createReadStream(file).pipe(res);
      return;
    }

    res.writeHead(404).end('not found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server.address().port));
  });
}

function makeLongVideo(targetPath) {
  const ffmpeg = media.resolveFfmpegPath();
  if (!ffmpeg) return null;
  const result = spawnSync(
    ffmpeg,
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=320x180:rate=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=44100',
      '-t',
      '12',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      targetPath,
    ],
    { windowsHide: true, timeout: 30000, encoding: 'utf-8' }
  );
  return result.status === 0 && fs.existsSync(targetPath) ? ffmpeg : null;
}

async function getMainWindow() {
  return waitFor(() => BrowserWindow.getAllWindows()[0], 'main window', 15000).then(() =>
    BrowserWindow.getAllWindows()[0]
  );
}

async function getBrowserView(win) {
  return win.contentView.children.find((child) => child instanceof WebContentsView);
}

async function runAppPhase() {
  const port = await startServer();
  const base = `http://127.0.0.1:${port}`;
  const win = await getMainWindow();
  await waitForBody(win, 'Home', 20000);
  await wait(1000);

  record(
    'Electron runtime uses the installed native ABI',
    process.versions.modules === '132',
    `Electron=${process.versions.electron}; Node=${process.versions.node}; ABI=${process.versions.modules}`
  );

  const tables = db
    .getDatabase()
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all()
    .map((row) => row.name);
  record(
    'Fresh v5 database has no download tables',
    !tables.includes('download_history') && !tables.includes('browser_downloads'),
    tables.join(', ')
  );

  const sidebar = await js(win, "document.querySelector('aside').innerText");
  const requiredSections = [
    'Home',
    'Music Library',
    'Video Library',
    'Web Player',
    'Playlists',
    'Favourites',
    'Recently Played',
    'Settings',
  ];
  record(
    'Sidebar exposes the eight required sections',
    requiredSections.every((label) => sidebar.includes(label)),
    sidebar.replace(/\n/g, ' | ')
  );

  const homeText = await bodyText(win);
  record(
    'No download manager or web-downloader UI is present',
    !/Web Downloader|Download Manager|download queue|download history/i.test(homeText),
    homeText.slice(0, 120).replace(/\n/g, ' | ')
  );

  // Import the supplied fixtures plus a longer generated clip for resume testing.
  const longVideo = path.join(temp, 'resume-video.mp4');
  const hasLongVideo = Boolean(makeLongVideo(longVideo));
  const importFiles = ['test.mp3', 'test.mp4', 'test.webm'].map((name) =>
    path.join(fixtureDir, name)
  );
  if (hasLongVideo) importFiles.push(longVideo);
  const imported = await importer.importMediaFiles(importFiles);
  record(
    'Import local MP3, MP4, WebM and generated MP4',
    imported.imported === importFiles.length && imported.failed === 0,
    JSON.stringify({
      imported: imported.imported,
      failed: imported.failed,
      errors: imported.errors,
      titles: imported.tracks.map((track) => track.title),
    })
  );

  const audio = imported.tracks.find((track) => track.media_type === 'audio');
  const videos = imported.tracks.filter((track) => track.media_type === 'video');
  record(
    'Audio metadata and duration extracted',
    Boolean(audio && audio.duration > 2 && ['MP3', 'MPEG'].includes(String(audio.format).toUpperCase())),
    audio
      ? `${audio.title}; ${audio.duration.toFixed(2)}s; ${audio.format}; ${audio.bitrate}kbps`
      : 'no audio track'
  );
  record(
    'Video metadata, dimensions and generated thumbnail',
    videos.length >= 2 &&
      videos.every(
        (video) =>
          video.duration > 0 &&
          video.width > 0 &&
          video.height > 0 &&
          Boolean(video.video_codec) &&
          Boolean(video.artwork_path) &&
          fs.existsSync(video.artwork_path)
      ),
    videos
      .map(
        (video) =>
          `${video.title}: ${video.duration.toFixed(2)}s ${video.width}x${video.height} ${video.video_codec}/${video.audio_codec} thumb=${Boolean(video.artwork_path)}`
      )
      .join(' | ')
  );
  record(
    'Import history recorded for every media file',
    repos.getImportHistory(20).filter((item) => item.status === 'imported').length >= importFiles.length,
    `${repos.getImportHistory(20).length} history rows`
  );

  await win.webContents.reload();
  await waitForBody(win, 'Home', 20000);
  await waitFor(
    async () => {
      const text = await bodyText(win);
      return (
        text.includes('Recently Added') &&
        text.includes('Recent Imports') &&
        text.includes(audio?.title || 'audio-test')
      );
    },
    'Home to refresh imported media',
    30000
  );
  const refreshedHome = await bodyText(win);
  record(
    'Home shows imported media and recent imports',
    refreshedHome.includes(audio?.title || 'audio-test') &&
      refreshedHome.includes(videos[0]?.title || 'test') &&
      refreshedHome.includes('Recent Imports'),
    refreshedHome.slice(0, 200).replace(/\n/g, ' | ')
  );

  // --- Music library and playback ---
  await clickNav(win, 'Music Library');
  await waitForBody(win, 'Music Library');
  await waitFor(async () => (await bodyText(win)).includes(audio.title), 'audio row');
  await clickText(win, 'Play All');
  await waitFor(
    async () => Number(await js(win, "document.querySelector('footer input[type=range]').value")) > 0.35,
    'audio playback progress',
    10000
  );
  const footerText = await js(win, "document.querySelector('footer').innerText");
  record(
    'Local audio plays through the sonora-media protocol',
    footerText.includes(audio.title),
    footerText.split('\n').slice(0, 4).join(' | ')
  );

  await clickTitle(win, 'Play / Pause (Space)');
  await wait(800);
  const pausedAt = Number(await js(win, "document.querySelector('footer input[type=range]').value"));
  await wait(800);
  const stillPausedAt = Number(await js(win, "document.querySelector('footer input[type=range]').value"));
  record(
    'Audio play/pause works',
    Math.abs(stillPausedAt - pausedAt) < 0.1,
    `paused at ${pausedAt.toFixed(2)}s; still ${stillPausedAt.toFixed(2)}s after 0.8s`
  );

  await setField(win, "footer input[type=range]", '2');
  await wait(300);
  const seeked = Number(await js(win, "document.querySelector('footer input[type=range]').value"));
  record('Audio seek updates playback position', seeked >= 1.9 && seeked <= 2.2, `${seeked.toFixed(2)}s`);

  await setField(win, 'footer input[type=range][step="0.01"]', '0.3');
  await waitFor(
    () => Math.abs(Number(repos.getAllSettings().defaultVolume) - 0.3) < 0.02,
    'volume persisted'
  );
  record('Audio volume control persists', true, `defaultVolume=${repos.getAllSettings().defaultVolume}`);

  await clickTitle(win, 'Shuffle (Ctrl+S)');
  await waitFor(() => repos.getAllSettings().shuffle === true, 'shuffle setting');
  await clickTitle(win, 'Repeat: off');
  await waitFor(() => repos.getAllSettings().repeatMode === 'all', 'repeat setting');
  record(
    'Shuffle and repeat toggle and persist',
    repos.getAllSettings().shuffle === true && repos.getAllSettings().repeatMode === 'all',
    `shuffle=${repos.getAllSettings().shuffle}; repeat=${repos.getAllSettings().repeatMode}`
  );

  await clickTitle(win, 'Add to Favorites');
  await waitFor(() => repos.getFavorites().length > 0, 'favorite row');
  record('Favourites update from the player', repos.getFavorites().length > 0, `${repos.getFavorites().length} favorite(s)`);

  // --- Video library and playback ---
  await clickNav(win, 'Video Library');
  await waitForBody(win, 'Video Library');
  await waitFor(async () => (await bodyText(win)).includes(videos[0].title), 'video cards');
  const videoLibraryText = await bodyText(win);
  const thumbCount = await js(win, "document.querySelectorAll('main img').length");
  record(
    'Video Library renders imported videos and thumbnails',
    videoLibraryText.includes(videos[0].title) && thumbCount >= 2,
    `${thumbCount} thumbnails; ${videoLibraryText.split('\n').slice(0, 5).join(' | ')}`
  );
  record(
    'Video Library has no download actions',
    !/Web Downloader|Download Manager|Download Video/i.test(videoLibraryText),
    videoLibraryText.slice(0, 120).replace(/\n/g, ' | ')
  );

  const targetVideo = videos.find((video) => video.title === 'resume-video') || videos[0];
  await clickCardAction(win, targetVideo.title);
  await waitForBody(win, 'Back to Video Library');
  await waitFor(
    () => js(win, "(document.querySelector('video')?.readyState || 0) >= 2"),
    'video metadata'
  );
  const videoStart = Number(await js(win, "document.querySelector('video').currentTime || 0"));
  const initiallyPaused = await js(win, "document.querySelector('video').paused");
  if (initiallyPaused) await clickTitle(win, 'Play / Pause (Space)');
  await waitFor(
    async () => {
      const state = await js(
        win,
        "(()=>{const v=document.querySelector('video');return {paused:v.paused,time:v.currentTime};})()"
      );
      return !state.paused && state.time > videoStart + 0.2;
    },
    'video playback progress',
    10000
  );
  const videoState = await js(
    win,
    "(()=>{const v=document.querySelector('video');return {paused:v.paused,time:v.currentTime,duration:v.duration,width:v.videoWidth,height:v.videoHeight,error:v.error&&v.error.code,rate:v.playbackRate};})()"
  );
  record(
    'Local video plays with the native HTML5 player',
    !videoState.paused &&
      videoState.time > 0 &&
      videoState.width > 0 &&
      videoState.height > 0 &&
      !videoState.error,
    JSON.stringify(videoState)
  );

  await setField(win, 'select[title="Playback Speed"]', '1.5', 'select');
  const rate = await js(win, "document.querySelector('video').playbackRate");
  record('Video playback speed changes', Math.abs(rate - 1.5) < 0.01, `${rate}x`);

  await setField(win, 'main input[type=range]', '2');
  await wait(300);
  const seekedTo = await js(win, "document.querySelector('video').currentTime");
  record(
    'Video seek updates playback position',
    seekedTo >= 1.8 && seekedTo <= 3,
    `${Number(seekedTo).toFixed(2)}s`
  );

  await clickTitle(win, 'Mute (M)');
  const muted = await js(win, "document.querySelector('video').muted");
  await clickTitle(win, 'Mute (M)');
  record('Video mute toggles', muted === true, `muted=${muted}`);

  await js(win, "(()=>{const v=document.querySelector('video'); v.currentTime=5.2; v.pause(); return true;})()");
  await waitFor(
    () => Number(repos.getAllSettings().videoPositions[String(targetVideo.id)] || 0) >= 4,
    'video resume position persisted',
    5000
  );
  const savedPosition = Number(repos.getAllSettings().videoPositions[String(targetVideo.id)] || 0);
  record('Video progress is saved for resume', savedPosition >= 4, `${savedPosition}s saved`);

  await clickTitle(win, 'Fullscreen (F)');
  await waitFor(() => win.isFullScreen(), 'video window fullscreen', 5000);
  await clickTitle(win, 'Fullscreen (F)');
  await waitFor(() => !win.isFullScreen(), 'leaving video fullscreen', 5000);
  record('Local video fullscreen enters and exits', true, 'window fullscreen toggled both ways');

  await clickText(win, 'Back to Video Library');
  await waitForBody(win, 'Video Library');
  await clickCardAction(win, targetVideo.title);
  await waitFor(
    () => js(win, "(document.querySelector('video')?.currentTime || 0) >= 4.5"),
    'video resume position applied',
    8000
  );
  const resumedAt = await js(win, "document.querySelector('video').currentTime");
  record('Video resumes from the saved position', resumedAt >= 4.5, `${resumedAt.toFixed(2)}s`);
  await clickTitle(win, 'Play / Pause (Space)');
  await js(win, "document.querySelector('video').pause();");
  await clickText(win, 'Back to Video Library');
  await waitForBody(win, 'Video Library');

  // Store the media identity and port early so restart checks still have the
  // context they need if a later Web Player interaction fails.
  fs.writeFileSync(
    path.join(temp, 'phase1-context.json'),
    JSON.stringify(
      {
        port,
        targetVideoId: targetVideo.id,
        targetVideoTitle: targetVideo.title,
        audioTitle: audio.title,
        savedPosition,
      },
      null,
      2
    )
  );

  // --- Web Player ---
  mark('web player start');
  await clickNav(win, 'Web Player');
  await waitForBody(win, 'Web Player');
  const view = await getBrowserView(win);
  if (!view) throw new Error('WebContentsView was not created');
  const wc = view.webContents;
  await waitFor(
    () => {
      const bounds = view.getBounds();
      return bounds.width > 0 && bounds.height > 0;
    },
    'WebContentsView bounds'
  );

  await setField(win, 'input[placeholder^="Enter or paste"]', `${base}/`);
  await clickText(win, 'Go');
  await waitFor(() => wc.getURL() === `${base}/` && wc.getTitle() === 'Page One', 'Web Player navigation', 15000);
  const addressValue = await js(win, 'document.querySelector(\'input[placeholder^="Enter or paste"]\').value');
  record(
    'URL entry navigates the isolated Web Player',
    addressValue === `${base}/` && wc.getURL() === `${base}/`,
    `${wc.getTitle()} — ${wc.getURL()}`
  );

  const probe = await wc.executeJavaScript('window.remoteProbe');
  record(
    'Remote page receives no SONORA preload or Node globals',
    probe.api === 'undefined' &&
      probe.require === 'undefined' &&
      probe.process === 'undefined' &&
      probe.ipc === 'undefined',
    JSON.stringify(probe)
  );

  await waitFor(() => repos.getAllSettings().recentSites.length > 0, 'recent website persisted');
  record(
    'Visited websites are persisted for Home',
    repos.getAllSettings().recentSites.some((site) => site.url === `${base}/`),
    JSON.stringify(repos.getAllSettings().recentSites.slice(0, 2))
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    await clickInView(wc, '#two', win);
    try {
      await waitFor(() => wc.getURL() === `${base}/two`, 'navigate to page two', 3000);
      break;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  const controlEnabled = (title) =>
    js(
      win,
      `(()=>{const b=[...document.querySelectorAll('[title]')].find(el=>el.getAttribute('title')===${JSON.stringify(title)});return !!b && !b.disabled;})()`
    );
  await waitFor(() => controlEnabled('Back'), 'Back control enabled');
  await clickTitle(win, 'Back');
  await waitFor(() => wc.getURL() === `${base}/`, 'browser back');
  await waitFor(() => controlEnabled('Forward'), 'Forward control enabled');
  await clickTitle(win, 'Forward');
  await waitFor(() => wc.getURL() === `${base}/two`, 'browser forward');
  const countBefore = JSON.parse(await (await fetch(`${base}/reload-count`)).text()).pageOneLoads;
  await waitFor(() => controlEnabled('Back'), 'Back control enabled before reload');
  await clickTitle(win, 'Back');
  await waitFor(() => wc.getURL() === `${base}/`, 'back before reload');
  await clickTitle(win, 'Reload');
  await waitFor(async () => {
    const count = JSON.parse(await (await fetch(`${base}/reload-count`)).text()).pageOneLoads;
    return count > countBefore;
  }, 'browser reload');
  record('Web Player back, forward and reload work', true, 'navigation history + reload verified');

  await js(win, `void window.sonoraAPI.browserNavigate(${JSON.stringify(`${base}/slow`)}).catch(()=>{});`);
  await waitFor(
    () =>
      js(
        win,
        "!![...document.querySelectorAll('[title]')].find(el=>el.getAttribute('title')==='Stop')"
      ),
    'Web Player stop control',
    5000
  );
  await clickTitle(win, 'Stop');
  await waitFor(() => !wc.isLoading(), 'stopping slow navigation', 8000);
  record('Web Player stop aborts a loading page', !wc.isLoading(), `loading=${wc.isLoading()}`);
  await wc.loadURL(`${base}/`).catch(() => {});

  await clickTitle(win, 'Zoom in');
  await clickTitle(win, 'Zoom in');
  await waitFor(() => wc.getZoomFactor() > 1.1, 'browser zoom in');
  await waitFor(() => Number(repos.getAllSettings().browserZoom) > 0, 'zoom persistence');
  const zoomFactor = wc.getZoomFactor();
  await clickTitle(win, 'Reset zoom');
  await waitFor(() => Math.abs(wc.getZoomFactor() - 1) < 0.01, 'browser zoom reset');
  const resetFactor = wc.getZoomFactor();
  await clickTitle(win, 'Zoom in');
  await waitFor(
    () => Math.abs(Number(repos.getAllSettings().browserZoom) - 0.5) < 0.01,
    'zoom preference saved for restart'
  );
  record(
    'Web Player zoom works and persists',
    zoomFactor > 1.1 && Math.abs(resetFactor - 1) < 0.01,
    `zoomed to ${zoomFactor.toFixed(2)}x; reset to ${resetFactor.toFixed(2)}x; saved level=${repos.getAllSettings().browserZoom}`
  );

  await clickTitle(win, 'Window fullscreen');
  await waitFor(() => win.isFullScreen(), 'web window fullscreen', 5000);
  await clickTitle(win, 'Window fullscreen');
  await waitFor(() => !win.isFullScreen(), 'leaving web window fullscreen', 5000);
  record('Web Player window fullscreen toggles', true, 'window fullscreen toggled both ways');

  const javascriptRejected = await js(
    win,
    "window.sonoraAPI.browserNavigate('javascript:alert(1)').then(()=>false).catch(()=>true)"
  );
  const fileRejected = await js(
    win,
    "window.sonoraAPI.browserNavigate('file:///C:/Windows/win.ini').then(()=>false).catch(()=>true)"
  );
  record(
    'Unsupported URL protocols are rejected',
    javascriptRejected === true && fileRejected === true,
    `javascript=${javascriptRejected}; file=${fileRejected}`
  );

  await clickInView(wc, '#evil', win);
  await wait(500);
  mark('evil link blocked');
  record(
    'Remote file:// navigation is blocked',
    wc.getURL().startsWith(base),
    `page remained at ${wc.getURL()}`
  );

  const permission = await wc.executeJavaScript('Notification.requestPermission()', true);
  record('Remote permission requests are denied', permission === 'denied', `Notification=${permission}`);
  mark('permission test complete');

  // A blocked file:// navigation can interrupt in-flight media loads, so give
  // the page a clean load before checking HTML5 audio/video playback.
  mark('reloading before media playback');
  void wc.loadURL(`${base}/`).catch(() => {});
  await waitFor(
    () => wc.getURL() === `${base}/` && !wc.isLoading(),
    'Web Player reload before media playback',
    15000
  );
  await wait(500);
  mark('media reload complete');
  win.show();
  win.focus();
  wc.focus();
  await wait(500);

  const videoPlayback = await wc.executeJavaScript(
    `(async()=>{try{const v=document.querySelector('#v');if(!v)return {playing:false,duration:0,time:0,error:'missing-video'};if(v.readyState<1)await Promise.race([new Promise(r=>v.addEventListener('loadedmetadata',r,{once:true})),new Promise(r=>setTimeout(r,5000))]);v.muted=false;v.volume=0.05;let playError=null;for(let attempt=0;attempt<3;attempt++){try{await v.play();playError=null;break;}catch(error){playError=String((error&&error.name)||error);await new Promise(r=>setTimeout(r,400));}}await new Promise(r=>setTimeout(r,800));const playing=!v.paused&&v.currentTime>0;const duration=v.duration;const time=v.currentTime;v.pause();return {playing,duration,time,error:playError,mediaError:v.error&&v.error.code,paused:v.paused,ended:v.ended,seeking:v.seeking,readyState:v.readyState,networkState:v.networkState,visibility:document.visibilityState,hasFocus:document.hasFocus()};}catch(error){return {playing:false,duration:0,time:0,error:String((error&&error.name)||error)};}})()`,
    true
  );
  record(
    'HTML5 video plays in the Web Player',
    videoPlayback.playing && videoPlayback.duration > 2 && !videoPlayback.error,
    JSON.stringify(videoPlayback)
  );
  mark('video playback checked');

  const audioPlayback = await wc.executeJavaScript(
    `(async()=>{try{const a=document.querySelector('#a');if(!a)return {playing:false,duration:0,error:'missing-audio'};if(a.readyState<1)await Promise.race([new Promise(r=>a.addEventListener('loadedmetadata',r,{once:true})),new Promise(r=>setTimeout(r,5000))]);a.currentTime=0;const outcome=await Promise.race([a.play().then(()=>({error:null})).catch(error=>({error:String((error&&error.name)||error)})),new Promise(r=>setTimeout(()=>r({error:'play-timeout'}),5000))]);await new Promise(r=>setTimeout(r,500));const playing=!a.paused&&a.currentTime>0;const duration=a.duration;a.pause();return {playing,duration,error:outcome.error,readyState:a.readyState,networkState:a.networkState};}catch(error){return {playing:false,duration:0,error:String((error&&error.name)||error)};}})()`,
    true
  );
  record(
    'HTML5 audio plays in the Web Player',
    audioPlayback.playing && audioPlayback.duration > 2 && !audioPlayback.error,
    JSON.stringify(audioPlayback)
  );
  mark('audio playback checked');

  let htmlFullscreen = false;
  let htmlFullscreenLeft = false;
  wc.once('enter-html-full-screen', () => {
    htmlFullscreen = true;
  });
  wc.once('leave-html-full-screen', () => {
    htmlFullscreenLeft = true;
  });
  await wc.executeJavaScript("document.getElementById('fs').scrollIntoView({block:'center'})");
  await wait(300);
  mark('clicking html fullscreen');
  const fsGeometry = await wc.executeJavaScript(
    "(()=>{const r=document.getElementById('fs').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,innerHeight,scrollY};})()"
  );
  await nativeClickInView(wc, '#fs', win);
  mark('fullscreen click sent');
  try {
    await waitFor(() => htmlFullscreen || win.isFullScreen(), 'HTML5 fullscreen', 5000);
  } catch {
    // Evaluated below with an explicit failure.
  }
  const fullscreenEntered = htmlFullscreen || win.isFullScreen();
  // Awaiting renderer JS while Chromium is mid-fullscreen can stall in
  // Electron 34, so exit with a key event and verify through main-process state.
  if (htmlFullscreen) {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    await wait(1000);
  }
  if (win.isFullScreen()) await win.setFullScreen(false);
  await wait(500);
  record(
    'HTML5 video fullscreen works in the Web Player',
    fullscreenEntered,
    JSON.stringify({
      htmlFullscreen,
      htmlFullscreenLeft,
      windowFullscreen: win.isFullScreen(),
      fsGeometry,
    })
  );
  mark('html fullscreen checked');

  await wc.loadURL(`${base}/`).catch(() => {});
  await waitFor(() => wc.getURL() === `${base}/`, 'back to page one');
  mark('after back to page one');
  const cookie = await session
    .fromPartition('persist:sonora-browser')
    .cookies.get({ name: 'sonora_session' });
  record(
    'Web Player keeps cookies in the persistent partition',
    cookie.length === 1 && cookie[0].value === 'persisted',
    JSON.stringify(cookie.map((item) => ({ domain: item.domain, value: item.value, persistent: item.persistent })))
  );

  await wc.loadURL(`${base}/download/test.mp3`).catch(() => {});
  await wait(1500);
  mark('download navigation attempted');
  const downloaded = fs.readdirSync(downloads);
  record(
    'Site-initiated downloads are blocked',
    downloaded.length === 0,
    downloaded.length ? downloaded.join(', ') : 'downloads directory is empty'
  );
  await wc.loadURL(`${base}/`).catch(() => {});
  await waitFor(() => wc.getURL() === `${base}/`, 'return to page one after download test');
  await waitFor(
    () => repos.getAllSettings().lastWebUrl === `${base}/`,
    'last website persisted before restart'
  );

  await clickNav(win, 'Home');
  await waitForBody(win, 'Recently Opened Websites');
  const homeAfter = await bodyText(win);
  record(
    'Home shows recently opened websites and recently played media',
    homeAfter.includes('Recently Opened Websites') &&
      homeAfter.includes('Recently Played Music') &&
      homeAfter.includes('Recently Played Videos'),
    homeAfter.match(/Recently Opened Websites[\s\S]{0,160}/)?.[0]?.replace(/\n/g, ' | ') || ''
  );

  // --- Exclusive Audio Coordination E2E (SONORA 2.0.1) ---
  mark('starting exclusive audio coordination tests');
  const isMusicPlaying = () =>
    js(win, `Boolean(document.querySelector('footer button[title="Play / Pause (Space)"] svg.lucide-pause'))`);

  // 1. Web Player start page hides WebContentsView so it does not overlap UI
  await clickNav(win, 'Web Player');
  await waitForBody(win, 'Web Player');
  await clickTitle(win, 'Start Page');
  await waitFor(() => !view.getVisible(), 'WebContentsView hidden on Start Page', 5000);
  record(
    'Web Player start page hides WebContentsView',
    !view.getVisible(),
    `visible=${view.getVisible()}`
  );

  // Navigate back to test page
  await wc.loadURL(`${base}/`);
  await waitFor(() => wc.getURL() === `${base}/`, 'return to page one for audio coordination');
  await wait(400);

  // 2. Music -> Web audio: starting Web audio pauses local music
  if (!(await isMusicPlaying())) {
    await clickTitle(win, 'Play / Pause (Space)');
    await waitFor(isMusicPlaying, 'local music playing before web audio', 5000);
  }
  await wc.executeJavaScript(
    `(()=>{const a=document.querySelector('#a'); a.loop=true; a.currentTime=0; return a.play();})()`,
    true
  );
  await waitFor(async () => !(await isMusicPlaying()), 'local music paused when web audio started', 8000);
  const webAudioStillPlaying = await wc.executeJavaScript(
    `(()=>{const a=document.querySelector('#a'); return Boolean(a && !a.paused && !a.ended);})()`
  );
  record(
    'Exclusive audio: Music -> Web audio pauses local music',
    !(await isMusicPlaying()) && webAudioStillPlaying,
    `musicPlaying=${await isMusicPlaying()}; webAudioPlaying=${webAudioStillPlaying}`
  );

  // 3. Manual pause of Web audio does NOT auto-resume local music
  await wc.executeJavaScript(`document.querySelector('#a').pause()`, true);
  await wait(700);
  record(
    'Exclusive audio: manual Web pause does not auto-resume music',
    !(await isMusicPlaying()),
    `musicPlaying=${await isMusicPlaying()}`
  );

  // 4. Web audio -> Music: starting local music pauses Web audio
  await wc.executeJavaScript(
    `(()=>{const a=document.querySelector('#a'); a.loop=true; a.currentTime=0; return a.play();})()`,
    true
  );
  await waitFor(() => wc.isCurrentlyAudible(), 'web audio audible before music play', 8000);
  await clickTitle(win, 'Play / Pause (Space)');
  await waitFor(isMusicPlaying, 'local music started over web audio', 5000);
  await wait(300);
  const webAudioPausedAfterMusic = await wc.executeJavaScript(
    `(()=>{const a=document.querySelector('#a'); return Boolean(a && a.paused);})()`
  );
  record(
    'Exclusive audio: Web audio -> Music pauses web audio',
    (await isMusicPlaying()) && webAudioPausedAfterMusic,
    `musicPlaying=${await isMusicPlaying()}; webAudioPaused=${webAudioPausedAfterMusic}`
  );

  // 5. Music -> Web video (unmuted) and Web video -> Music
  await wc.executeJavaScript(
    `(()=>{const v=document.querySelector('#v'); v.muted=false; v.loop=true; v.currentTime=0; return v.play();})()`,
    true
  );
  await waitFor(async () => !(await isMusicPlaying()), 'local music paused when web video started', 8000);
  const webVideoPlaying = await wc.executeJavaScript(
    `(()=>{const v=document.querySelector('#v'); return Boolean(v && !v.paused && !v.ended);})()`
  );
  await clickTitle(win, 'Play / Pause (Space)');
  await waitFor(isMusicPlaying, 'local music resumed over web video', 5000);
  await wait(300);
  const webVideoPausedAfterMusic = await wc.executeJavaScript(
    `(()=>{const v=document.querySelector('#v'); return Boolean(v && v.paused);})()`
  );
  record(
    'Exclusive audio: Music <-> Web video mutual exclusion',
    webVideoPlaying && (await isMusicPlaying()) && webVideoPausedAfterMusic,
    `webVideoWasPlaying=${webVideoPlaying}; webVideoPausedAfterMusic=${webVideoPausedAfterMusic}`
  );

  // 6. Browser navigation while Web audio is playing clears audible state cleanly
  await wc.executeJavaScript(
    `(()=>{const a=document.querySelector('#a'); a.loop=true; return a.play();})()`,
    true
  );
  await waitFor(() => wc.isCurrentlyAudible(), 'web audio audible before navigation', 8000);
  await wc.loadURL(`${base}/two`);
  await waitFor(() => wc.getURL() === `${base}/two`, 'navigated to page two');
  await waitFor(() => !wc.isCurrentlyAudible(), 'audible cleared after navigation', 5000);
  record(
    'Exclusive audio: navigation clears web audible without auto-resuming music',
    !wc.isCurrentlyAudible() && !(await isMusicPlaying()),
    `audible=${wc.isCurrentlyAudible()}; musicPlaying=${await isMusicPlaying()}`
  );

  // Return to page one so restart phase sees lastWebUrl = base/
  await wc.loadURL(`${base}/`);
  await waitFor(() => wc.getURL() === `${base}/`, 'restored page one before video tests');
  await waitFor(() => repos.getAllSettings().lastWebUrl === `${base}/`, 'lastWebUrl persisted');

  // 7. Music -> Local Video and Local Video -> Music
  if (!(await isMusicPlaying())) {
    await clickTitle(win, 'Play / Pause (Space)');
    await waitFor(isMusicPlaying, 'local music playing before local video', 5000);
  }
  await clickNav(win, 'Video Library');
  await waitForBody(win, targetVideo.title);
  await clickCardAction(win, targetVideo.title);
  await waitForBody(win, 'Up Next');
  await waitFor(
    () => js(win, `Boolean(document.querySelector('video') && !document.querySelector('video').paused)`),
    'local video playing',
    8000
  );
  const musicPausedByVideo = !(await isMusicPlaying());
  await clickExpression(win, `document.querySelector('footer button[title="Play / Pause (Space)"]')`);
  await waitFor(isMusicPlaying, 'local music started while on video player', 5000);
  await wait(250);
  const videoPausedByMusic = await js(
    win,
    `Boolean(document.querySelector('video') && document.querySelector('video').paused)`
  );
  record(
    'Exclusive audio: Music <-> Local Video mutual exclusion',
    musicPausedByVideo && (await isMusicPlaying()) && videoPausedByMusic,
    `musicPausedByVideo=${musicPausedByVideo}; videoPausedByMusic=${videoPausedByMusic}`
  );
  await clickExpression(win, `document.querySelector('footer button[title="Play / Pause (Space)"]')`); // pause music cleanly
  mark('exclusive audio coordination tests complete');

  // Verify About SONORA version in Settings
  await clickNav(win, 'Settings');
  await waitForBody(win, 'SONORA v1.0.0');
  const settingsBody = await bodyText(win);
  record(
    'Settings About section displays SONORA v1.0.0',
    settingsBody.includes('SONORA v1.0.0') && settingsBody.includes('Version 1.0.0'),
    settingsBody.match(/ABOUT SONORA[\s\S]{0,120}/i)?.[0]?.replace(/\n/g, ' | ') || ''
  );

  await session.fromPartition('persist:sonora-browser').cookies.flushStore();
  mark('writing phase1 context');
  fs.writeFileSync(
    path.join(temp, 'phase1-context.json'),
    JSON.stringify(
      {
        port,
        targetVideoId: targetVideo.id,
        targetVideoTitle: targetVideo.title,
        audioTitle: audio.title,
        savedPosition,
      },
      null,
      2
    )
  );
}

async function runRestartPhase() {
  const win = await getMainWindow();
  await waitForBody(win, 'Home', 20000);
  await wait(1500);

  const contextPath = path.join(temp, 'phase1-context.json');
  const context = fs.existsSync(contextPath)
    ? JSON.parse(fs.readFileSync(contextPath, 'utf8'))
    : {};
  const port = await startServer(context.port || 0);
  const base = `http://127.0.0.1:${port}`;
  const tracks = repos.getAllTracks();
  const settings = repos.getAllSettings();
  const footer = await js(win, "document.querySelector('footer')?.innerText || ''");
  const body = await bodyText(win);

  record(
    'Library survives a full application restart',
    tracks.length >= 4 && tracks.some((track) => track.media_type === 'video'),
    `${tracks.length} tracks (${tracks.filter((track) => track.media_type === 'video').length} videos)`
  );
  record(
    'Home renders after restart',
    body.includes('Recently Added') && body.includes(context.audioTitle || 'test'),
    body.slice(0, 160).replace(/\n/g, ' | ')
  );
  record(
    'Video resume position survives restart',
    context.targetVideoId &&
      Number(settings.videoPositions[String(context.targetVideoId)] || 0) >= 4,
    JSON.stringify({
      target: context.targetVideoTitle,
      saved: settings.videoPositions[String(context.targetVideoId)],
    })
  );
  record(
    'Last audio track is restored after restart',
    footer.includes(context.audioTitle || 'test'),
    footer.split('\n').slice(0, 3).join(' | ')
  );

  const cookie = await session
    .fromPartition('persist:sonora-browser')
    .cookies.get({ name: 'sonora_session' });
  record(
    'Persistent Web Player cookie survives restart',
    cookie.length === 1 && cookie[0].value === 'persisted',
    JSON.stringify(cookie.map((item) => ({ domain: item.domain, value: item.value })))
  );
  record(
    'Recently opened website survives restart',
    (settings.recentSites || []).length > 0,
    (settings.recentSites || []).map((site) => site.url).slice(0, 3).join(', ')
  );

  const restoredView = await getBrowserView(win);
  if (!restoredView) throw new Error('WebContentsView was not recreated after restart');
  const expectedRestoredUrl = settings.lastWebUrl || `${base}/`;

  await clickNav(win, 'Web Player');
  await waitForBody(win, 'Web Player');
  await waitFor(
    () => restoredView.webContents.getURL() === expectedRestoredUrl,
    'last website restored into the Web Player',
    20000
  );
  record(
    'Last website is restored when the Web Player opens',
    restoredView.webContents.getURL() === expectedRestoredUrl,
    `${restoredView.webContents.getTitle()} - ${restoredView.webContents.getURL()}`
  );

  const savedZoom = Number(settings.browserZoom) || 0;
  if (savedZoom !== 0) {
    try {
      await waitFor(
        () => Math.abs(restoredView.webContents.getZoomLevel() - savedZoom) < 0.01,
        'saved zoom re-applied to the restored page',
        10000
      );
    } catch {
      // Recorded explicitly below.
    }
  }
  const restoredZoom = restoredView.webContents.getZoomLevel();
  record(
    'Web Player zoom survives restart',
    savedZoom !== 0 && Math.abs(restoredZoom - savedZoom) < 0.01,
    `saved level=${savedZoom}; restored level=${restoredZoom}`
  );
}

async function run() {
  try {
    if (phase === 'restart') {
      await runRestartPhase();
    } else {
      await runAppPhase();
    }
  } catch (error) {
    const detail =
      error && error.stack
        ? error.stack
        : (() => {
            try {
              return JSON.stringify(error);
            } catch {
              return String(error);
            }
          })();
    errors.push(detail);
    results.push({ name: 'Harness fatal error', passed: false, detail });
    console.error(detail);
  } finally {
    try {
      if (server) server.close();
      if (phase === 'app') {
        await session.fromPartition('persist:sonora-browser').cookies.flushStore();
      }
    } catch {
      // flush is best effort
    }
    fs.writeFileSync(
      resultPath,
      JSON.stringify(
        {
          phase,
          runtime: {
            electron: process.versions.electron,
            node: process.versions.node,
            abi: process.versions.modules,
          },
          userData,
          results,
          errors,
        },
        null,
        2
      )
    );
    const failed = results.filter((entry) => !entry.passed).length;
    for (const entry of results) {
      console.log(`${entry.passed ? 'PASS' : 'FAIL'}  ${entry.name}${entry.detail ? ` — ${entry.detail}` : ''}`);
    }
    app.exit(failed > 0 ? 1 : 0);
  }
}

app.whenReady().then(run);
