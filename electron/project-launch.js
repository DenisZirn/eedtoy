'use strict';

const path = require('node:path');

// Windows file associations launch EEDTOY.exe with the file as an argv item.
// On macOS Finder delivers the file using Electron's open-file event.
function projectPathFromArguments(argv, workingDirectory = process.cwd(), platform = process.platform) {
  if (!Array.isArray(argv)) return '';
  const flavor = platform === 'win32' ? path.win32 : path.posix;
  for (const arg of argv.slice(1)) {
    if (typeof arg !== 'string') continue;
    const value = arg.trim().replace(/^"(.*)"$/, '$1');
    // Ignore Chromium switches and unrelated files; do not treat an updater
    // flag or a JSON export as an editable EEDTOY project.
    if (!value || value.startsWith('-') || flavor.extname(value).toLowerCase() !== '.eedtoy') continue;
    return flavor.isAbsolute(value)
      ? flavor.normalize(value)
      : flavor.resolve(workingDirectory, value);
  }
  return '';
}

// Hold requests until the React renderer has installed its IPC listener.
// Only the latest pending double-click is relevant during cold startup.
function createProjectOpenQueue(initialPath = '') {
  let pending = initialPath || '';
  let ready = false;
  return {
    enqueue(filePath) { if (filePath) pending = filePath; },
    rendererReady() { ready = true; },
    rendererNotReady() { ready = false; },
    takeIfReady() {
      if (!ready || !pending) return '';
      const result = pending;
      pending = '';
      return result;
    },
  };
}

module.exports = { projectPathFromArguments, createProjectOpenQueue };
