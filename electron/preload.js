const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  listPorts:   ()                    => ipcRenderer.invoke('list-ports'),
  readBaseId:  (path, baud, proto)   => ipcRenderer.invoke('read-base-id', path, baud, proto),
  detectGateway: (preferredPath)     => ipcRenderer.invoke('detect-gateway', preferredPath),
  learnDeviceId: (path, gatewayType, timeoutMs, requestId, learnFilter) => ipcRenderer.invoke('learn-device-id', path, gatewayType, timeoutMs, requestId, learnFilter),
  learnFts14emBaseId: (path, gatewayType, timeoutMs, requestId) => ipcRenderer.invoke('learn-fts14em-base-id', path, gatewayType, timeoutMs, requestId),
  cancelLearnDeviceId: (requestId) => ipcRenderer.invoke('cancel-learn-device-id', requestId),
  onFts14emLearnProgress: (callback) => { const listener = (_event, progress) => callback(progress); ipcRenderer.on('fts14em-learn-progress', listener); return () => ipcRenderer.removeListener('fts14em-learn-progress', listener); },
  writeSenderIdsToDevices: (payload) => ipcRenderer.invoke('write-sender-ids-to-devices', payload),
  cancelWriteSenderIds: () => ipcRenderer.invoke('cancel-write-sender-ids'),
  onWriteSenderProgress: (callback) => { const listener = (_event, progress) => callback(progress); ipcRenderer.on('write-sender-progress', listener); return () => ipcRenderer.removeListener('write-sender-progress', listener); },
  connectWriteGateway: (payload) => ipcRenderer.invoke('connect-write-gateway', payload),
  disconnectGateway: (payload) => ipcRenderer.invoke('disconnect-gateway', payload),
  saveProjectAs: (payload) => ipcRenderer.invoke('save-project-as', payload),
  openProject: (filePath) => ipcRenderer.invoke('open-project', typeof filePath === 'string' ? filePath : ''),
  onExternalProjectOpen: (callback) => {
    const listener = (_event, filePath) => callback(filePath);
    ipcRenderer.on('external-project-open', listener);
    return () => ipcRenderer.removeListener('external-project-open', listener);
  },
  notifyProjectOpenReady: () => ipcRenderer.send('project-open-listener-ready'),
  openDecentralizedTeachInHelp: (model = '') => ipcRenderer.invoke('open-decentralized-teach-in-help', String(model || '')),
  saveProject: (payload) => ipcRenderer.invoke('save-project', payload),
  setProjectDirty: (dirty) => ipcRenderer.send('project-dirty-changed', dirty === true),
  reportCloseSaveResult: (ok) => ipcRenderer.send('project-save-before-close-result', ok === true),
  getLanguage: () => ipcRenderer.invoke('get-language'),
  setLanguage: (language) => ipcRenderer.invoke('set-language', language),
  onMenuAction: (callback) => { const listener = (_event, action) => callback(action); ipcRenderer.on('menu-action', listener); return () => ipcRenderer.removeListener('menu-action', listener); },
  onUpdateDownloadProgress: (callback) => { const listener = (_event, progress) => callback(progress); ipcRenderer.on('update-download-progress', listener); return () => ipcRenderer.removeListener('update-download-progress', listener); },
  openDeviceDatabase: () => ipcRenderer.send('open-device-database'),
  closeDeviceDatabase: () => ipcRenderer.send('close-device-database'),
  loadDeviceDatabase: () => ipcRenderer.invoke('load-device-database'),
  openDeviceDatabaseFile: () => ipcRenderer.invoke('open-device-database-file'),
  saveDeviceDatabaseFile: (content) => ipcRenderer.invoke('save-device-database-file', content),
  saveDeviceDatabase: (database) => ipcRenderer.invoke('save-device-database', database),
  deviceDatabaseSaved: (database) => ipcRenderer.send('device-database-saved', database),
  onDeviceDatabaseChanged: (callback) => { const listener = (_event, database) => callback(database); ipcRenderer.on('device-database-changed', listener); return () => ipcRenderer.removeListener('device-database-changed', listener); },
  onLanguageChanged: (callback) => { const listener = (_event, language) => callback(language); ipcRenderer.on('language-changed', listener); return () => ipcRenderer.removeListener('language-changed', listener); },
  isElectron:  true,
});
