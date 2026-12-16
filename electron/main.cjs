const { app, BrowserWindow, shell, Menu } = require('electron'), path = require('path'), fs = require('fs');
const smoke = process.argv.includes('--smoke'), page = path.join(__dirname, '..', 'dist', 'cycleforge-offline.html');
if (smoke) app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'cf-smoke-')));

function open() {
  const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 380, minHeight: 560, backgroundColor: '#1C0A38', title: 'CycleForge', icon: path.join(__dirname, 'icon.png'), show: !smoke, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  // web and mail links open outside the app; nothing else may replace the page
  const outside = (u) => { if (/^(https:|mailto:)/.test(u)) shell.openExternal(u); };
  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); outside(url); });
  if (smoke) check(win);
  win.loadFile(page);
}

// start, look for the plant, the plots and the results, then save a file; exit 0 only if all of it works
function check(win) {
  const bad = [], end = (m) => { if (m) bad.push(m); console.log(bad.length ? 'SMOKE FAIL ' + bad.join(' | ') : 'SMOKE OK'); app.exit(bad.length ? 1 : 0); };
  setTimeout(() => end('timed out'), 60000);
  win.webContents.on('console-message', (e) => { if (e.level === 'error') bad.push(e.message); });
  win.webContents.on('did-fail-load', (e, c, d) => end(d));
  win.webContents.on('did-finish-load', async () => {
    await new Promise((r) => setTimeout(r, 4000));
    const n = await win.webContents.executeJavaScript('({ svg: document.querySelectorAll("svg").length, text: document.body.innerText.length, katex: typeof katex, title: document.title })');
    console.log(JSON.stringify(n)); if (n.svg < 5 || n.text < 200 || n.katex !== 'object') bad.push('page incomplete');
    win.webContents.session.once('will-download', (e, item) => { const f = path.join(app.getPath('userData'), 'x.txt'); item.setSavePath(f); item.once('done', (ev, s) => end(s === 'completed' && fs.statSync(f).size === 5 ? '' : 'download ' + s)); });
    win.webContents.executeJavaScript('{ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["hello"])); a.download = "x.txt"; a.click(); }', true);
  });
}

if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  open();
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
