const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { createTcpListener } = require('./tcp.cjs');

const devUrl = 'http://127.0.0.1:5174';
const isDev = !app.isPackaged && process.argv.includes('--dev');
const indexUrl = pathToFileURL(join(__dirname, '../dist/index.html')).href;
let window;

function isAppPage(url) {
  return isDev ? url === devUrl + '/' : url === indexUrl;
}

function sendToPage(channel, payload) {
  if (window && isAppPage(window.webContents.getURL())) {
    window.webContents.send(channel, payload);
  }
}

const tcp = createTcpListener(
  (data) => sendToPage('theia:tcp-data', data),
  () => sendToPage('theia:tcp-disconnected'),
);

function handle(channel, action) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!window || event.sender !== window.webContents ||
        event.senderFrame !== window.webContents.mainFrame || !isAppPage(event.senderFrame.url)) {
      throw new Error('Untrusted IPC sender');
    }
    return action(...args);
  });
}

handle('theia:tcp-start', tcp.start);
handle('theia:tcp-stop', tcp.stop);
handle('theia:tcp-send', tcp.send);

function configureSerial(contents) {
  const session = contents.session;
  session.setPermissionCheckHandler((sender, permission, _origin, details) => (
    permission === 'serial' && sender === contents && isAppPage(contents.getURL()) &&
    details.isMainFrame && isAppPage(details.requestingUrl)
  ));
  session.setPermissionRequestHandler((_sender, _permission, callback) => callback(false));
  session.setDevicePermissionHandler(() => false);
  session.on('select-serial-port', async (event, ports, sender, select) => {
    event.preventDefault();
    if (sender !== contents || contents.isDestroyed() || !isAppPage(contents.getURL())) {
      select('');
      return;
    }

    const cancelId = ports.length;
    let portId = '';
    try {
      if (ports.length) {
        const { response } = await dialog.showMessageBox(window, {
          title: 'Theia Monitor',
          message: '选择串口 / Select serial port',
          buttons: [...ports.map((port) => [port.portName, port.displayName].filter(Boolean).join(' · ')), '取消 / Cancel'],
          cancelId,
          defaultId: cancelId,
          noLink: true,
        });
        portId = ports[response]?.portId ?? '';
      } else {
        await dialog.showMessageBox(window, {
          title: 'Theia Monitor',
          message: '未找到串口 / No serial ports found',
        });
      }
    } catch (error) {
      console.error('Serial port picker failed:', error);
    } finally {
      if (!contents.isDestroyed()) select(isAppPage(contents.getURL()) ? portId : '');
    }
  });
}

function createWindow() {
  window = new BrowserWindow({
    title: 'Theia Monitor',
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition: 'theia-desktop',
    },
  });
  const contents = window.webContents;
  configureSerial(contents);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event) => {
    if (!isAppPage(event.url)) event.preventDefault();
  });
  contents.on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isSameDocument) tcp.stop();
  });
  contents.on('render-process-gone', tcp.stop);
  window.on('closed', () => {
    tcp.stop();
    window = undefined;
  });
  window.loadURL(isDev ? devUrl : indexUrl).catch((error) => {
    console.error(error);
    app.exit(1);
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
