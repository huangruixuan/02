'use strict';
/**
 * GitHub 爆火榜 — Electron 桌面挂件主进程
 * - 内嵌启动已验证过的本地后端（server.js，端口随机）
 * - 无边框 / 透明 / 置顶 / 可拖拽的小窗口，加载同一套界面（?widget=1）
 * - 系统托盘常驻：显示/隐藏、置顶开关、退出
 */
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, shell, screen } = require('electron');
const path = require('path');
const http = require('http');
const net = require('net');
const { fork } = require('child_process');

// 证书：打包后 certs/ 不在 asar 内，允许用户把根证书放到 userData 目录
// Windows: %APPDATA%\GitHub爆火榜\local-ca.pem
try {
  const fs = require('fs');
  const userCa = path.join(app.getPath('userData'), 'local-ca.pem');
  if (!process.env.GH_WIDGET_EXTRA_CA && fs.existsSync(userCa)) {
    process.env.GH_WIDGET_EXTRA_CA = userCa;
  }
} catch (e) { /* userData 尚未就绪时忽略 */ }

let win = null;
let tray = null;
let serverProc = null;
let PORT = 0;
let isQuiting = false;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

function waitHealth(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1500 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) return reject(new Error('server startup timeout'));
      setTimeout(tick, 250);
    };
    tick();
  });
}

async function startServer() {
  PORT = await findFreePort();
  const serverPath = path.join(__dirname, '..', 'server.js');
  serverProc = fork(serverPath, [], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'inherit',
  });
  serverProc.on('exit', (code) => { if (!isQuiting) console.error('backend exited, code=', code); });
  await waitHealth(PORT);
}

function createWindow() {
  const width = 400, height = 640;
  let x = 100, y = 80;
  try {
    const { workAreaSize } = screen.getPrimaryDisplay();
    x = Math.max(0, workAreaSize.width - width - 40);
  } catch (e) { /* headless guard */ }

  win = new BrowserWindow({
    width, height, minWidth: 340, minHeight: 420,
    x, y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: true,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    title: 'GitHub 爆火榜',
    icon: path.join(__dirname, '..', 'public', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setAlwaysOnTop(true, 'floating');
  win.loadURL(`http://127.0.0.1:${PORT}/?widget=1`);

  // 关闭按钮改为隐藏到托盘，真正退出走托盘菜单
  win.on('close', (e) => {
    if (!isQuiting) { e.preventDefault(); win.hide(); }
  });
}

function createTray() {
  let icon;
  try { icon = nativeImage.createFromPath(path.join(__dirname, '..', 'public', 'icon-192.png')); } catch (e) {}
  tray = new Tray(icon || nativeImage.createEmpty());
  const build = () => {
    const menu = Menu.buildFromTemplate([
      { label: '显示 / 隐藏', click: () => { if (!win) return; win.isVisible() ? win.hide() : win.show(); } },
      { label: '总在最前', type: 'checkbox', checked: win ? win.isAlwaysOnTop() : true,
        click: (item) => win && win.setAlwaysOnTop(item.checked, 'floating') },
      { type: 'separator' },
      { label: '打开 GitHub Trending', click: () => shell.openExternal('https://github.com/trending') },
      { type: 'separator' },
      { label: '退出', click: () => { isQuiting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu);
  };
  tray.setToolTip('GitHub 爆火榜');
  build();
  tray.on('click', () => { if (!win) return; win.isVisible() ? win.hide() : win.show(); });
}

ipcMain.handle('win:minimize', () => { if (win) win.minimize(); });
ipcMain.handle('win:close', () => { if (win) win.hide(); });
ipcMain.handle('win:togglePin', () => { if (!win) return false; const p = !win.isAlwaysOnTop(); win.setAlwaysOnTop(p, 'floating'); return p; });
ipcMain.handle('win:getPin', () => (win ? win.isAlwaysOnTop() : true));

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.whenReady().then(async () => {
    try {
      await startServer();
    } catch (e) {
      console.error('后端启动失败：', e && e.message);
    }
    createWindow();
    createTray();
  });
  app.on('window-all-closed', () => { /* 常驻托盘，不退出 */ });
  app.on('before-quit', () => { isQuiting = true; if (serverProc) serverProc.kill(); });
}
