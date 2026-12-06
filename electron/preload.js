'use strict';
// 仅暴露最小必要的窗口控制 API 给渲染进程，保持 contextIsolation 安全边界
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('widgetAPI', {
  minimize: () => ipcRenderer.invoke('win:minimize'),
  close: () => ipcRenderer.invoke('win:close'),
  togglePin: () => ipcRenderer.invoke('win:togglePin'),
  getPin: () => ipcRenderer.invoke('win:getPin'),
});
