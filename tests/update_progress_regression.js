const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'electron/main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'electron/preload.js'), 'utf8');
const markup = fs.readFileSync(path.join(root, 'electron/update-download-progress.html'), 'utf8');

assert.match(preload, /onUpdateDownloadProgress/, 'Preload exposes update progress events');
assert.match(markup, /<progress/, 'A native progress bar is visible');
assert.match(markup, /onUpdateDownloadProgress/, 'Download progress UI subscribes to events');
assert.match(main, /progressDialog\.update\(received\)/, 'Stream reports received installer bytes');
assert.match(main, /progressDialog\.close\(\)/, 'Download progress dialog is dismissed');
assert.match(main, /testCurrentDownload: true/, 'Manual menu provides a same-version download test');
assert.match(main, /if \(testCurrentDownload\)/, 'Same-version download uses a test-only completion path');
assert.match(main, /await fs\.rm\(targetDir, \{ recursive: true, force: true \}\)/, 'Test download deletes the temporary installer');


const start = main.indexOf('function showUpdateDownloadProgress(expectedSize)');
const end = main.indexOf('async function checkForApplicationUpdate(', start);
assert(start > 0 && end > start, 'Progress window helper exists');

let win;
const parent = {
  isDestroyed: () => false,
  setProgressBar: value => parent.progressValues.push(value),
  progressValues: [],
};
class FakeWindow {
  constructor(options) {
    this.options = options;
    this.callbacks = new Map();
    this.sent = [];
    this.destroyed = false;
    this.webContents = {
      once: (name, callback) => this.callbacks.set(name, callback),
      send: (name, state) => this.sent.push({ name, state }),
    };
    win = this;
  }
  loadFile(file, options) { this.file = file; this.query = options.query; return Promise.resolve(); }
  isDestroyed() { return this.destroyed; }
  show() { this.shown = true; }
  setClosable(value) { this.closable = value; }
  close() { this.destroyed = true; }
}
const context = {
  BrowserWindow: FakeWindow,
  mainWindow: parent,
  currentLanguage: 'de',
  getAppIconPath: () => 'icon.ico',
  path,
  __dirname: path.join(root, 'electron'),
  console,
};
vm.createContext(context);
vm.runInContext(main.slice(start, end) + '\nthis.showUpdateDownloadProgress = showUpdateDownloadProgress;', context);
const progress = context.showUpdateDownloadProgress(1000);
assert.equal(win.options.modal, true, 'Progress window blocks competing dialogs');
assert.equal(win.query.lang, 'de');
progress.update(100);
assert.equal(win.sent.length, 0, 'Progress starts safely before dialog finishes loading');
win.callbacks.get('did-finish-load')();
assert.equal(win.shown, true);
assert.equal(win.sent[0].state.percent, 10);
progress.update(104);
assert.equal(win.sent.length, 1, 'Same-percent chunks do not overload IPC');
progress.update(500);
assert.equal(win.sent[1].state.percent, 50);
progress.update(1000, 'verify');
assert.equal(win.sent.at(-1).state.phase, 'verify');
progress.close();
assert.equal(win.destroyed, true);
assert.equal(parent.progressValues.at(-1), -1, 'Windows taskbar progress resets');
progress.close();
console.log('PASS: update download shows progress and cleans up safely.');
