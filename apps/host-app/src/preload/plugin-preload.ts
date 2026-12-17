import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@app/shared-protocol';

let directPort: MessagePort | null = null;
const messageHandlers = new Set<(msg: unknown) => void>();

ipcRenderer.on(IPC_CHANNELS.PLUGIN_DIRECT_PORT, (event) => {
  directPort = event.ports[0];
  directPort.onmessage = (ev) => {
    for (const handler of messageHandlers) {
      handler(ev.data);
    }
  };
  directPort.start();
});

contextBridge.exposeInMainWorld('__APP_SDK__', {
  isElectronHost: true,
  invoke: (capability: string, payload?: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLUGIN_BRIDGE, { capability, payload }),
  onEvent: (channel: string, handler: (data: unknown) => void) => {
    const wrapped = (_: unknown, data: unknown) => handler(data);
    ipcRenderer.on(`plugin:event:${channel}`, wrapped);
    return () => ipcRenderer.removeListener(`plugin:event:${channel}`, wrapped);
  },
  postToHost: (message: unknown) => {
    directPort?.postMessage(message);
  },
  onHostMessage: (handler: (message: unknown) => void) => {
    messageHandlers.add(handler);
    return () => messageHandlers.delete(handler);
  },
});
