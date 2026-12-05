import { app, BrowserWindow } from 'electron';

const playerUrl = new URL('http://127.0.0.1:3001/');
const unavailable = `<!doctype html>
<html lang="zh-Hant"><meta charset="utf-8"><title>個人音樂庫</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
  :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #151714; color: #f3f4ef; }
  main { max-width: 36rem; margin: 12vh auto; padding: 24px; }
  a { display: inline-block; padding: 10px 16px; background: #c7eca1; color: #182313; border-radius: 8px; }
</style>
<main><h1>無法連線至音樂庫</h1>
<p>請確認 Docker Desktop 和播放器容器已啟動。</p>
<a href="${playerUrl.href}">重新連線</a></main></html>`;

function createWindow() {
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 360,
    minHeight: 420,
    title: '個人音樂庫',
    backgroundColor: '#151714',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  const { webContents } = window;
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const restrictNavigation = (event, url) => {
    if (URL.parse(event.url ?? url)?.origin !== playerUrl.origin) event.preventDefault();
  };
  webContents.on('will-navigate', restrictNavigation);
  webContents.on('will-redirect', restrictNavigation);
  webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  webContents.session.setPermissionCheckHandler(() => false);

  webContents.on('did-fail-load', (_event, code, _description, url, mainFrame) => {
    if (mainFrame && code !== -3 && url.startsWith(playerUrl.origin + '/')) {
      void window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(unavailable)).catch(() => {});
    }
  });
  void window.loadURL(playerUrl.href).catch(() => {});
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
