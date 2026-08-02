import { contextBridge } from 'electron';
import { desktopApi } from './preload-runtime.js';

contextBridge.exposeInMainWorld('desktop', desktopApi);
