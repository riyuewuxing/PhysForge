import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './index.css';
import './compact-workbench.css';
import './v6-workbench-layout.css';
import './widget-controls.css';
import './fonts/b4-classroom-han.css';

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

// 必须先于任何 Excalidraw 模块加载，将其字体与本地化资源指向本地同源路径（兼容 / 与 /PhysForge/ 子路径），严禁访问外网 CDN
const normalizedBase = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;
window.EXCALIDRAW_ASSET_PATH = new URL(`${normalizedBase}excalidraw-assets/`, window.location.origin).href;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
