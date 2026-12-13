// The only link between the game and the app. The page gets these few functions and no access to Node or the disk.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const room = (process.argv.find(a => a.startsWith('--experimental-room=')) || '').slice('--experimental-room='.length);

contextBridge.exposeInMainWorld('desktop', {
  room,
  toggleFullscreen: () => ipcRenderer.send('fullscreen'),
  quit: () => ipcRenderer.send('quit'),
  presence: activity => ipcRenderer.send('presence', activity),
  backup: (text, force) => ipcRenderer.invoke('backup', text, force),
  listBackups: () => ipcRenderer.invoke('backups'),
  readBackup: name => ipcRenderer.invoke('read-backup', name),
  openBackups: () => ipcRenderer.send('open-backups'),
  onInfo: fn => { ipcRenderer.on('info', (e, info) => fn(info)); ipcRenderer.send('hello'); },
  onClosing: fn => ipcRenderer.on('closing', async () => { try { await fn(); } catch (e) { /* close anyway */ } ipcRenderer.send('closed-ok'); })
});
