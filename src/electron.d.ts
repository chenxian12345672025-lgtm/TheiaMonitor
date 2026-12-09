export {};

declare global {
  interface Window {
    theiaElectron?: {
      tcp: {
        start(port: number): Promise<void>;
        stop(): Promise<void>;
        send(data: Uint8Array): Promise<void>;
        onData(callback: (data: Uint8Array) => void): () => void;
        onDisconnect(callback: () => void): () => void;
      };
    };
  }
}
