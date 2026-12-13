/**
 * Packaged-app release validation for SONORA 1.0.0.
 *
 * Runs the EXE extracted from the release ZIP against a disposable userData
 * directory (seeded with a copy of a v4 database), then verifies startup,
 * migration, import, local music/video playback, Web Player playback,
 * persistence across restart, and clean ZIP extraction.
 *
 * Invoke through `tests/run-packaged-validation.cjs`.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const exe = process.env.SONORA_PACKAGED_EXE;
const userData = process.env.SONORA_PACKAGED_USERDATA;
const fixtureDir = process.env.SONORA_PACKAGED_FIXTURES;
const resultPath = process.env.SONORA_PACKAGED_RESULT;

if (!exe || !userData || !fixtureDir || !resultPath) {
  console.error('Missing packaged validation environment.');
  process.exit(2);
}

const results = [];
const record = (name, passed, detail = '') => {
  results.push({ name, passed: Boolean(passed), detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, label, timeout = 30000) {
  const until = Date.now() + timeout;
  let lastError = null;
  while (Date.now() < until) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await wait(150);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function startServer() {
  let pageOneLoads = 0;
  const fixture = (name) => path.join(fixtureDir, name);
  const server = http.createServer((req, res) => {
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
        <video id="v" width="320" height="180" muted src="/media/test.mp4"></video>
        <audio id="a" src="/media/test.mp3"></audio>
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
    if (pathname.startsWith('/media/')) {
      const file = fixture(path.basename(pathname));
      if (!fs.existsSync(file)) {
        res.writeHead(404).end('missing');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      const mime = ext === '.mp4' ? 'video/mp4' : 'audio/mpeg';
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
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    let nextId = 0;
    const api = {
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++nextId;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      close() {
        try {
          ws.close();
        } catch {
          // ignore
        }
      },
    };
    ws.addEventListener('open', () => resolve(api));
    ws.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
      } catch {
        return;
      }
      if (message.id && pending.has(message.id)) {
        const { res, rej } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) rej(new Error(message.error.message));
        else res(message.result);
      }
    });
    ws.addEventListener('error', () => reject(new Error('CDP socket error')));
  });
}

async function evaluate(client, expression, timeout = 60000) {
  const response = await Promise.race([
    client.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    }),
    wait(timeout).then(() => {
      throw new Error(`CDP evaluation timed out after ${timeout}ms: ${expression.slice(0, 120)}`);
    }),
  ]);
  if (response.exceptionDetails) {
    const detail =
      response.exceptionDetails.exception?.description ||
      response.exceptionDetails.text ||
      'Runtime evaluation failed';
    throw new Error(detail);
  }
  return response.result?.value;
}

async function waitForTarget(port, predicate, label, timeout = 30000) {
  return waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await response.json();
    return targets.find(predicate) || null;
  }, label, timeout);
}

async function launch(debugPort, appData) {
  const child = spawn(
    exe,
    [
      `--user-data-dir=${userData}`,
      `--remote-debugging-port=${debugPort}`,
      '--remote-allow-origins=*',
    ],
    {
      cwd: path.dirname(exe),
      env: { ...process.env, APPDATA: appData },
      windowsHide: false,
      stdio: 'ignore',
    }
  );
  const exited = new Promise((resolve) => child.once('exit', resolve));
  try {
    const mainTarget = await waitForTarget(
      debugPort,
      (target) => target.type === 'page' && String(target.url).includes('/dist/index.html'),
      'packaged main target',
      45000
    );
    const main = await connectCdp(mainTarget.webSocketDebuggerUrl);
    await waitFor(
      async () => evaluate(main, 'typeof window.sonoraAPI !== "undefined"'),
      'SONORA preload API',
      30000
    );
    return { child, exited, main };
  } catch (error) {
    try {
      child.kill();
    } catch {
      // ignore
    }
    throw error;
  }
}

async function closeApp(app) {
  try {
    await Promise.race([
      evaluate(app.main, 'window.sonoraAPI.windowControl("close")', 5000),
      wait(5000).then(() => null),
    ]);
  } catch {
    // The window may already be closing.
  }
  const exited = await Promise.race([
    app.exited.then(() => true),
    wait(10000).then(() => false),
  ]);
  if (!exited) {
    app.child.kill();
    await Promise.race([app.exited, wait(5000)]);
  }
  app.main.close();
}

let activeApp = null;

async function main() {
  const baseDir = path.dirname(path.resolve(exe));
  record(
    'ZIP extraction produced a complete application directory',
    fs.existsSync(exe) &&
      fs.existsSync(path.join(baseDir, 'resources', 'app.asar')) &&
      fs.existsSync(path.join(baseDir, 'resources', 'app.asar.unpacked')),
    baseDir
  );

  const { server, port: serverPort } = await startServer();
  const base = `http://127.0.0.1:${serverPort}`;
  let app;
  try {
    const debugPort = await freePort();
    app = await launch(debugPort, path.join(path.dirname(userData), 'appdata'));
    activeApp = app;

    const startupBody = await waitFor(
      async () => {
        const body = await evaluate(app.main, 'document.body.innerText');
        return body.includes('Home') && body.includes('SONORA') ? body : null;
      },
      'packaged Home render',
      30000
    );
    record(
      'Packaged application starts and renders Home',
      startupBody.includes('Home') && startupBody.includes('SONORA'),
      startupBody.split('\n').slice(0, 8).join(' | ')
    );

    const migratedTracks = await evaluate(app.main, 'window.sonoraAPI.getTracks()');
    record(
      'Packaged application migrates the seeded v4 database',
      Array.isArray(migratedTracks) && migratedTracks.length >= 5,
      `${Array.isArray(migratedTracks) ? migratedTracks.length : 'invalid'} tracks after first start`
    );

    const backups = fs.existsSync(path.join(userData, 'backups'))
      ? fs.readdirSync(path.join(userData, 'backups'))
      : [];
    record(
      'Pre-migration database backup was created',
      backups.some((name) => /sonora-before-v\d+/.test(name)),
      backups.join(', ')
    );

    const importFiles = ['test.mp3', 'test.mp4'].map((name) => path.join(fixtureDir, name));
    const importResult = await evaluate(
      app.main,
      `window.sonoraAPI.importPaths(${JSON.stringify(importFiles)})`
    );
    record(
      'Packaged application imports audio and video',
      importResult.imported >= 2 && importResult.failed === 0,
      JSON.stringify({
        imported: importResult.imported,
        failed: importResult.failed,
        errors: importResult.errors,
      })
    );

    await evaluate(app.main, 'location.reload()');
    await waitFor(
      async () => {
        const text = await evaluate(app.main, 'document.body.innerText');
        return text.includes('Home') && text.includes('Recently Added');
      },
      'Home refresh after import',
      30000
    );
    const tracks = await evaluate(app.main, 'window.sonoraAPI.getTracks()');
    const audio = tracks.find((track) => track.media_type === 'audio');
    const video = tracks.find((track) => track.media_type === 'video');
    record(
      'Imported library persists in the packaged database',
      Boolean(audio && video) && tracks.length >= 7,
      `${tracks.length} tracks`
    );

    await evaluate(
      app.main,
      "(()=>{const b=[...document.querySelectorAll('aside button')].find(x=>x.textContent.trim()==='Music Library'); b&&b.click(); return true;})()"
    );
    await waitFor(
      async () => (await evaluate(app.main, 'document.body.innerText')).includes(audio.title),
      'packaged music library',
      20000
    );
    await evaluate(
      app.main,
      "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Play All'); b&&b.click(); return true;})()"
    );
    const audioProgress = await waitFor(
      async () => {
        const value = await evaluate(
          app.main,
          "document.querySelector('footer input[type=range]')?.value || 0"
        );
        return Number(value) > 0.35 ? Number(value) : 0;
      },
      'packaged audio playback',
      20000
    );
    record('Packaged local audio playback works', audioProgress > 0.35, `${audioProgress.toFixed(2)}s`);

    await evaluate(
      app.main,
      "(()=>{const b=[...document.querySelectorAll('aside button')].find(x=>x.textContent.trim()==='Video Library'); b&&b.click(); return true;})()"
    );
    await waitFor(
      async () => (await evaluate(app.main, 'document.body.innerText')).includes(video.title),
      'packaged video library',
      20000
    );
    await evaluate(
      app.main,
      `(()=>{const title=${JSON.stringify(video.title)};const h=[...document.querySelectorAll('h3')].find(x=>x.textContent.trim()===title);const card=h&&(h.closest('.group')||h.parentElement);const b=card&&[...card.querySelectorAll('button')].find(x=>/Play|Resume/.test(x.textContent||''));b&&b.click();return true;})()`
    );
    const videoState = await waitFor(
      async () => {
        const state = await evaluate(
          app.main,
          "(()=>{const v=document.querySelector('video');return v?{paused:v.paused,time:v.currentTime,duration:v.duration,error:v.error&&v.error.code}:null;})()"
        );
        return state && !state.paused && state.time > 0 && state.duration > 0 ? state : null;
      },
      'packaged video playback',
      20000
    );
    record(
      'Packaged local video playback works',
      videoState.time > 0 && !videoState.error,
      JSON.stringify(videoState)
    );

    await evaluate(
      app.main,
      "(()=>{const b=[...document.querySelectorAll('aside button')].find(x=>x.textContent.trim()==='Web Player'); b&&b.click(); return true;})()"
    );
    await evaluate(
      app.main,
      `window.sonoraAPI.browserNavigate(${JSON.stringify(`${base}/`)})`
    );
    const browserState = await waitFor(
      async () => {
        const state = await evaluate(app.main, 'window.sonoraAPI.browserGetState()');
        return state && state.url === `${base}/` ? state : null;
      },
      'packaged Web Player navigation',
      20000
    );
    record(
      'Packaged Web Player navigates an isolated page',
      browserState.url === `${base}/`,
      `${browserState.title} - ${browserState.url}`
    );

    const webTarget = await waitForTarget(
      debugPort,
      (target) => target.type === 'page' && String(target.url).startsWith(base),
      'packaged Web Player target',
      20000
    );
    const web = await connectCdp(webTarget.webSocketDebuggerUrl);
    const isolation = await evaluate(
      web,
      '({api:typeof window.sonoraAPI,require:typeof window.require,process:typeof window.process})'
    );
    record(
      'Packaged Web Player does not expose the SONORA API or Node globals',
      isolation.api === 'undefined' && isolation.require === 'undefined' && isolation.process === 'undefined',
      JSON.stringify(isolation)
    );
    record(
      'Packaged Web Player keeps cookies in its persistent partition',
      (await evaluate(web, 'document.cookie')).includes('sonora_session=persisted'),
      await evaluate(web, 'document.cookie')
    );

    const webVideo = await evaluate(
      web,
      "(async()=>{const v=document.querySelector('#v');v.muted=false;v.volume=0.05;await v.play();await new Promise(r=>setTimeout(r,700));const state={playing:!v.paused&&v.currentTime>0,duration:v.duration,time:v.currentTime,error:v.error&&v.error.code};v.pause();return state;})()"
    );
    record(
      'Packaged Web Player video playback works',
      webVideo.playing && webVideo.duration > 2 && !webVideo.error,
      JSON.stringify(webVideo)
    );
    const webAudio = await evaluate(
      web,
      "(async()=>{const a=document.querySelector('#a');await a.play();await new Promise(r=>setTimeout(r,600));const state={playing:!a.paused&&a.currentTime>0,duration:a.duration,error:a.error&&a.error.code};a.pause();return state;})()"
    );
    record(
      'Packaged Web Player audio playback works',
      webAudio.playing && webAudio.duration > 2 && !webAudio.error,
      JSON.stringify(webAudio)
    );

    await evaluate(app.main, "window.sonoraAPI.browserControl('zoom-in')");
    const zoomState = await waitFor(
      async () => {
        const state = await evaluate(app.main, 'window.sonoraAPI.browserGetState()');
        return state && Math.abs(Number(state.zoomLevel) - 0.5) < 0.01 ? state : null;
      },
      'packaged Web Player zoom',
      10000
    );
    record(
      'Packaged Web Player zoom works and is persisted',
      Math.abs(Number(zoomState.zoomLevel) - 0.5) < 0.01,
      `zoomLevel=${zoomState.zoomLevel}`
    );
    const settings = await evaluate(
      app.main,
      'window.sonoraAPI.saveSettings({ defaultVolume: 0.3 })'
    );
    record(
      'Packaged settings save works',
      Math.abs(Number(settings.defaultVolume) - 0.3) < 0.01,
      `defaultVolume=${settings.defaultVolume}`
    );

    web.close();
    await closeApp(app);
    activeApp = null;

    const restartPort = await freePort();
    app = await launch(restartPort, path.join(path.dirname(userData), 'appdata'));
    activeApp = app;
    await wait(1000);
    const restartedTracks = await evaluate(app.main, 'window.sonoraAPI.getTracks()');
    const restartedSettings = await evaluate(app.main, 'window.sonoraAPI.getSettings()');
    record(
      'Packaged library survives a restart',
      restartedTracks.length === tracks.length,
      `${restartedTracks.length} tracks`
    );
    record(
      'Packaged settings survive a restart',
      Math.abs(Number(restartedSettings.defaultVolume) - 0.3) < 0.01,
      `defaultVolume=${restartedSettings.defaultVolume}`
    );

    await evaluate(
      app.main,
      "(()=>{const b=[...document.querySelectorAll('aside button')].find(x=>x.textContent.trim()==='Web Player'); b&&b.click(); return true;})()"
    );
    const restoredBrowserState = await waitFor(
      async () => {
        const state = await evaluate(app.main, 'window.sonoraAPI.browserGetState()');
        return state && state.url === `${base}/` ? state : null;
      },
      'packaged Web Player restore after restart',
      20000
    );
    record(
      'Packaged Web Player restores the last site after a restart',
      restoredBrowserState.url === `${base}/`,
      restoredBrowserState.url
    );
    const restartedWebTarget = await waitForTarget(
      restartPort,
      (target) => target.type === 'page' && String(target.url).startsWith(base),
      'restarted Web Player target',
      20000
    );
    const restartedWeb = await connectCdp(restartedWebTarget.webSocketDebuggerUrl);
    const restartedCookie = await evaluate(restartedWeb, 'document.cookie');
    record(
      'Packaged Web Player cookie survives a restart',
      restartedCookie.includes('sonora_session=persisted'),
      restartedCookie
    );
    restartedWeb.close();
    await closeApp(app);
    app = null;
    activeApp = null;
  } finally {
    if (app) {
      try {
        app.child.kill();
      } catch {
        // ignore
      }
    }
    server.close();
    fs.writeFileSync(
      resultPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          exe,
          userData,
          passed: results.filter((entry) => entry.passed).length,
          failed: results.filter((entry) => !entry.passed).length,
          results,
        },
        null,
        2
      )
    );
  }
  console.log(`PACKAGED_RESULTS=${resultPath}`);
  console.log(`Passed: ${results.filter((entry) => entry.passed).length}, Failed: ${results.filter((entry) => !entry.passed).length}`);
  process.exit(results.some((entry) => !entry.passed) ? 1 : 0);
}

main().catch((error) => {
  const detail = error && error.stack ? error.stack : String(error);
  results.push({ name: 'Packaged harness fatal error', passed: false, detail });
  console.error(detail);
  if (activeApp) {
    try {
      activeApp.child.kill();
    } catch {
      // ignore
    }
  }
  fs.writeFileSync(
    resultPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), passed: 0, failed: 1, results }, null, 2)
  );
  process.exit(1);
});
