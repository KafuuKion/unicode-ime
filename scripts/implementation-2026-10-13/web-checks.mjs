import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import ts from '../../Web/node_modules/typescript/lib/typescript.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const reportName=process.argv[2]??'web-checks';
if(!/^[a-zA-Z0-9._-]+$/.test(reportName))throw new Error('Invalid report filename');
const evidence={timestamp:new Date().toISOString(),scope:'Lightweight source-transpilation VM regression checks; no browser or native UI acceptance',nodeVersion:process.version,checks:[]};
const cases=[];
function check(name,body){cases.push({name,body});}
const document={activeElement:null,visibilityState:'visible',addEventListener(){}};
let selectedText='',reduced=false,writtenText='',timerSequence=0;
const timers=new Map(),microtasks=[];
class HTMLElement{
  constructor(tagName='BUTTON'){this.tagName=tagName;this.isConnected=true;this.disabled=false;this.focusCount=0;this.hidden=false;this.tabIndex=0;this.visible=true;}
  matches(selector){return selector===':disabled'?this.disabled:selector==='input, textarea, select'&&['INPUT','TEXTAREA','SELECT'].includes(this.tagName);}
  focus(){document.activeElement=this;this.focusCount++;}
  getClientRects(){return this.visible?[{}]:[];}
}
class HTMLTextAreaElement extends HTMLElement{constructor(){super('TEXTAREA');}}
class HTMLInputElement extends HTMLElement{constructor(){super('INPUT');this.type='text';}}
const navigator={languages:['en'],serviceWorker:{controller:{}},clipboard:{async writeText(text){writtenText=text;}}};
const window={addEventListener(){},getSelection:()=>({toString:()=>selectedText})};
const common={Intl,URL,crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,Uint32Array,HTMLElement,HTMLInputElement,HTMLTextAreaElement,document,navigator,window,localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:reduced}),setTimeout:(body)=>{const id=++timerSequence;timers.set(id,body);return id;},clearTimeout:id=>timers.delete(id),queueMicrotask:body=>microtasks.push(body)};
const moduleContext=vm.createContext(common);
const modules=new Map();
function load(filename){
  if(modules.has(filename))return modules.get(filename);
  const exports={};modules.set(filename,exports);
  const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const require=specifier=>specifier==='node:test'?{default:check}:specifier==='node:assert/strict'?{default:assert}:load(path.resolve(path.dirname(filename),specifier.replace(/\.js$/,'.ts')));
  vm.runInContext(`(function(exports,require){${source}\n})`,moduleContext,{filename})(exports,require);
  return exports;
}
const {UnicodeImeApp}=load(path.join(root,'Web/src/ui/app.ts'));
load(path.join(root,'Web/tests/preferences.test.ts'));
function classList(){const values=new Set();return{add:value=>values.add(value),remove:value=>values.delete(value),contains:value=>values.has(value)};}
function appHarness(){
  const app=Object.create(UnicodeImeApp.prototype);
  const output=new HTMLElement('PRE');
  app.textarea=new HTMLTextAreaElement();
  app.settingsPanel={classList:classList()};
  app.resultScrim={classList:classList(),hidden:true,offsetWidth:0};
  app.resultDialog={open:false,classList:classList(),showModalCount:0,querySelector:()=>output,showModal(){this.open=true;this.showModalCount++;},close(){this.open=false;app.finishDialogClose();}};
  app.resultReturnFocus=null;app.resultCloseTimer=null;app.observedWorkers=new WeakSet();app.registration=null;app.pendingWorker=null;app.manualUpdateRequested=false;
  app.model={preferences:{autoUpdate:true,locale:'en'}};
  app.currentResult=()=>({output:'甲乙丙 丁戊己',error:null});
  app.renderResultDialog=()=>{};app.message=()=>{};app.checkForUpdate=async()=>{};
  return{app,output};
}
function keyboardEvent(target,key='c',modifier='meta'){return{target,key,metaKey:modifier==='meta',ctrlKey:modifier==='ctrl',shiftKey:false,prevented:false,preventDefault(){this.prevented=true;}};}
function flushMicrotasks(){while(microtasks.length)microtasks.shift()();}
function flushTimers(){for(const [id,body]of [...timers]){timers.delete(id);body();}}

check('Cmd/Ctrl+C preserves nonempty text selections in result and dialog, including button focus',async()=>{
  for(const dialogOpen of [false,true])for(const tag of ['PRE','BUTTON'])for(const modifier of ['meta','ctrl']){
    const {app}=appHarness();app.resultDialog.open=dialogOpen;document.activeElement=new HTMLElement(tag);selectedText='甲乙丙';writtenText='sentinel';
    const event=keyboardEvent(document.activeElement,'c',modifier);app.keyDown(event);await Promise.resolve();
    assert.equal(event.prevented,false);assert.equal(writtenText,'sentinel');
  }
  const {app}=appHarness();document.activeElement=new HTMLElement('PRE');selectedText=' ';writtenText='sentinel';const event=keyboardEvent(document.activeElement);app.keyDown(event);assert.equal(event.prevented,false);assert.equal(writtenText,'sentinel');
});
check('Cmd/Ctrl+C copies the complete current result when no text is selected',async()=>{
  for(const dialogOpen of [false,true])for(const tag of ['PRE','BUTTON'])for(const modifier of ['meta','ctrl']){
    const {app}=appHarness();app.resultDialog.open=dialogOpen;document.activeElement=new HTMLElement(tag);selectedText='';writtenText='sentinel';
    const event=keyboardEvent(document.activeElement,'c',modifier);app.keyDown(event);await Promise.resolve();
    assert.equal(event.prevented,true);assert.equal(writtenText,'甲乙丙 丁戊己');
  }
});
check('copy buttons still copy the complete result while a substring is selected',async()=>{
  const {app}=appHarness();selectedText='甲乙丙';writtenText='sentinel';document.activeElement=new HTMLElement('BUTTON');await app.copyResult();assert.equal(writtenText,'甲乙丙 丁戊己');
});
check('modified C shortcuts remain native while Shift+Z still requests redo',()=>{
  const {app}=appHarness();document.activeElement=new HTMLElement('PRE');selectedText='';writtenText='sentinel';
  for(const modifier of ['meta','ctrl'])for(const [altKey,shiftKey]of [[true,false],[false,true],[true,true]]){const event={...keyboardEvent(document.activeElement,'c',modifier),altKey,shiftKey};app.keyDown(event);assert.equal(event.prevented,false);assert.equal(writtenText,'sentinel');}
  let historyDirection;app.history=direction=>{historyDirection=direction;};const redo={...keyboardEvent(document.activeElement,'z'),shiftKey:true};app.keyDown(redo);assert.equal(redo.prevented,true);assert.equal(historyDirection,'redo');
});
check('editor and settings text fields retain native copy behavior',()=>{
  const {app}=appHarness();selectedText='';writtenText='sentinel';document.activeElement=app.textarea;const editorEvent=keyboardEvent(app.textarea);app.keyDown(editorEvent);assert.equal(editorEvent.prevented,false);
  document.activeElement=new HTMLInputElement();const settingsEvent=keyboardEvent(document.activeElement);app.keyDown(settingsEvent);assert.equal(settingsEvent.prevented,false);assert.equal(writtenText,'sentinel');
});
check('result dialog opens modally and restores the invoking control after animated Escape close',()=>{
  const {app,output}=appHarness();const trigger=new HTMLElement('BUTTON');document.activeElement=trigger;reduced=false;
  app.openDialog();flushMicrotasks();assert.equal(app.resultDialog.showModalCount,1);assert.equal(document.activeElement,output);assert.equal(app.resultScrim.hidden,false);
  const escape=keyboardEvent(output,'Escape','none');app.keyDown(escape);assert.equal(escape.prevented,true);assert.equal(app.resultDialog.open,true);assert.equal(app.resultDialog.classList.contains('closing'),true);
  flushTimers();assert.equal(app.resultDialog.open,false);assert.equal(document.activeElement,trigger);assert.equal(app.resultScrim.hidden,true);
});
check('reopening during the exit animation cancels the old close and keeps the original return focus',()=>{
  const {app}=appHarness();const trigger=new HTMLElement('BUTTON');document.activeElement=trigger;app.openDialog();flushMicrotasks();app.closeDialog();app.openDialog();flushMicrotasks();flushTimers();
  assert.equal(app.resultDialog.open,true);assert.equal(app.resultDialog.showModalCount,1);assert.equal(app.resultDialog.classList.contains('closing'),false);assert.equal(app.resultReturnFocus,trigger);
  app.closeDialog();flushTimers();assert.equal(document.activeElement,trigger);
});
check('dialog focus falls back to the editor after the invoking control disappears or becomes disabled',()=>{
  for(const disabled of [false,true]){const {app}=appHarness();const trigger=new HTMLElement('BUTTON');document.activeElement=trigger;app.openDialog();flushMicrotasks();trigger.isConnected=disabled;trigger.disabled=disabled;app.closeDialog();flushTimers();assert.equal(document.activeElement,app.textarea);}
});
check('dialog Tab cycles visible enabled controls in both directions and recovers outside focus',()=>{
  const {app}=appHarness();app.resultDialog.open=true;const first=new HTMLElement(),middle=new HTMLElement('PRE'),last=new HTMLElement();const hidden=new HTMLElement(),disabled=new HTMLElement(),untabbable=new HTMLElement(),invisible=new HTMLElement();hidden.hidden=true;disabled.disabled=true;untabbable.tabIndex=-1;invisible.visible=false;app.resultDialog.querySelectorAll=()=>[first,hidden,disabled,middle,untabbable,invisible,last];
  document.activeElement=first;for(const expected of [middle,last,first]){const event=keyboardEvent(document.activeElement,'Tab','none');app.keyDown(event);assert.equal(event.prevented,true);assert.equal(document.activeElement,expected);}
  for(const expected of [last,middle,first]){const event={...keyboardEvent(document.activeElement,'Tab','none'),shiftKey:true};app.keyDown(event);assert.equal(event.prevented,true);assert.equal(document.activeElement,expected);}
  document.activeElement=new HTMLElement('BODY');app.keyDown(keyboardEvent(document.activeElement,'Tab','none'));assert.equal(document.activeElement,first);document.activeElement=new HTMLElement('BODY');app.keyDown({...keyboardEvent(document.activeElement,'Tab','none'),shiftKey:true});assert.equal(document.activeElement,last);
  for(const modifier of ['meta','ctrl','alt']){document.activeElement=first;const event={...keyboardEvent(first,'Tab',modifier),altKey:modifier==='alt'};app.keyDown(event);assert.equal(event.prevented,false);assert.equal(document.activeElement,first);}
});
check('worker already installing at attachment is observed once and offered when installed',()=>{
  const {app}=appHarness();const listeners=new Map();let workerSubscriptions=0,offers=0;
  const worker={state:'installing',addEventListener(name,handler){assert.equal(name,'statechange');workerSubscriptions++;listeners.set(name,handler);}};
  const registration={installing:worker,waiting:null,addEventListener(name,handler){listeners.set(name,handler);}};
  app.offerUpdate=()=>{offers++;};app.attachServiceWorker(registration);app.attachServiceWorker(registration);listeners.get('updatefound')();
  assert.equal(workerSubscriptions,1);assert.equal(offers,0);worker.state='installed';registration.installing=null;registration.waiting=worker;listeners.get('statechange')();assert.equal(offers,1);
});
check('already-installed workers are handled immediately and automatic checks respect preferences',()=>{
  for(const [autoUpdate,manual,controller,expected]of [[true,false,{},1],[false,true,{},1],[false,false,{},0],[true,false,null,0]]){
    const {app}=appHarness();let offers=0;app.model.preferences.autoUpdate=autoUpdate;app.manualUpdateRequested=manual;navigator.serviceWorker.controller=controller;
    const worker={state:'installed',addEventListener(){}};app.offerUpdate=()=>{offers++;};app.attachServiceWorker({installing:worker,waiting:null,addEventListener(){}});assert.equal(offers,expected);
  }
  navigator.serviceWorker.controller={};
});

function workerHarness(){
  const scope='https://unicode.test/ime/',prefix=`unicode-ime-shell:${encodeURIComponent(scope)}:`,current=`${prefix}__BUILD_VERSION__`;
  const sibling=`unicode-ime-shell:${encodeURIComponent('https://unicode.test/other/')}:old`;
  const cacheNames=new Map([[current,new Map()],[`${prefix}old`,new Map()],[sibling,new Map()],['another-app',new Map()],['unicode-ime-shell-legacy',new Map()]]);
  const listeners=new Map(),deleted=[],opened=[];let claims=0,networkCount=0,skipCount=0,storageUnavailable=false,quotaExceeded=false;
  const response=()=>({ok:true,payload:'network',clone(){return response();}});
  const caches={async keys(){return [...cacheNames.keys()];},async delete(name){deleted.push(name);return cacheNames.delete(name);},async match(){throw new Error('Global cache lookup must not be used');},async open(name){opened.push(name);if(storageUnavailable)throw new Error('storage unavailable');if(!cacheNames.has(name))cacheNames.set(name,new Map());const entries=cacheNames.get(name);return{async match(request){return entries.get(request.url);},async put(request,value){if(quotaExceeded)throw new Error('quota exceeded');entries.set(request.url,value);},async addAll(urls){for(const url of urls)entries.set(new URL(url,scope).href,response());}};}};
  const self={registration:{scope},location:{origin:'https://unicode.test'},clients:{async claim(){claims++;}},async skipWaiting(){skipCount++;},addEventListener(name,handler){listeners.set(name,handler);}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'Web/public/service-worker.js'),'utf8'),{self,caches,URL,encodeURIComponent,fetch:async()=>{networkCount++;return response();}});
  async function fetchRequest(url,method='GET'){let pending;const writes=[];listeners.get('fetch')({request:{url,method},respondWith(promise){pending=promise;},waitUntil(promise){writes.push(promise);}});const result=pending?await pending:null;await Promise.all(writes);return result;}
  return{scope,prefix,current,sibling,cacheNames,listeners,deleted,opened,fetchRequest,setStorageUnavailable:value=>{storageUnavailable=value;},setQuotaExceeded:value=>{quotaExceeded=value;},stats:()=>({claims,networkCount,skipCount})};
}
check('cache cleanup deletes only obsolete caches owned by the current application scope',async()=>{
  const h=workerHarness();let pending;h.listeners.get('activate')({waitUntil(promise){pending=promise;}});await pending;
  assert.deepEqual(h.deleted,[`${h.prefix}old`]);assert.equal(h.cacheNames.has(h.current),true);assert.equal(h.cacheNames.has(h.sibling),true);assert.equal(h.cacheNames.has('another-app'),true);assert.equal(h.cacheNames.has('unicode-ime-shell-legacy'),true);assert.equal(h.stats().claims,1);
});
check('fetch uses only the current cache and does not intercept requests outside its scope',async()=>{
  const h=workerHarness(),url=`${h.scope}styles.css`;h.cacheNames.get(h.sibling).set(url,{ok:true,payload:'foreign-cache'});
  const first=await h.fetchRequest(url);assert.equal(first.payload,'network');assert.equal(h.stats().networkCount,1);
  const second=await h.fetchRequest(url);assert.equal(second.payload,'network');assert.equal(h.stats().networkCount,1);assert.ok(h.opened.every(name=>name===h.current));
  for(const [outside,method]of [['https://unicode.test/other/styles.css','GET'],['https://different.test/ime/styles.css','GET'],[`${h.scope}data`,'POST']])assert.equal(await h.fetchRequest(outside,method),null);
});
check('network responses remain usable when cache storage or quota fails',async()=>{
  const unavailable=workerHarness();unavailable.setStorageUnavailable(true);assert.equal((await unavailable.fetchRequest(`${unavailable.scope}styles.css`)).payload,'network');
  const quota=workerHarness();quota.setQuotaExceeded(true);assert.equal((await quota.fetchRequest(`${quota.scope}styles.css`)).payload,'network');
});
check('skip waiting remains attached to the message event lifetime',async()=>{
  const h=workerHarness();let pending;h.listeners.get('message')({data:{type:'SKIP_WAITING'},waitUntil(promise){pending=promise;}});await pending;assert.equal(h.stats().skipCount,1);
});

for(const {name,body}of cases){try{await body();evidence.checks.push({name,passed:true});}catch(error){evidence.checks.push({name,passed:false,error:String(error),stack:error.stack});process.exitCode=1;}}
evidence.passed=evidence.checks.every(result=>result.passed);evidence.checkCount=evidence.checks.length;
const requestedPath=path.join(root,'data/implementation-2026-10-13',`${reportName}.json`);
const reportPath=fs.existsSync(requestedPath)?path.join(path.dirname(requestedPath),`${reportName}-${Date.now()}.json`):requestedPath;
fs.writeFileSync(reportPath,JSON.stringify(evidence,null,2)+'\n');
process.stdout.write(JSON.stringify(evidence,null,2)+'\n');
