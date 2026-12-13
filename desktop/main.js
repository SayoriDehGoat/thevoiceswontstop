// Experimental for Windows: the Electron main process.
// It serves the game from disk at app://experimental/, so it works offline, and keeps saves in %APPDATA%\Experimental.
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('fs'), fsp = fs.promises, path = require('path');
const { createPresence } = require('./presence');
const config = require('./config.json');

const ORIGIN = 'app://experimental';
const GAME = app.isPackaged ? path.join(__dirname, 'game') : path.join(__dirname, '..', 'games', 'sandbox');
const SITE = new URL(config.site).origin;
const ROOM = process.env.EXPERIMENTAL_ROOM || SITE.replace(/^http/, 'ws') + '/api/room';      // the tvws-rooms relay
const CLIENT_ID = String(process.env.DISCORD_CLIENT_ID || config.discordClientId || '').trim();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const roomOrigin = new URL(ROOM).origin;
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' " + roomOrigin + "; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'";

app.setName('Experimental');
app.setAppUserModelId('dev.thevoiceswontstop.experimental');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win = null, discord = 'off', presence = null, closing = false;
const at = name => path.join(app.getPath('userData'), name);

// ------------------------------------------------------------------ the game's files
async function serve(request) {
  const url = new URL(request.url);
  if (url.host !== 'experimental') return new Response('Not found', { status: 404 });
  if (url.pathname === '/api/room') {                       // the game asks this to explain a failed connection
    return net.fetch(ROOM.replace(/^ws/, 'http') + '?probe=1', { cache: 'no-store' });
  }
  let file;
  try { file = path.normalize(path.join(GAME, decodeURIComponent(url.pathname))); } catch (e) { return new Response('Bad path', { status: 400 }); }
  if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
  if (!file.startsWith(GAME + path.sep)) return new Response('Not found', { status: 404 });
  try {
    return new Response(await fsp.readFile(file), { headers: { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } });
  } catch (e) { return new Response('Not found', { status: 404 }); }
}

// ------------------------------------------------------------------ automatic backups
const BACKUP = /^experimental-[0-9T-]+(-kept)?\.json$/, MAX = 64 * 1024 * 1024;
async function backups() {
  const out = [];
  for (const name of await fsp.readdir(at('backups')).catch(() => [])) {
    if (!BACKUP.test(name)) continue;
    const s = await fsp.stat(path.join(at('backups'), name)).catch(() => null);
    if (s) out.push({ name, time: s.mtimeMs, size: s.size });
  }
  return out.sort((a, b) => b.time - a.time);
}
let queue = Promise.resolve();
function backup(text, force) {                              // one at a time
  return (queue = queue.catch(() => {}).then(async () => {
    if (typeof text !== 'string' || text.length > MAX) throw new Error('Bad backup');
    const data = JSON.parse(text).data;
    if (!data || typeof data !== 'object') throw new Error('Bad backup');
    if (!force && !Object.keys(data).some(k => k.startsWith('tvws.sandbox.world.'))) return null;      // nothing worth keeping yet
    const list = await backups(), dir = at('backups'), last = list[0];
    if (last) {
      const old = await fsp.readFile(path.join(dir, last.name), 'utf8').then(t => JSON.stringify(JSON.parse(t).data)).catch(() => '');
      if (old === JSON.stringify(data)) return last.name;
    }
    await fsp.mkdir(dir, { recursive: true });
    const name = 'experimental-' + new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '') + (force ? '-kept' : '') + '.json', tmp = path.join(dir, 'writing.tmp');
    await fsp.writeFile(tmp, text); await fsp.rename(tmp, path.join(dir, name));
    // Pausing often must not push older backups out: one from the last 10 minutes is replaced.
    const drop = !force && last && Date.now() - last.time < 600000 && !/-kept/.test(last.name) ? [last] : [];
    const days = new Set();
    list.filter(b => !drop.includes(b)).forEach((b, i) => {  // the newest 10, and one a day for a week
      const day = new Date(b.time).toDateString(), keepDay = !days.has(day) && Date.now() - b.time < 7 * 864e5;
      days.add(day);
      if (i >= 9 && !keepDay) drop.push(b);
    });
    for (const b of drop) await fsp.unlink(path.join(dir, b.name)).catch(() => {});
    return name;
  }));
}

// ------------------------------------------------------------------ window
function sendInfo() { if (win && !win.isDestroyed()) win.webContents.send('info', { full: win.isFullScreen(), discord, version: app.getVersion() }); }
function toggleFullscreen() { if (win) win.setFullScreen(!win.isFullScreen()); }
function saveWindow() {
  if (!win || win.isDestroyed()) return;
  try { fs.writeFileSync(at('window.json'), JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized(), full: win.isFullScreen() })); } catch (e) {}
}
function createWindow() {
  let w = {};
  try { w = JSON.parse(fs.readFileSync(at('window.json'), 'utf8')) || {}; } catch (e) {}
  const b = w.bounds || {}, ok = [b.width, b.height].every(n => n >= 400 && n < 20000);
  win = new BrowserWindow({
    width: ok ? b.width : 1280, height: ok ? b.height : 760, minWidth: 800, minHeight: 520, center: true,
    title: 'Experimental', backgroundColor: '#05060a', show: false, fullscreen: w.full === true, autoHideMenuBar: true,
    icon: app.isPackaged ? undefined : path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',           // a controller press doesn't count as a click, so music would never start
      backgroundThrottling: false,                          // a minimized host keeps the room running
      additionalArguments: ['--experimental-room=' + ROOM]
    }
  });
  if (w.max && !w.full) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', e => e.preventDefault());
  win.on('enter-full-screen', () => { saveWindow(); sendInfo(); });
  win.on('leave-full-screen', () => { saveWindow(); sendInfo(); });
  win.on('close', e => {                                    // let the game save and back up first
    if (closing) return;
    e.preventDefault(); closing = true; saveWindow();
    const done = () => { clearTimeout(t); if (win && !win.isDestroyed()) win.close(); }, t = setTimeout(done, 3000);
    ipcMain.once('closed-ok', done);
    win.webContents.send('closing');
  });
  win.on('closed', () => { win = null; app.quit(); });
  win.webContents.on('render-process-gone', (e, d) => {
    if (closing || d.reason === 'clean-exit') { closing = true; if (win) win.destroy(); return; }
    dialog.showMessageBoxSync(win, { type: 'error', title: 'Experimental', message: 'The game stopped unexpectedly and will restart.', detail: 'Your worlds are saved regularly. Settings, Saves has automatic backups.' });
    win.reload();
  });
  win.loadURL(ORIGIN + '/index.html' + (app.commandLine.hasSwitch('debug-game') ? '?debug=1' : ''));
}

app.on('web-contents-created', (e, wc) => {
  wc.on('before-input-event', (ev, i) => {
    if (i.type === 'keyDown' && i.key === 'F11' && !i.isAutoRepeat) { ev.preventDefault(); if (win && wc === win.webContents) toggleFullscreen(); else { const b = BrowserWindow.fromWebContents(wc); if (b) b.setFullScreen(!b.isFullScreen()); } }
    else if (!app.isPackaged && i.type === 'keyDown' && i.key === 'F12') wc.toggleDevTools();
  });
  wc.on('will-navigate', (ev, url) => { if (!url.startsWith(ORIGIN + '/')) ev.preventDefault(); });
  wc.on('will-attach-webview', ev => ev.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN + '/encyclopedia/')) return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 760, autoHideMenuBar: true, backgroundColor: '#05060a', fullscreen: false, webPreferences: { preload: undefined, contextIsolation: true, nodeIntegration: false, sandbox: true } } };
    if (url.startsWith(SITE + '/')) shell.openExternal(url);
    return { action: 'deny' };
  });
});

// ------------------------------------------------------------------ messages from the game (see preload.js)
const trusted = e => !!win && e.sender === win.webContents && !!e.senderFrame && e.senderFrame.url.startsWith(ORIGIN + '/');
const on = (name, fn) => ipcMain.on(name, (e, ...a) => { if (trusted(e)) fn(...a); });
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (!trusted(e)) throw new Error('Refused'); return fn(...a); });
on('hello', sendInfo);
on('fullscreen', toggleFullscreen);
on('quit', () => win.close());
on('presence', a => presence.set(a));
handle('backup', (text, force) => backup(text, force === true));
handle('backups', backups);
handle('read-backup', async name => {
  if (typeof name !== 'string' || !BACKUP.test(name)) throw new Error('Bad name');
  return fsp.readFile(path.join(at('backups'), name), 'utf8');
});
on('open-backups', async () => { await fsp.mkdir(at('backups'), { recursive: true }); shell.openPath(at('backups')); });

// ------------------------------------------------------------------ start
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);                          // also removes Ctrl+R and Ctrl+W, which would drop you out of a world
    protocol.handle('app', serve);
    const ses = session.defaultSession, allow = ['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'];
    ses.setPermissionRequestHandler((wc, what, done) => done(allow.includes(what) && wc.getURL().startsWith(ORIGIN + '/')));
    ses.setPermissionCheckHandler((wc, what, from) => allow.includes(what) && String(from).startsWith(ORIGIN));
    // The relay turns away other websites by their Origin header. This app isn't a website, so like any
    // native program it sends none, and the relay accepts that. Only the room address is touched.
    ses.webRequest.onBeforeSendHeaders({ urls: [roomOrigin + '/*'] }, (d, done) => {
      for (const k of Object.keys(d.requestHeaders)) if (k.toLowerCase() === 'origin') delete d.requestHeaders[k];
      done({ requestHeaders: d.requestHeaders });
    });
    presence = createPresence({ clientId: CLIENT_ID, site: config.site, play: config.play, status: s => { discord = s; sendInfo(); } });
    createWindow();
  });
  app.on('before-quit', () => { session.defaultSession.flushStorageData(); if (presence) presence.stop(); });
}
