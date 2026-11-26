// AgendaNote desktop entry point.
// Runs the local backend (Fastify + SQLite) in-process on a loopback port,
// then loads the built frontend in a BrowserWindow. Fully offline:
// no network calls, no auto-updater, no telemetry.
const { app, BrowserWindow, shell } = require('electron');
const { createServer } = require('node:net');
const path = require('node:path');
const fs = require('node:fs');

const isDev = !app.isPackaged;
const ROOT = isDev ? path.resolve(__dirname, '..') : process.resourcesPath;
const FRONTEND_DIST = path.join(ROOT, 'frontend', 'dist');

let mainWindow = null;
let backendApp = null;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startBackend() {
  const port = await freePort();
  const userData = app.getPath('userData');
  const dataDir = path.join(userData, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  process.env.PORT = String(port);
  process.env.HOST = '127.0.0.1';
  process.env.DB_PATH = path.join(dataDir, 'agendanote.db');
  process.env.MEMO_DIR = path.join(dataDir, 'memos');
  process.env.STATIC_DIR = FRONTEND_DIST;

  const { openDatabase } = await import(path.join(ROOT, 'backend', 'dist', 'db', 'database.js'));
  const { buildApp } = await import(path.join(ROOT, 'backend', 'dist', 'app.js'));
  const { registerStatic } = await import(path.join(ROOT, 'backend', 'dist', 'static.js'));

  const db = openDatabase(process.env.DB_PATH);
  const app2 = await buildApp(db);
  registerStatic(app2);
  await app2.listen({ port, host: '127.0.0.1' });
  backendApp = app2;
  console.log(`AgendaNote backend listening on http://127.0.0.1:${port}`);
  return port;
}

async function createWindow() {
  const port = await startBackend();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'AgendaNote',
    backgroundColor: '#0f1115',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url);
    return { action: 'deny' };
  });
  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    try {
      await createWindow();
    } catch (err) {
      console.error('Failed to start AgendaNote:', err);
      app.quit();
    }
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('before-quit', async () => {
    if (backendApp) {
      try { await backendApp.close(); } catch { /* ignore */ }
    }
  });
}
