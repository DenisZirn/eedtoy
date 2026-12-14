const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(process.env.EEDTOY_TEST_APP_SOURCE || path.join(root, 'src/App.jsx'), 'utf8');
const main = fs.readFileSync(path.join(root, 'electron/main.js'), 'utf8');
const toolbar = source.slice(source.indexOf('<div className="topMeta projectActions">'), source.indexOf('</header>', source.indexOf('<div className="topMeta projectActions">')));
assert.match(toolbar, /onClick=\{handleSaveProject\}/, 'toolbar Save must use the existing save handler');
assert.match(toolbar, /onClick=\{handleSaveProjectAs\}/, 'toolbar Save As must use the existing Save As handler');
assert.match(toolbar, /t\("common\.saveProjectAs"\)/, 'toolbar Save As must be localized');
assert(toolbar.indexOf('onClick={handleSaveProject}') < toolbar.indexOf('onClick={handleSaveProjectAs}'), 'Save As follows Save');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'eedtoy-project-save-'));
const handlers = new Map();
const dialogs = { openPath: '', savePath: '', cancelSave: false };
const backend = {
  console, Buffer, path, fs: fsp, MAX_PROJECT_SIZE_BYTES: 20 * 1024 * 1024,
  t: key => key, safeProjectFileName: value => value,
  ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
  dialog: {
    showSaveDialog: async () => ({ canceled: dialogs.cancelSave, filePath: dialogs.savePath }),
    showOpenDialog: async () => ({ canceled: false, filePaths: [dialogs.openPath] }),
  },
};
vm.createContext(backend);
const validateStart = main.indexOf('const PROJECT_FORMAT =');
assert(validateStart >= 0);
vm.runInContext(main.slice(validateStart, main.indexOf("ipcMain.handle('get-language'", validateStart)), backend);
const openStart = main.indexOf("ipcMain.handle('open-project'");
vm.runInContext(main.slice(openStart, main.indexOf('function attachNativeEditContextMenu', openStart)), backend);

function renderer(initial = {}) {
  const context = {
    console, Date, Blob: class {}, DOMParser: class {}, URL: {},
    step: 2, gateway: { type: 'fam-usb', base_id: 'FF-A6-04-80', serial_path: 'COM16' },
    devices: [], extraGateways: [], form: {}, editIdx: null, yaml: 'OLD YAML', generatedGatewayBlocks: [],
    importFam14Gateway: true, importFgw14Gateway: true, pct14DetectedFam14: false,
    pct14DetectedFgw14: false, pct14GatewayBaseId: '', writeBusPort: '', writeTargetGatewayKey: '',
    writeBusPortManual:false, multiBusEnabled:false, busSystems:[], importBusId:"", writeBusId:"", writeConnectRequestRef:{current:0},
    language: 'de', projectFilePath: '', projectFileName: '', projectActionsRef: { current: {} },
    isElectron: true, t: key => key, runtimeText: value => value, setTimeout: () => 0,
    window: { electronAPI: {
      saveProject: payload => handlers.get('save-project')(null, payload),
      saveProjectAs: payload => handlers.get('save-project-as')(null, payload),
      openProject: () => handlers.get('open-project')(null),
    } },
    ...initial,
  };
  for (const name of ['Step', 'Gateway', 'Devices', 'ExtraGateways', 'Form', 'EditIdx', 'Yaml', 'GeneratedGatewayBlocks',
    'ImportFam14Gateway', 'ImportFgw14Gateway', 'Pct14DetectedFam14', 'Pct14DetectedFgw14', 'Pct14GatewayBaseId',
    'WriteBusPortManual', 'WriteGatewayConnection', 'ConnectingWriteGateway', 'MultiBusEnabled', 'BusSystems', 'ImportBusId', 'WriteBusId', 'WriteBusPort', 'WriteTargetGatewayKey', 'Errors', 'Copied', 'ImportMsg', 'MiniSafeImportMsg', 'DetectMsg',
    'LearnMsg', 'WriteSenderMsg', 'WriteSenderSummary', 'WriteSenderLog', 'ProjectFileName', 'ProjectFilePath', 'ProjectMsg']) {
    const key = name[0].toLowerCase() + name.slice(1);
    context['set' + name] = value => { context[key] = typeof value === 'function' ? value(context[key]) : value; };
  }
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('const APP_VERSION'), source.indexOf('export default function App()'))
    + '\nthis.helpers = { normalizeLoadedDeviceProfile, createEmptyForm, profileFor };', context);
  Object.defineProperty(context, 'profile', { get: () => context.helpers.profileFor(context.form.eep) });
  const projectStart = source.indexOf('  const buildProjectDocument =');
  const projectEnd = source.indexOf('  useEffect(() => {', source.indexOf('  projectActionsRef.current =', projectStart));
  const formStart = source.indexOf('  const changeEep =');
  const formEnd = source.indexOf('  const handleImportFam14GatewayToggle', formStart);
  const gatewayStart = source.indexOf('  const buildActiveExtraGateways =');
  const gatewayEnd = source.indexOf('  // Keep an already generated YAML', gatewayStart);
  vm.runInContext(source.slice(projectStart, projectEnd) + source.slice(formStart, formEnd)
    + source.slice(gatewayStart, gatewayEnd)
    + '\nthis.actions = { handleSaveProject, handleSaveProjectAs, handleOpenProject, handleAdd, changeEep };', context);
  return context;
}

const fws = {
  name: 'Weather before edit', dev_id: '01-23-45-67', eep: 'A5-13-01', profile_key: 'A5-13-01',
  platform: 'sensor', device_type: 'FWS61', model: 'FWS61, FWG14MS', eltako: 'FWS61, FWG14MS',
  sender_id: '', sender_eep: '', room: 'Old room',
};
const plain = value => JSON.parse(JSON.stringify(value));

(async () => {
  const file = path.join(temp, 'existing.eedtoy');
  fs.writeFileSync(file, 'OLD FILE');
  const app = renderer({ devices: [fws], form: { ...fws }, editIdx: 0, projectFilePath: file });
  app.actions.changeEep('A5-13-01-FWG14MS');
  app.form = { ...app.form, name: 'Wetter aktualisiert', room: 'Außen', dev_id: '00-00-18-10', fwg14ms_id_range: '2', bus_address: '00-00-00-3B' };
  await app.actions.handleSaveProject();
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.state.devices[0].name, 'Wetter aktualisiert');
  assert.equal(saved.state.devices[0].room, 'Außen');
  assert.equal(saved.state.devices[0].profile_key, 'A5-13-01-FWG14MS');
  assert.equal(saved.state.devices[0].dev_id, '00-00-18-10');
  assert.equal(saved.state.devices[0].bus_address, '00-00-00-3B');
  assert(saved.state.yaml.includes('Wetter aktualisiert') && saved.state.yaml.includes('00-00-18-10'));
  assert(!saved.state.yaml.includes('OLD YAML'));
  dialogs.openPath = file;
  await app.actions.handleOpenProject();
  for (const [key, value] of Object.entries(saved.state.devices[0])) assert.deepEqual(plain(app.devices[0][key]), value, key);
  assert.equal(app.form.name, 'Wetter aktualisiert');
  assert.equal(app.form.fwg14ms_id_range, '2');
  console.log('PASS: actual project save/open IPC retains edited profile, ID, range, name, room and fresh YAML.');

  const fwsFile = path.join(temp, 'fws.eedtoy');
  const fwsApp = renderer({ devices: [{ ...fws, name: 'FWG14MS is only a free display name' }], projectFilePath: fwsFile });
  await fwsApp.actions.handleSaveProject();
  dialogs.openPath = fwsFile;
  await fwsApp.actions.handleOpenProject();
  assert.equal(fwsApp.devices[0].profile_key, 'A5-13-01');
  assert.equal(fwsApp.devices[0].dev_id, '01-23-45-67');
  assert.equal(fwsApp.devices[0].device_type, 'FWS61');
  console.log('PASS: an explicitly selected FWS61 is not converted to FWG14MS by old shared model text or its free name.');

  // FTD14 forwards the weather station telegrams to FAM-USB. The actual
  // received ID must remain unchanged after switching FWS61 to FWG14MS,
  // saving the project and opening it again.
  const forwardedFile = path.join(temp, 'forwarded-weather.eedtoy');
  const forwardedFws = {
    ...fws, name: 'Wetterstation FTD14', dev_id: 'FF-AE-72-80',
    room: 'PCT14 Adresse 59', imported_from_pct14: true,
  };
  const forwardedApp = renderer({
    devices: [forwardedFws], form: { ...forwardedFws },
    editIdx: 0, projectFilePath: forwardedFile,
  });
  forwardedApp.actions.changeEep('A5-13-01-FWG14MS');
  assert.equal(forwardedApp.form.dev_id, 'FF-AE-72-80',
    'Changing FWS61 to FWG14MS keeps an existing radio receive ID');
  await forwardedApp.actions.handleSaveProject();
  const savedForwarded = JSON.parse(fs.readFileSync(forwardedFile, 'utf8'));
  assert.equal(savedForwarded.state.devices[0].dev_id, 'FF-AE-72-80');
  assert.equal(savedForwarded.state.devices[0].fwg14ms_id_range, 'manual');
  assert(savedForwarded.state.yaml.includes('id: "FF-AE-72-80"'));
  dialogs.openPath = forwardedFile;
  await forwardedApp.actions.handleOpenProject();
  assert.equal(forwardedApp.devices[0].dev_id, 'FF-AE-72-80');
  assert.equal(forwardedApp.form.dev_id, 'FF-AE-72-80');
  console.log('PASS: received FWG14MS radio ID survives profile change, project save/reopen and YAML generation.');

  const before = fs.readFileSync(file, 'utf8');
  app.form = { ...app.form, dev_id: 'invalid ID' };
  // An invalid FWG14MS receive ID must prevent replacing the saved project.
  app.form.name = '';
  await app.actions.handleSaveProject();
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(app.projectMsg, 'project.invalidDeviceEdit');
  assert(Object.keys(app.errors).length > 0);
  console.log('PASS: invalid edits do not overwrite the file or report a false success.');

  const newFile = path.join(temp, 'new.eedtoy');
  dialogs.savePath = newFile;
  const newApp = renderer({ devices: [fws], form: { ...fws, name: 'Unconfirmed new device' }, editIdx: null });
  await newApp.actions.handleSaveProject();
  assert.equal(newApp.projectFilePath, newFile);
  assert.equal(JSON.parse(fs.readFileSync(newFile, 'utf8')).state.devices.length, 1);
  console.log('PASS: first Save uses Save As, while a new device still requires explicit Add.');

  const canceled = renderer({ devices: [fws], form: { ...fws, name: 'Canceled draft' }, editIdx: 0 });
  dialogs.cancelSave = true;
  await canceled.actions.handleSaveProjectAs();
  assert.equal(canceled.projectFilePath, '');
  assert.equal(canceled.devices[0].name, fws.name);
  dialogs.cancelSave = false;

  const legacy = JSON.parse(fs.readFileSync(fwsFile, 'utf8'));
  legacy.state.editIdx = 0;
  legacy.state.form = { ...fws, name: 'Draft from previous version', room: 'Recovered room' };
  fs.writeFileSync(fwsFile, JSON.stringify(legacy));
  dialogs.openPath = fwsFile;
  await fwsApp.actions.handleOpenProject();
  assert.equal(fwsApp.form.name, 'Draft from previous version');
  await fwsApp.actions.handleSaveProject();
  await fwsApp.actions.handleOpenProject();
  assert.equal(fwsApp.devices[0].name, 'Draft from previous version');
  assert.equal(fwsApp.devices[0].room, 'Recovered room');
  console.log('PASS: canceled Save As preserves state, and older saved edit forms can be recovered and saved correctly.');
  const multiFile = path.join(temp, 'multi.eedtoy');
  const buses = [{id:'house',name:'Haus',base_id:'FF-AA-00-00',hasFam14:true}, {id:'flat',name:'Wohnung',base_id:'FF-BB-00-00',hasFam14:true}];
  const multi = renderer({ multiBusEnabled:true, busSystems:buses, importBusId:'flat',writeBusId:'house',
    devices:buses.map((bus,i)=>({eep:'M5-38-08',name:bus.name,dev_id:'00-00-00-01',platform:'light',bus_system_id:bus.id,bus_base_id:bus.base_id,sender_id:i?'FF-A6-04-82':'FF-A6-04-81'})),
    projectFilePath:multiFile });
  await multi.actions.handleSaveProject();
  const savedMulti = JSON.parse(fs.readFileSync(multiFile,'utf8'));
  assert.equal(savedMulti.state.busSystems.length,2);
  dialogs.openPath=multiFile;
  await multi.actions.handleOpenProject();
  assert.equal(multi.multiBusEnabled,true);
  assert.equal(multi.busSystems[1].name,'Wohnung');
  assert.equal(multi.importBusId,'flat');
  assert.equal(multi.writeBusId,'house');
  assert.equal(multi.devices.length,2);
  assert(multi.yaml.includes('FF-AA-00-01')&&multi.yaml.includes('FF-BB-00-01')&&multi.yaml.includes('FF-A6-04-82'));
  console.log('PASS: real project save/open preserves both bus assignments, names, sender IDs and current selections.');
  const routedFile = path.join(temp, 'routed.eedtoy');
  const routedDevice = {
    ...fws,
    export_gateway_key:'fam-usb|FF-A6-04-80',
    sender_programming_pending:true,
    imported_from_pct14:true,
  };
  const routedProject = renderer({
    devices:[routedDevice],
    projectFilePath:routedFile,
    extraGateways:[{type:'fgw14usb',base_id:'FF-AA-BB-00'}],
  });
  await routedProject.actions.handleSaveProject();
  const savedRouted = JSON.parse(fs.readFileSync(routedFile,'utf8'));
  assert.equal(savedRouted.state.devices[0].export_gateway_key,'fam-usb|FF-A6-04-80');
  assert.equal(savedRouted.state.devices[0].sender_programming_pending,true);
  dialogs.openPath=routedFile;
  await routedProject.actions.handleOpenProject();
  assert.equal(routedProject.devices[0].export_gateway_key,'fam-usb|FF-A6-04-80');
  assert.equal(routedProject.devices[0].sender_programming_pending,true);
  assert(routedProject.yaml.includes('device_type: fam-usb'));
  assert(!routedProject.yaml.includes('device_type: fgw14usb'));
  console.log('PASS: actual project save/open retains gateway route and pending sender-ID warning.');
  console.log('All project save/open roundtrip regressions passed.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temp, { recursive: true, force: true }));
