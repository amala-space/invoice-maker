import { contextBridge, ipcRenderer } from 'electron';
import { createDesktopApi } from './preload-runtime.js';

contextBridge.exposeInMainWorld('desktop', createDesktopApi((channel) => ipcRenderer.invoke(channel)));
