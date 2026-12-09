const net = require('node:net');

function createTcpListener(onData, onDisconnect) {
  let server;
  let client;

  function stop() {
    const activeServer = server;
    const activeClient = client;
    server = undefined;
    client = undefined;
    activeClient?.destroy();
    activeServer?.close();
  }

  async function start(port) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('TCP port must be an integer from 1 to 65535');
    }
    if (server) throw new Error('TCP listener is already running');

    const listener = net.createServer((socket) => {
      socket.on('error', () => socket.destroy());
      if (server !== listener || client) {
        socket.destroy();
        return;
      }
      client = socket;
      socket.setNoDelay(true);
      socket.on('data', (data) => {
        if (client === socket) onData(new Uint8Array(data));
      });
      socket.once('close', () => {
        if (client !== socket) return;
        stop();
        onDisconnect();
      });
    });

    server = listener;
    await new Promise((resolve, reject) => {
      listener.on('error', (error) => {
        if (server !== listener) return;
        const wasListening = listener.listening;
        stop();
        if (wasListening) onDisconnect();
        reject(error);
      });
      listener.once('close', () => reject(new Error('TCP listener stopped')));
      listener.listen(port, '0.0.0.0', resolve);
    });
  }

  async function send(data) {
    if (!(data instanceof Uint8Array)) throw new Error('Expected TCP bytes');
    if (!client || client.destroyed || !client.writable) throw new Error('No TCP client connected');
    await new Promise((resolve, reject) => {
      client.write(data, (error) => error ? reject(error) : resolve());
    });
  }

  return { start, stop, send };
}

module.exports = { createTcpListener };
