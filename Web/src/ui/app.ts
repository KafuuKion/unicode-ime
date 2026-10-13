import { COMBINING_EFFECTS, type ZalgoPlacement } from '../core/combining.js';
import { type DakutenCategory } from '../core/dakuten.js';
import { decodeEscapes, encodeEscapes } from '../core/escapes.js';
import { INTERLEAVE_CHARACTERS, interleaveDisplay, type InterleavePosition } from '../core/interleave.js';
import { applyTransformation, TRANSFORMATIONS } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { HOST_STYLE_ORDER, tagScalarCount, TEXT_STYLES, transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { conversionErrorMessage, escapeIssueMessage, LOCALE_IDS, localeName, messages, type LocaleId } from '../localization.js';
import { AppModel, type SectionId } from '../state/model.js';
import { savePreferences, type ThemePreference } from '../state/preferences.js';

interface Result { readonly output:string; readonly title:string; readonly error:string|null; readonly issues:readonly string[]; readonly tagCount:number|null; }
interface NavControl { readonly section:SectionId; readonly control:HTMLButtonElement; readonly label:HTMLSpanElement; readonly mobile:boolean; }

function element<K extends keyof HTMLElementTagNameMap>(tag:K,className?:string,text?:string):HTMLElementTagNameMap[K]{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function button(text:string,action:()=>void,className=''):HTMLButtonElement{const node=element('button',className,text);node.type='button';node.addEventListener('click',action);return node;}
function option(value:string,label:string):HTMLOptionElement{const node=element('option','',label);node.value=value;return node;}
function field(labelNode:HTMLElement,control:HTMLElement):HTMLLabelElement{const label=element('label','field');label.append(labelNode,control);return label;}
function catalogName(catalog:Readonly<Record<string,string>>,id:string):string{return catalog[id]??id;}
function isEditableTarget(target:EventTarget|null):boolean{return target instanceof HTMLElement&&(target.matches('input, textarea, select')||target.isContentEditable);}
function isTextInputTarget(target:EventTarget|null):target is HTMLInputElement|HTMLTextAreaElement{
  if(!(target instanceof HTMLElement))return false;
  if(target instanceof HTMLTextAreaElement)return true;
  if(target instanceof HTMLInputElement){
    const type=target.type.toLowerCase();
    return !type||['text','search','url','tel','email','password','number'].includes(type);
  }
  return target.isContentEditable;
}
function reducedMotion():boolean{return matchMedia('(prefers-reduced-motion: reduce)').matches;}
type ResolvedTheme='light'|'dark';
const THEME_COLORS:Readonly<Record<ResolvedTheme,string>>={light:'#edf3f2',dark:'#141b1b'};
function setResolvedTheme(theme:ResolvedTheme):void{document.documentElement.dataset.theme=theme;document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content',THEME_COLORS[theme]);}

const ICON_PATHS={
  style:['M2.5 19 7.8 5h1.6l5.3 14M4.6 14h8.1','M21.5 12.5a3.4 3.4 0 1 0 0 5.2M21.5 12v7'],
  transform:['M4 7h12m-4-4 4 4-4 4','M20 17H8m4-4-4 4 4 4'],
  code:['m9 6-6 6 6 6m6-12 6 6-6 6m-2-14-2 16'],
  settings:['M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0','M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21H9.6v-.08A1.7 1.7 0 0 0 8 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3V9.6h.08A1.7 1.7 0 0 0 4.6 8a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.08A1.7 1.7 0 0 0 16 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.15.37.36.7.64.98.3.28.68.43 1.08.43H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z'],
  undo:['M9 3 5 7l4 4M5 7h8a6 6 0 1 1-6 6'],redo:['m15 3 4 4-4 4m4-4h-8a6 6 0 1 0 6 6'],bottom:['M12 4v12m-5-5 5 5 5-5M5 20h14'],
  clipboard:['M5 4h14v17H5zM9 4V2.5h6V4','M12 8v8m-3-3 3 3 3-3'],copy:['M9 9h10v10H9zM5 15H4V4h11v1'],replace:['M4 12h10m-4-4 4 4-4 4M17 5h3v14h-3'],clear:['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5'],expand:['M9 4H4v5m0-5 6 6m5 10h5v-5m0 5-6-6'],close:['m6 6 12 12M18 6 6 18'],
  refresh:['M20 12a8 8 0 1 1-2.34-5.66L20 8','M20 4v4h-4'],check:['m5 12 4 4L19 6'],chevron:['m9 6 6 6-6 6'],spark:['m12 2 1.4 5.6L19 9l-5.6 1.4L12 16l-1.4-5.6L5 9l5.6-1.4L12 2Zm7 13 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z'],
} as const;
type IconName=keyof typeof ICON_PATHS;
function icon(name:IconName):SVGSVGElement{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');for(const value of ICON_PATHS[name]){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',value);svg.append(path);}return svg;}
function setIconButtonLabel(node:HTMLButtonElement,label:string):void{node.setAttribute('aria-label',label);node.title=label;}
function iconButton(label:string,name:IconName,action:()=>void,className=''):HTMLButtonElement{const node=button('',action,[className,'glass-button','icon-button'].filter(Boolean).join(' '));node.append(icon(name));setIconButtonLabel(node,label);return node;}
function labeledIconButton(label:string,name:IconName,action:()=>void,className=''):HTMLButtonElement{const node=button('',action,[className,'glass-button','labeled-icon-button'].filter(Boolean).join(' '));node.append(icon(name),element('span','',label));node.setAttribute('aria-label',label);return node;}

export class UnicodeImeApp{
  private readonly model=new AppModel();
  private readonly textarea=element('textarea','editor');
  private readonly editorCard=element('section','editor-card glass-panel');
  private readonly dropHint=element('span','drop-hint');
  private readonly panel=element('section','catalog glass-panel');
  private readonly resultBox=element('div','result-card');
  private readonly resultDock=element('section','result-dock glass-panel');
  private readonly status=element('button','transient-notice glass-panel');
  private readonly statusText=element('span');
  private readonly title=element('h1');
  private readonly sideNav=element('nav','section-nav');
  private readonly mobileGroup=element('div','mobile-section-group glass-panel');
  private readonly mobileShelf=element('nav','mobile-shelf');
  private readonly navControls:NavControl[]=[];
  private readonly undoButton=iconButton('','undo',()=>this.history('undo'));
  private readonly redoButton=iconButton('','redo',()=>this.history('redo'));
  private readonly scrollBottomButton=iconButton('','bottom',()=>this.scrollToBottom());
  private readonly editorLabel=element('span','editor-label');
  private readonly readClipboardButton=iconButton('','clipboard',()=>void this.readClipboard());
  private readonly languageLabel=element('strong');
  private readonly blurLabel=element('strong');
  private readonly blurSlider=element('input','blur-slider') as HTMLInputElement;
  private readonly blurInput=element('input') as HTMLInputElement;
  private readonly limitLabel=element('strong');
  private readonly preferencesHelp=element('p','settings-footnote');
  private readonly languageSelect=element('select');
  private readonly limitInput=element('input') as HTMLInputElement;
  private readonly settingsPanel=element('aside','settings-panel glass-panel');
  private readonly settingsTitle=element('h2');
  private readonly settingsEyebrow=element('p','eyebrow');
  private readonly settingsClose=iconButton('','close',()=>this.setSettings(false),'compact');
  private readonly scrim=element('div','scrim');
  private readonly resultScrim=element('div','result-scrim');
  private readonly themeLabel=element('span','setting-label');
  private readonly themeButtons=new Map<ThemePreference,{button:HTMLButtonElement;label:HTMLSpanElement}>();
  private readonly autoUpdateTitle=element('strong');
  private readonly autoUpdateDetail=element('small');
  private readonly autoUpdateToggle=element('input','toggle') as HTMLInputElement;
  private readonly manualUpdateTitle=element('strong');
  private readonly manualUpdateDetail=element('small');
  private readonly manualUpdateButton=button('',()=>void this.checkForUpdate(true),'setting-row action-row');
  private readonly resultDialog=element('dialog','result-dialog glass-panel');
  private readonly updateNotice=element('section','update-notice glass-panel');
  private readonly updateHeading=element('strong');
  private readonly updateDetail=element('span');
  private readonly updateNowButton=button('',()=>this.applyUpdate(),'glass-button accent');
  private readonly updateLaterButton=button('',()=>this.setUpdateNotice(false),'glass-button');
  private registration:ServiceWorkerRegistration|null=null;
  private pendingWorker:ServiceWorker|null=null;
  private readonly observedWorkers=new WeakSet<ServiceWorker>();
  private settingsReturnFocus:HTMLElement|null=null;
  private resultReturnFocus:HTMLElement|null=null;
  private resultCloseTimer:ReturnType<typeof setTimeout>|null=null;
  private manualUpdateRequested=false;
  private dragDepth=0;
  private resultDockPresented=false;
  private fixedLayoutFrame=0;

  constructor(private readonly root:HTMLElement){this.build();this.applyTheme(this.model.preferences.theme,false);this.applyBlur(this.model.preferences.blurRadiusPx);this.refreshLocale();}
  private get locale():LocaleId{return this.model.preferences.locale;}
  private get text(){return messages(this.locale);}

  private build():void{
    this.root.className='app-shell';
    this.root.append(element('div','ambient ambient-a'),element('div','ambient ambient-b'),element('div','ambient ambient-c'));
    const sidebar=element('aside','sidebar glass-panel');
    const brand=element('div','brand');brand.append(element('span','brand-mark','U'),element('span','','Unicode IME'));sidebar.append(brand);
    const mobileBubble=element('span','nav-selection-bubble');mobileBubble.setAttribute('aria-hidden','true');this.mobileGroup.append(mobileBubble);
    const sideBubble=element('span','nav-selection-bubble');sideBubble.setAttribute('aria-hidden','true');this.sideNav.append(sideBubble);
    for(const id of ['styles','transformations','escapes'] as const){
      const select=():void=>this.setSection(id);
      const sideLabel=element('span');const side=button('',select,'nav-item');side.dataset.section=id;side.append(icon(id==='styles'?'style':id==='transformations'?'transform':'code'),sideLabel);
      const tabLabel=element('span');const tab=button('',select,'mobile-item');tab.dataset.section=id;tab.append(icon(id==='styles'?'style':id==='transformations'?'transform':'code'),tabLabel);
      this.sideNav.append(side);this.mobileGroup.append(tab);this.navControls.push({section:id,control:side,label:sideLabel,mobile:false},{section:id,control:tab,label:tabLabel,mobile:true});
    }
    const sideSettingsLabel=element('span');const sideSettings=button('',()=>this.setSettings(!this.settingsPanel.classList.contains('visible')),'nav-item settings-trigger');sideSettings.append(icon('settings'),sideSettingsLabel);
    sidebar.append(this.sideNav,sideSettings);

    const main=element('main','main');
    const heading=element('header','page-header');const headerCopy=element('div');headerCopy.append(element('p','eyebrow','Unicode IME'),this.title);const headerActions=element('div','header-actions');headerActions.append(this.undoButton,this.redoButton,this.scrollBottomButton);heading.append(headerCopy,headerActions);
    this.editorLabel.id='editor-label';this.textarea.id='unicode-input';this.textarea.setAttribute('aria-labelledby','editor-label');this.textarea.rows=3;this.textarea.spellcheck=false;this.textarea.value=this.model.draft;
    this.textarea.addEventListener('mousedown',event=>{
      if(event.button!==0)return;
      const style=getComputedStyle(this.textarea);
      const mirror=document.createElement('div');
      mirror.style.cssText=`position:absolute;visibility:hidden;white-space:pre-wrap;word-break:break-word;font:${style.font};line-height:${style.lineHeight};padding:0;border:0;width:${this.textarea.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)}px;`;
      const val=this.textarea.value;
      mirror.textContent=(val.endsWith('\n')?val+' ':val)||' ';
      document.body.appendChild(mirror);
      const textHeight=mirror.offsetHeight;
      mirror.remove();
      const rect=this.textarea.getBoundingClientRect();
      const textBottom=rect.top+parseFloat(style.paddingTop)+textHeight-this.textarea.scrollTop;
      if(event.clientY>textBottom){
        event.preventDefault();
        this.textarea.focus({preventScroll:true});
        const len=this.textarea.value.length;
        this.textarea.setSelectionRange(len,len);
      }
    });
    this.textarea.addEventListener('select',()=>{this.model.setSelection(this.textarea.selectionStart,this.textarea.selectionEnd);this.render();});
    this.textarea.addEventListener('input',()=>{this.model.replaceDraft(this.textarea.value,'Edit Text');this.render();});
    this.textarea.addEventListener('beforeinput',event=>{if(event.inputType==='historyUndo'||event.inputType==='historyRedo'){event.preventDefault();this.history(event.inputType==='historyUndo'?'undo':'redo');}});
    this.textarea.addEventListener('paste',()=>setTimeout(()=>this.message(this.text.ui.textPasted),0));
    this.textarea.addEventListener('wheel',event=>{const el=this.textarea;const notScrollable=el.scrollHeight<=el.clientHeight;const atTop=el.scrollTop<=0;const atBottom=el.scrollTop+el.clientHeight>=el.scrollHeight-1;if(notScrollable||(atTop&&event.deltaY<0)||(atBottom&&event.deltaY>0)){event.preventDefault();window.scrollBy({top:event.deltaY,left:0,behavior:'auto'});}},{passive:false});
    const editorActions=element('div','editor-actions');editorActions.append(this.readClipboardButton,this.dropHint);this.editorCard.append(this.editorLabel,this.textarea,editorActions);
    this.editorCard.addEventListener('pointerdown',event=>{if(event.target!==this.textarea&&!(event.target instanceof Element&&event.target.closest('button, a, input, select, [role="button"]'))){if(document.activeElement===this.textarea){event.preventDefault();this.textarea.blur();}}});
    this.editorCard.addEventListener('dragenter',event=>this.dragEnter(event));this.editorCard.addEventListener('dragover',event=>this.dragOver(event));this.editorCard.addEventListener('dragleave',event=>this.dragLeave(event));this.editorCard.addEventListener('drop',event=>this.drop(event));
    main.append(heading,this.editorCard,this.panel);

    this.resultDock.setAttribute('aria-labelledby','result-title');this.resultDock.append(this.resultBox);
    this.resultDock.addEventListener('pointerdown',event=>{if(isTextInputTarget(document.activeElement)&&event.target instanceof Element&&event.target.closest('button, [role="button"]')){event.preventDefault();}});
    this.resultDock.addEventListener('animationend',event=>{if(event.animationName==='result-in')this.resultDock.classList.remove('presenting');});
    const mobileSettingsLabel=element('span');const mobileSettings=button('',()=>this.setSettings(!this.settingsPanel.classList.contains('visible')),'mobile-settings glass-panel');mobileSettings.append(icon('settings'),mobileSettingsLabel);
    this.mobileShelf.append(this.mobileGroup,mobileSettings);
    this.scrim.addEventListener('click',()=>this.setSettings(false));this.resultScrim.addEventListener('click',()=>this.closeDialog());this.buildSettings();this.buildUpdateNotice();
    this.status.type='button';this.status.hidden=true;this.status.tabIndex=-1;this.status.append(icon('check'),this.statusText);this.status.addEventListener('click',()=>{this.status.classList.remove('visible');this.status.hidden=true;});this.status.addEventListener('animationend',event=>{if(event.animationName==='notice'){this.status.classList.remove('visible');this.status.hidden=true;}});this.status.setAttribute('aria-live','polite');
    this.resultDialog.addEventListener('click',event=>{if(event.target===this.resultDialog){const rect=this.resultDialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)this.closeDialog();}});this.resultDialog.addEventListener('cancel',event=>{event.preventDefault();this.closeDialog();});this.resultDialog.addEventListener('close',()=>this.finishDialogClose());
    this.resultScrim.hidden=true;this.root.append(sidebar,main,this.resultDock,this.mobileShelf,this.resultScrim,this.scrim,this.settingsPanel,this.updateNotice,this.status,this.resultDialog);
    sideSettingsLabel.dataset.settingsLabel='';mobileSettingsLabel.dataset.settingsLabel='';

    document.addEventListener('keydown',event=>this.keyDown(event));
    document.addEventListener('paste',event=>{if(isEditableTarget(event.target))return;const value=event.clipboardData?.getData('text/plain');if(value!==undefined){event.preventDefault();this.model.replaceDraft(value,'Paste and Replace Input');this.syncText();this.render();this.message(this.text.ui.textPasted);}});
    const refreshFixedLayout=():void=>this.scheduleFixedLayout();window.addEventListener('resize',refreshFixedLayout);window.addEventListener('pageshow',refreshFixedLayout);window.addEventListener('focusin',refreshFixedLayout);window.addEventListener('focusout',()=>queueMicrotask(refreshFixedLayout));window.visualViewport?.addEventListener('resize',refreshFixedLayout);window.visualViewport?.addEventListener('scroll',refreshFixedLayout);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')this.scheduleFixedLayout();});if('virtualKeyboard' in navigator){try{(navigator as unknown as {virtualKeyboard:EventTarget}).virtualKeyboard.addEventListener('geometrychange',refreshFixedLayout);}catch{}}new ResizeObserver(refreshFixedLayout).observe(this.mobileShelf);this.scheduleFixedLayout();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(this.model.preferences.theme==='system')this.applyTheme('system',true);});
  }

  private buildSettings():void{
    this.settingsPanel.hidden=true;this.settingsPanel.setAttribute('aria-hidden','true');const heading=element('div','overlay-heading');const copy=element('div');copy.append(this.settingsEyebrow,this.settingsTitle);heading.append(copy,this.settingsClose);
    const scroll=element('div','settings-scroll');const themeGroup=element('div','setting-group');const switcher=element('div','theme-switcher');switcher.setAttribute('role','group');switcher.append(element('span','theme-selection-bubble'));
    for(const value of ['system','light','dark'] as const){const label=element('span');const control=button('',()=>{this.model.preferences.theme=value;this.save();this.applyTheme(value,true);});control.dataset.themeChoice=value;control.append(label);switcher.append(control);this.themeButtons.set(value,{button:control,label});}
    themeGroup.append(this.themeLabel,switcher);
    this.autoUpdateToggle.type='checkbox';this.autoUpdateToggle.checked=this.model.preferences.autoUpdate;this.autoUpdateToggle.addEventListener('change',()=>{this.model.preferences.autoUpdate=this.autoUpdateToggle.checked;this.save();if(this.autoUpdateToggle.checked)void this.checkForUpdate(false);else this.setUpdateNotice(false);});
    const autoCopy=element('span');autoCopy.append(this.autoUpdateTitle,this.autoUpdateDetail);const autoRow=field(autoCopy,this.autoUpdateToggle);autoRow.className='setting-row';
    const manualCopy=element('span');manualCopy.append(this.manualUpdateTitle,this.manualUpdateDetail);this.manualUpdateButton.append(manualCopy,icon('refresh'));
    for(const id of LOCALE_IDS)this.languageSelect.append(option(id,localeName(id)));this.languageSelect.value=this.locale;this.languageSelect.addEventListener('change',()=>{this.model.preferences.locale=this.languageSelect.value as LocaleId;this.save();this.refreshLocale();});
    const languageCopy=element('span');languageCopy.append(this.languageLabel,element('small','setting-description'));const languageRow=field(languageCopy,this.languageSelect);languageRow.className='setting-row';
    this.blurSlider.type='range';this.blurSlider.min='0';this.blurSlider.max='42';this.blurSlider.step='1';this.blurSlider.value=String(this.model.preferences.blurRadiusPx);
    this.blurInput.type='number';this.blurInput.min='0';this.blurInput.max='42';this.blurInput.step='1';this.blurInput.value=String(this.model.preferences.blurRadiusPx);
    const syncBlur=(value:number,updateInput=true,updateSlider=true):void=>{
      const clamped=Math.min(42,Math.max(0,Math.round(value)));
      this.model.preferences.blurRadiusPx=clamped;
      if(updateSlider)this.blurSlider.value=String(clamped);
      if(updateInput)this.blurInput.value=String(clamped);
      this.applyBlur(clamped);
      this.save();
    };
    this.blurSlider.addEventListener('input',()=>syncBlur(Number(this.blurSlider.value),true,false));
    this.blurInput.addEventListener('input',()=>{
      const val=Number(this.blurInput.value);
      if(Number.isFinite(val)&&val>=0&&val<=42)syncBlur(val,false,true);
    });
    this.blurInput.addEventListener('change',()=>{
      const val=Number(this.blurInput.value);
      syncBlur(Number.isFinite(val)?val:14,true,true);
    });
    const blurCopy=element('span');blurCopy.append(this.blurLabel,element('small','setting-description'));
    const blurNumberControl=element('span','number-control');blurNumberControl.append(this.blurInput,element('span','','px'));
    const blurTrack=element('div','blur-track');blurTrack.append(this.blurSlider);
    const blurControls=element('div','blur-control-group');blurControls.append(blurTrack,blurNumberControl);
    const blurRow=element('div','setting-row');blurRow.append(blurCopy,blurControls);
    this.limitInput.type='number';this.limitInput.min='1';this.limitInput.max='100';this.limitInput.value=String(this.model.preferences.fileLimitMiB);this.limitInput.addEventListener('change',()=>{this.model.preferences.fileLimitMiB=Math.min(100,Math.max(1,Number(this.limitInput.value)||1));this.limitInput.value=String(this.model.preferences.fileLimitMiB);this.save();});
    const limitCopy=element('span');limitCopy.append(this.limitLabel,element('small','setting-description'));const numberControl=element('span','number-control');numberControl.append(this.limitInput,element('span','','MiB'));const limitRow=field(limitCopy,numberControl);limitRow.className='setting-row';
    scroll.append(themeGroup,autoRow,this.manualUpdateButton,languageRow,blurRow,limitRow,this.preferencesHelp);this.settingsPanel.append(heading,scroll);
  }

  private buildUpdateNotice():void{
    this.updateNotice.hidden=true;this.updateNotice.setAttribute('aria-live','polite');const badge=element('div','notice-icon');badge.append(icon('spark'));const copy=element('div','notice-copy');copy.append(this.updateHeading,this.updateDetail);const actions=element('div','notice-actions');actions.append(this.updateNowButton,this.updateLaterButton);this.updateNotice.append(badge,copy,actions);
  }

  private refreshLocale():void{
    const ui=this.text.ui;document.documentElement.lang=this.locale;document.title='Unicode IME';this.sideNav.setAttribute('aria-label',ui.applicationSections);this.mobileShelf.setAttribute('aria-label',ui.applicationSections);
    for(const {section,control,label,mobile} of this.navControls){label.textContent=mobile?ui.mobileSections[section]:ui.sections[section];control.setAttribute('aria-label',ui.sections[section]);}
    this.root.querySelectorAll<HTMLElement>('[data-settings-label]').forEach(node=>node.textContent=ui.settings);
    setIconButtonLabel(this.scrollBottomButton,ui.scrollBottom);setIconButtonLabel(this.undoButton,ui.undo);setIconButtonLabel(this.redoButton,ui.redo);setIconButtonLabel(this.readClipboardButton,ui.readClipboard);setIconButtonLabel(this.settingsClose,ui.close);
    this.editorLabel.textContent=ui.input;this.textarea.setAttribute('aria-label',ui.unicodeInput);this.dropHint.textContent=ui.pasteOrDrop;
    this.settingsEyebrow.textContent=ui.preferences;this.settingsTitle.textContent=ui.settings;this.themeLabel.textContent=ui.theme;
    const themeLabels:Record<ThemePreference,string>={system:ui.themeSystem,light:ui.themeLight,dark:ui.themeDark};for(const [value,entry] of this.themeButtons)entry.label.textContent=themeLabels[value];
    this.autoUpdateTitle.textContent=ui.autoUpdate;this.autoUpdateDetail.textContent=ui.autoUpdateDetail;this.manualUpdateTitle.textContent=ui.manualUpdate;this.manualUpdateDetail.textContent=ui.manualUpdateDetail;
    this.languageLabel.textContent=ui.language;this.blurLabel.textContent=ui.blurAmount;this.blurSlider.setAttribute('aria-label',ui.blurAmount);this.blurInput.setAttribute('aria-label',ui.blurAmount);this.limitLabel.textContent=ui.maximumFileSize;this.preferencesHelp.textContent=ui.preferencesHelp;this.languageSelect.value=this.locale;
    this.updateHeading.textContent=ui.updateReady;this.updateDetail.textContent=ui.updateReadyDetail;this.updateNowButton.textContent=ui.updateNow;this.updateLaterButton.textContent=ui.later;
    this.render();
  }

  private setSection(section:SectionId):void{const current=this.model.activeSection===section;if(this.settingsPanel.classList.contains('visible'))this.setSettings(false);this.model.activeSection=section;this.render();if(current)window.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'});}
  private render():void{
    this.title.textContent=this.text.ui.sections[this.model.activeSection];for(const {section,control} of this.navControls){const selected=section===this.model.activeSection;control.classList.toggle('selected',selected);control.setAttribute('aria-current',selected?'page':'false');}
    this.panel.replaceChildren();this.appendCatalogHeading();if(this.model.activeSection==='styles')this.renderStyles();else if(this.model.activeSection==='transformations')this.renderTransformations();else this.renderEscapes();this.renderDerived();this.positionNavigation();
  }
  private appendCatalogHeading():void{const ui=this.text.ui;const heading=element('div','section-heading');const copy=element('div');copy.append(element('p','eyebrow',ui.localCatalog),element('h2','',ui.sections[this.model.activeSection]));heading.append(copy);this.panel.append(heading);}

  private createChoice(title:string,detail:string,selected:boolean,action:()=>void,className=''):HTMLButtonElement{const control=button('',action,['choice-main',className].filter(Boolean).join(' '));control.setAttribute('aria-pressed',String(selected));const copy=element('span','choice-copy');copy.append(element('strong','choice-title',title),element('small','choice-detail',detail));control.append(copy,icon(selected?'check':'chevron'));return control;}
  private renderStyles():void{const ui=this.text.ui;const favorites=this.model.preferences.favoriteStyles;const ordered=[...favorites,...HOST_STYLE_ORDER.filter(id=>!favorites.includes(id))];let currentGroup='';let list:HTMLUListElement|null=null;for(const id of ordered){const group=favorites.includes(id)?ui.favorites:ui.styles;if(group!==currentGroup){this.panel.append(element('h3','group-heading',group));currentGroup=group;list=element('ul','choice-list');this.panel.append(list);}const style=TEXT_STYLES.find(item=>item.id===id);if(!style||!list)continue;const styleName=this.text.styles[id];const selected=this.model.preferences.selectedStyle===id;const preview=transformTextStyle(this.model.target().text,id);const row=element('div','choice-row');const choose=this.createChoice(styleName,style.invisible?ui.invisiblePreview(tagScalarCount(preview)):preview||ui.noInput,selected,()=>{if(selected)this.openDialog();else{this.model.preferences.selectedStyle=id;this.save();this.render();}});const favorite=favorites.includes(id);const star=button(favorite?'★':'☆',()=>this.toggleFavorite(id),'favorite');star.setAttribute('aria-label',favorite?ui.removeFavorite(styleName):ui.addFavorite(styleName));row.append(choose,star);const item=element('li');item.append(row);list.append(item);}}
  private toggleFavorite(id:TextStyleId):void{const values=this.model.preferences.favoriteStyles;this.model.preferences.favoriteStyles=values.includes(id)?values.filter(value=>value!==id):[...values,id];this.save();this.render();}

  private renderTransformations():void{let group='';let list:HTMLUListElement|null=null;for(const operation of TRANSFORMATIONS){if(operation.group!==group){group=operation.group;this.panel.append(element('h3','group-heading',this.text.transformationGroups[operation.group]));list=element('ul','choice-list');this.panel.append(list);}if(!list)continue;const selected=this.model.selectedTransformation===operation.id;const descriptor=this.text.transformations[operation.id];const choose=this.createChoice(descriptor.title,descriptor.detail,selected,()=>{if(selected)this.openDialog();else this.selectTransformation(operation.id);},'full');const item=element('li');item.append(choose);if(selected)this.renderTransformationControls(operation.id,item);list.append(item);}}
  private selectTransformation(id:string):void{const apply=():void=>{this.model.selectedTransformation=id as typeof this.model.selectedTransformation;this.render();};const outgoing=this.panel.querySelector<HTMLElement>('.controls');if(!outgoing||reducedMotion()){apply();return;}outgoing.classList.add('leaving');setTimeout(apply,150);}
  private renderTransformationControls(id:string,container:HTMLElement):void{const ui=this.text.ui;const controls=element('fieldset','controls');const controlsBody=element('div','controls-body');if(id==='dakuten'||id==='handakuten'){const entries:readonly [DakutenCategory,string][]=[['lettersKanaHanNumbers',ui.dakutenCategories.lettersKanaHanNumbers],['punctuationAndSymbols',ui.dakutenCategories.punctuationAndSymbols],['emoji',ui.dakutenCategories.emoji],['whitespace',ui.dakutenCategories.whitespace]];for(const [value,label] of entries){const input=element('input') as HTMLInputElement;input.type='checkbox';input.checked=this.model.preferences.dakutenCategories.includes(value);input.addEventListener('change',()=>{const set=new Set(this.model.preferences.dakutenCategories);input.checked?set.add(value):set.delete(value);this.model.preferences.dakutenCategories=[...set];this.save();this.renderDerived();});controlsBody.append(field(element('span','field-label',label),input));}}else if(id==='interleave'){const character=element('select');for(const item of INTERLEAVE_CHARACTERS)character.append(option(item.id,`${interleaveDisplay(item)} ${catalogName(this.text.interleaveCharacters,item.id)}`));character.value=this.model.preferences.interleaveCharacter;character.addEventListener('change',()=>{this.model.preferences.interleaveCharacter=character.value;this.save();this.render();});const position=element('select');const positions:readonly [InterleavePosition,string][]=[['betweenAll',ui.interleavePositions.betweenAll],['replaceWhitespace',ui.interleavePositions.replaceWhitespace],['wordBoundaries',ui.interleavePositions.wordBoundaries],['replaceHyphenMinus',ui.interleavePositions.replaceHyphenMinus],['removeExisting',ui.interleavePositions.removeExisting]];for(const [value,label] of positions)position.append(option(value,label));position.value=this.model.preferences.interleavePosition;position.addEventListener('change',()=>{this.model.preferences.interleavePosition=position.value as InterleavePosition;this.save();this.renderDerived();});controlsBody.append(field(element('span','field-label',ui.character),character),field(element('span','field-label',ui.position),position));if(character.value==='custom'){const custom=element('input') as HTMLInputElement;custom.value=this.model.preferences.interleaveCustom;custom.addEventListener('input',()=>{this.model.preferences.interleaveCustom=custom.value;this.save();this.renderDerived();});controlsBody.append(field(element('span','field-label',ui.customCharacters),custom));}}else if(id==='zalgo'){const count=element('input') as HTMLInputElement;count.type='range';count.min='0';count.max='15';count.value=String(this.model.preferences.zalgoCount);const countText=element('span','field-label',ui.marksPerSide(Number(count.value)));const countLabel=field(countText,count);count.addEventListener('input',()=>{this.model.preferences.zalgoCount=Number(count.value);countText.textContent=ui.marksPerSide(Number(count.value));this.save();this.renderDerived();});const placement=element('select');const placements:readonly [ZalgoPlacement,string][]=[['postfix',ui.zalgoPlacements.postfix],['prefix',ui.zalgoPlacements.prefix],['both',ui.zalgoPlacements.both]];for(const [value,label] of placements)placement.append(option(value,label));placement.value=this.model.preferences.zalgoPlacement;placement.addEventListener('change',()=>{this.model.preferences.zalgoPlacement=placement.value as ZalgoPlacement;this.save();this.renderDerived();});const skip=element('input') as HTMLInputElement;skip.type='checkbox';skip.checked=this.model.preferences.zalgoSkipWhitespace;skip.addEventListener('change',()=>{this.model.preferences.zalgoSkipWhitespace=skip.checked;this.save();this.renderDerived();});controlsBody.append(countLabel,field(element('span','field-label',ui.placement),placement),field(element('span','field-label',ui.skipWhitespace),skip),button(ui.regenerate,()=>{this.model.zalgoSeed=AppModel.randomSeed();this.renderDerived();},'glass-button'));}else if(id==='fixedOverlay'){const select=element('select');for(const effect of COMBINING_EFFECTS)select.append(option(effect.id,`◌${effect.marks} ${catalogName(this.text.effects,effect.id)}`));select.value=this.model.preferences.selectedOverlay;select.addEventListener('change',()=>{this.model.preferences.selectedOverlay=select.value;this.save();this.renderDerived();});controlsBody.append(field(element('span','field-label',ui.overlay),select));}if(controlsBody.childElementCount>0){controls.append(element('legend','',ui.options),controlsBody);container.append(controls);}}

  private renderEscapes():void{const ui=this.text.ui;const operations=element('div','segmented');for(const value of ['encode','decode'] as const){const control=button(value==='encode'?ui.encode:ui.decode,()=>{this.model.escapeOperation=value;this.render();});control.setAttribute('aria-pressed',String(this.model.escapeOperation===value));operations.append(control);}this.panel.append(element('h3','group-heading',ui.conversion),operations);if(this.model.escapeOperation==='encode'){const select=element('select');for(const [value,label] of [['utf16','UTF-16'],['swift','Swift'],['uPlus','U+'],['htmlHex','HTML Hexadecimal'],['htmlDecimal','HTML Decimal']] as const)select.append(option(value,label));select.value=this.model.preferences.escapeFormat;select.addEventListener('change',()=>{this.model.preferences.escapeFormat=select.value as typeof this.model.preferences.escapeFormat;this.save();this.renderDerived();});this.panel.append(field(element('span','field-label',ui.outputFormat),select));}else{const select=element('select');select.append(option('common',ui.common),option('broad',ui.broad));select.value=this.model.preferences.escapeMode;select.addEventListener('change',()=>{this.model.preferences.escapeMode=select.value as typeof this.model.preferences.escapeMode;this.save();this.renderDerived();});this.panel.append(field(element('span','field-label',ui.decodeMode),select));}}

  private currentResult():Result{const target=this.model.target();const ui=this.text.ui;const targetName=target.kind==='selection'?ui.selection:ui.entireInput;if(this.model.activeSection==='styles'){const style=TEXT_STYLES.find(value=>value.id===this.model.preferences.selectedStyle);const output=transformTextStyle(target.text,this.model.preferences.selectedStyle);const styleName=this.text.styles[this.model.preferences.selectedStyle]??ui.styleFallback;return{output,title:ui.resultTitle(targetName,styleName),error:null,issues:[],tagCount:style?.invisible?tagScalarCount(output):null};}if(this.model.activeSection==='escapes'){if(this.model.escapeOperation==='encode')return{output:encodeEscapes(target.text,this.model.preferences.escapeFormat),title:ui.resultTitle(targetName,ui.encode),error:null,issues:[],tagCount:null};const result=decodeEscapes(target.text,this.model.preferences.escapeMode);return{output:result.output,title:ui.resultTitle(targetName,ui.decode),error:null,issues:result.issues.map(issue=>escapeIssueMessage(this.locale,issue)),tagCount:null};}const descriptor=this.text.transformations[this.model.selectedTransformation];try{return{output:applyTransformation(target.text,this.model.selectedTransformation,this.operationOptions()),title:ui.resultTitle(targetName,descriptor?.title??ui.transformationFallback),error:null,issues:[],tagCount:null};}catch(error){return{output:target.text,title:ui.resultTitle(targetName,descriptor?.title??ui.transformationFallback),error:error instanceof ConversionError?conversionErrorMessage(this.locale,error):ui.transformationFailed,issues:[],tagCount:null};}}
  private operationOptions(){const character=INTERLEAVE_CHARACTERS.find(value=>value.id===this.model.preferences.interleaveCharacter);const overlay=COMBINING_EFFECTS.find(value=>value.id===this.model.preferences.selectedOverlay);return{interleaveSeparator:character?.value===null?this.model.preferences.interleaveCustom:character?.value??' ',interleavePosition:this.model.preferences.interleavePosition,zalgoCount:this.model.preferences.zalgoCount,zalgoPlacement:this.model.preferences.zalgoPlacement,zalgoSkipWhitespace:this.model.preferences.zalgoSkipWhitespace,zalgoSeed:this.model.zalgoSeed,overlayMarks:overlay?.marks??'\u0305',dakutenCategories:new Set(this.model.preferences.dakutenCategories)};}

  private renderDerived():void{const result=this.currentResult();const ui=this.text.ui;const heading=element('div','result-heading');const copy=element('div');copy.append(element('p','eyebrow',ui.liveResult),element('h2','result-title',result.title));copy.querySelector('h2')!.id='result-title';heading.append(copy);this.resultBox.replaceChildren(heading);if(result.error)this.resultBox.append(element('p','error',result.error));for(const issue of result.issues)this.resultBox.append(element('p','warning',issue));if(result.tagCount!==null)this.resultBox.append(element('p','help',ui.invisibleResult(result.tagCount)));const output=element('pre','result-output',result.output);output.tabIndex=0;this.resultBox.append(output);const actions=element('div','result-actions');const copyButton=labeledIconButton(ui.copy,'copy',()=>void this.copyResult(),'accent');const replace=labeledIconButton(ui.replaceInput,'replace',()=>this.replaceResult(),'accent');const clear=labeledIconButton(ui.clear,'clear',()=>{this.model.replaceDraft('','Clear Input');this.syncText();this.render();},'pink');const full=labeledIconButton(ui.showFullResult,'expand',()=>this.openDialog());copyButton.disabled=!result.output||Boolean(result.error);replace.disabled=!result.output||Boolean(result.error);clear.disabled=!this.model.draft;full.disabled=!result.output;actions.append(copyButton,replace,clear,full);this.resultBox.append(actions);this.undoButton.disabled=!this.model.canUndo;this.redoButton.disabled=!this.model.canRedo;if(this.resultDialog.open)this.renderResultDialog(result);if(!this.resultDockPresented){this.resultDockPresented=true;if(!reducedMotion())this.resultDock.classList.add('presenting');}}
  private renderResultDialog(result:Result):void{const ui=this.text.ui;const heading=element('div','overlay-heading');const copy=element('div');copy.append(element('p','eyebrow',ui.liveResult),element('h2','',result.title));copy.querySelector('h2')!.id='full-result-title';const close=iconButton(ui.close,'close',()=>this.closeDialog(),'compact');heading.append(copy,close);this.resultDialog.setAttribute('aria-labelledby','full-result-title');this.resultDialog.replaceChildren(heading);if(result.error)this.resultDialog.append(element('p','error',result.error));for(const issue of result.issues)this.resultDialog.append(element('p','warning',issue));if(result.tagCount!==null)this.resultDialog.append(element('p','help',ui.invisibleResult(result.tagCount)));const output=element('pre','dialog-output',result.output);output.tabIndex=0;const actions=element('div','dialog-actions');const copyButton=labeledIconButton(ui.copy,'copy',()=>void this.copyResult(),'accent');const replace=labeledIconButton(ui.replaceInput,'replace',()=>this.replaceResult(),'accent');const clear=labeledIconButton(ui.clear,'clear',()=>{this.model.replaceDraft('','Clear Input');this.syncText();this.render();this.closeDialog();},'pink');copyButton.disabled=!result.output||Boolean(result.error);replace.disabled=!result.output||Boolean(result.error);clear.disabled=!this.model.draft;actions.append(copyButton,replace,clear,labeledIconButton(ui.close,'close',()=>this.closeDialog()));this.resultDialog.append(output,actions);}
  private openDialog():void{if(!this.resultDialog.open)this.resultReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;if(this.resultCloseTimer!==null){clearTimeout(this.resultCloseTimer);this.resultCloseTimer=null;}this.renderResultDialog(this.currentResult());this.resultDialog.classList.remove('closing');this.resultScrim.hidden=false;void this.resultScrim.offsetWidth;this.resultScrim.classList.add('visible');if(!this.resultDialog.open)this.resultDialog.showModal();queueMicrotask(()=>{if(this.resultDialog.open)this.resultDialog.querySelector<HTMLElement>('.dialog-output')?.focus({preventScroll:true});});}
  private closeDialog():void{if(!this.resultDialog.open||this.resultDialog.classList.contains('closing'))return;this.resultDialog.classList.add('closing');this.resultScrim.classList.remove('visible');this.resultCloseTimer=setTimeout(()=>{this.resultCloseTimer=null;this.resultDialog.close();},reducedMotion()?0:260);}
  private finishDialogClose():void{if(this.resultDialog.open)return;if(this.resultCloseTimer!==null){clearTimeout(this.resultCloseTimer);this.resultCloseTimer=null;}this.resultDialog.classList.remove('closing');this.resultScrim.classList.remove('visible');this.resultScrim.hidden=true;const restore=this.resultReturnFocus;this.resultReturnFocus=null;if(restore?.isConnected&&!restore.matches(':disabled'))restore.focus({preventScroll:true});else this.textarea.focus({preventScroll:true});}
  private replaceResult():void{const result=this.currentResult();if(!result.output||result.error)return;this.model.replaceTarget(result.output,'Replace Input');this.syncText();this.render();this.closeDialog();}
  private async copyResult():Promise<void>{const result=this.currentResult();if(!result.output||result.error)return;try{await navigator.clipboard.writeText(result.output);this.message(this.text.ui.resultCopied);}catch{this.message(this.text.ui.clipboardWriteDenied,true);}}
  private async readClipboard():Promise<void>{try{const value=await navigator.clipboard.readText();this.model.replaceDraft(value,'Read Clipboard');this.syncText();this.render();this.message(this.text.ui.clipboardReplaced);}catch{this.message(this.text.ui.clipboardReadDenied,true);}}

  private dragEnter(event:DragEvent):void{if(!this.acceptsDrop(event.dataTransfer))return;event.preventDefault();this.dragDepth+=1;this.editorCard.classList.add('drag-active');}
  private dragOver(event:DragEvent):void{if(!this.acceptsDrop(event.dataTransfer))return;event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='copy';this.editorCard.classList.add('drag-active');}
  private dragLeave(event:DragEvent):void{if(!this.acceptsDrop(event.dataTransfer))return;this.dragDepth=Math.max(0,this.dragDepth-1);if(this.dragDepth===0)this.editorCard.classList.remove('drag-active');}
  private drop(event:DragEvent):void{if(!this.acceptsDrop(event.dataTransfer))return;event.preventDefault();this.dragDepth=0;this.editorCard.classList.remove('drag-active');const file=event.dataTransfer?.files[0];if(file){void this.importFile(file);return;}const value=event.dataTransfer?.getData('text/plain');if(value){this.model.replaceDraft(value,'Import Dropped Text');this.syncText();this.render();this.message(this.text.ui.textDropped);}}
  private acceptsDrop(dataTransfer:DataTransfer|null):boolean{const types=Array.from(dataTransfer?.types??[]);return types.includes('Files')||types.includes('text/plain');}

  private setSettings(open:boolean):void{
    const background=this.root.querySelectorAll<HTMLElement>('.editor-card, .catalog, .result-dock, .result-dialog, .result-scrim');
    if(open){
      if(this.settingsPanel.classList.contains('visible'))return;
      this.settingsReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
      this.settingsPanel.hidden=false;void this.settingsPanel.offsetWidth;
      background.forEach(node=>{node.inert=true;});
      this.settingsPanel.classList.add('visible');this.scrim.classList.add('visible');this.settingsPanel.setAttribute('aria-hidden','false');
      this.positionThemeBubble(false);queueMicrotask(()=>this.settingsClose.focus({preventScroll:true}));
      return;
    }
    if(!this.settingsPanel.classList.contains('visible'))return;
    this.settingsPanel.classList.remove('visible');this.scrim.classList.remove('visible');this.settingsPanel.setAttribute('aria-hidden','true');background.forEach(node=>{node.inert=false;});
    const restore=this.settingsReturnFocus;this.settingsReturnFocus=null;restore?.focus({preventScroll:true});
    setTimeout(()=>{if(!this.settingsPanel.classList.contains('visible'))this.settingsPanel.hidden=true;},reducedMotion()?0:280);
  }
  private applyTheme(theme:ThemePreference,animate:boolean):void{const resolved:ResolvedTheme=theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;if(animate&&!reducedMotion()){document.documentElement.classList.add('theme-transitioning');setTimeout(()=>setResolvedTheme(resolved),160);setTimeout(()=>document.documentElement.classList.remove('theme-transitioning'),320);}else setResolvedTheme(resolved);for(const [value,entry] of this.themeButtons){const selected=value===theme;entry.button.classList.toggle('selected',selected);entry.button.setAttribute('aria-pressed',String(selected));}requestAnimationFrame(()=>this.positionThemeBubble(animate));}
  private applyBlur(radius:number):void{document.documentElement.style.setProperty('--blur-radius',`${radius}px`);}
  private positionThemeBubble(animate=true):void{const selected=this.themeButtons.get(this.model.preferences.theme)?.button;const bubble=this.settingsPanel.querySelector<HTMLElement>('.theme-selection-bubble');if(!selected||!bubble)return;if(!animate)bubble.classList.add('no-motion');bubble.style.inlineSize=`${selected.offsetWidth}px`;bubble.style.blockSize=`${selected.offsetHeight}px`;bubble.style.transform=`translate3d(${selected.offsetLeft}px,${selected.offsetTop}px,0)`;if(!animate){void bubble.offsetWidth;bubble.classList.remove('no-motion');}}
  private positionNavigation(animate=true):void{for(const container of [this.sideNav,this.mobileGroup]){const selected=container.querySelector<HTMLElement>('.selected');const bubble=container.querySelector<HTMLElement>('.nav-selection-bubble');if(!selected||!bubble)continue;const containerRect=container.getBoundingClientRect();const selectedRect=selected.getBoundingClientRect();const verticalOffset=container===this.mobileGroup?-2:0;if(!animate)bubble.classList.add('no-motion');bubble.style.inlineSize=`${selectedRect.width}px`;bubble.style.blockSize=`${selectedRect.height}px`;bubble.style.transform=`translate3d(${selectedRect.left-containerRect.left}px,${selectedRect.top-containerRect.top+verticalOffset}px,0)`;if(!animate){void bubble.offsetWidth;bubble.classList.remove('no-motion');}}}
  private updateKeyboardState(viewportBottom:number):boolean{
    const isMobile=window.matchMedia('(max-width: 759px)').matches;
    if(!isMobile){this.root.classList.remove('keyboard-open');return false;}
    const isFocused=isTextInputTarget(document.activeElement);
    const active=isFocused||viewportBottom>40;
    if(active&&this.resultDock.classList.contains('presenting')){this.resultDock.classList.remove('presenting');}
    this.root.classList.toggle('keyboard-open',active);
    return active;
  }
  private scheduleFixedLayout():void{cancelAnimationFrame(this.fixedLayoutFrame);this.fixedLayoutFrame=requestAnimationFrame(()=>{this.fixedLayoutFrame=0;const viewport=window.visualViewport;const viewportHeight=viewport?.height??window.innerHeight;const viewportTop=Math.max(0,viewport?.offsetTop??0);const viewportBottom=Math.max(0,window.innerHeight-viewportTop-viewportHeight);this.updateKeyboardState(viewportBottom);this.root.style.setProperty('--visual-viewport-bottom',`${viewportBottom}px`);this.root.style.setProperty('--visible-viewport-height',`${viewportHeight}px`);const shelfHeight=this.mobileShelf.getBoundingClientRect().height;if(shelfHeight>0)this.root.style.setProperty('--mobile-shelf-height',`${shelfHeight}px`);this.root.classList.add('refreshing-fixed-layout');void this.mobileShelf.offsetHeight;this.root.classList.remove('refreshing-fixed-layout');this.positionNavigation(false);if(this.settingsPanel.classList.contains('visible'))this.positionThemeBubble(false);});}

  public attachServiceWorker(registration:ServiceWorkerRegistration):void{if(this.registration===registration){this.observeWorker(registration.installing);this.observeWorker(registration.waiting);return;}this.registration=registration;registration.addEventListener('updatefound',()=>{if(this.registration===registration)this.observeWorker(registration.installing);});this.observeWorker(registration.installing);this.observeWorker(registration.waiting);if(this.model.preferences.autoUpdate)void this.checkForUpdate(false);window.addEventListener('online',()=>{if(this.model.preferences.autoUpdate)void this.checkForUpdate(false);});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&this.model.preferences.autoUpdate)void this.checkForUpdate(false);});}
  private observeWorker(worker:ServiceWorker|null):void{if(!worker)return;const update=():void=>{if(worker.state==='installed'&&navigator.serviceWorker.controller&&(this.model.preferences.autoUpdate||this.manualUpdateRequested))this.offerUpdate(worker);else if(worker.state==='redundant'){this.manualUpdateRequested=false;if(this.pendingWorker===worker){this.pendingWorker=null;this.setUpdateNotice(false);}}};if(!this.observedWorkers.has(worker)){this.observedWorkers.add(worker);worker.addEventListener('statechange',update);}update();}
  private async checkForUpdate(manual:boolean):Promise<void>{const ui=this.text.ui;if(manual){this.manualUpdateRequested=true;this.message(ui.checkingUpdate);}if(!this.registration){this.manualUpdateRequested=false;if(manual)this.message(ui.updateCheckFailed,true);return;}try{await this.registration.update();if(this.registration.waiting&&(this.model.preferences.autoUpdate||this.manualUpdateRequested))this.offerUpdate(this.registration.waiting);else if(!this.registration.installing){this.manualUpdateRequested=false;if(manual)this.message(ui.updateCurrent);}}catch{this.manualUpdateRequested=false;if(manual)this.message(ui.updateCheckFailed,true);}}
  private offerUpdate(worker:ServiceWorker):void{this.manualUpdateRequested=false;this.pendingWorker=worker;this.updateHeading.textContent=this.text.ui.updateReady;this.updateDetail.textContent=this.text.ui.updateReadyDetail;this.updateNowButton.textContent=this.text.ui.updateNow;this.updateLaterButton.textContent=this.text.ui.later;this.setUpdateNotice(true);}
  private setUpdateNotice(open:boolean):void{if(open){this.updateNotice.hidden=false;void this.updateNotice.offsetWidth;this.updateNotice.classList.add('visible');return;}this.updateNotice.classList.remove('visible');setTimeout(()=>{if(!this.updateNotice.classList.contains('visible'))this.updateNotice.hidden=true;},reducedMotion()?0:260);}
  private applyUpdate():void{const worker=this.registration?.waiting??this.pendingWorker;if(!worker)return;this.updateHeading.textContent=this.text.ui.updating;this.updateNowButton.disabled=true;this.updateLaterButton.disabled=true;navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});worker.postMessage({type:'SKIP_WAITING'});}

  private history(direction:'undo'|'redo'):void{direction==='undo'?this.model.undo():this.model.redo();this.syncText();this.render();}
  private syncText():void{this.textarea.value=this.model.draft;}
  private save():void{savePreferences(this.model.preferences);}
  private message(value:string,error=false):void{this.statusText.textContent=value;this.status.classList.toggle('error',error);this.status.hidden=false;this.status.classList.remove('visible');void this.status.offsetWidth;this.status.classList.add('visible');}
  private scrollToBottom():void{window.scrollTo({top:Math.max(document.body.scrollHeight,document.documentElement.scrollHeight),behavior:reducedMotion()?'auto':'smooth'});}
  private cycleResultFocus(event:KeyboardEvent):void{const controls=Array.from(this.resultDialog.querySelectorAll<HTMLElement>('button,input,select,textarea,[href],[tabindex],[contenteditable="true"]')).filter(control=>control.tabIndex>=0&&!control.matches(':disabled')&&!control.hidden&&control.getClientRects().length>0);if(!controls.length)return;const current=controls.indexOf(document.activeElement as HTMLElement);const next=current<0?(event.shiftKey?controls.length-1:0):(current+(event.shiftKey?-1:1)+controls.length)%controls.length;event.preventDefault();controls[next]?.focus({preventScroll:true});}
  private keyDown(event:KeyboardEvent):void{if(this.settingsPanel.classList.contains('visible')){if(event.key==='Escape'){this.setSettings(false);return;}if(event.key==='Tab'){const controls=Array.from(this.settingsPanel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')).filter(control=>!control.hidden&&control.getClientRects().length>0);const first=controls[0],last=controls.at(-1);if(first&&last&&(event.shiftKey?(document.activeElement===first||!this.settingsPanel.contains(document.activeElement)):(document.activeElement===last||!this.settingsPanel.contains(document.activeElement)))){event.preventDefault();(event.shiftKey?last:first).focus();}return;}}if(this.resultDialog.open&&event.key==='Escape'){event.preventDefault();this.closeDialog();return;}if(this.resultDialog.open&&event.key==='Tab'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){this.cycleResultFocus(event);return;}if(!(event.metaKey||event.ctrlKey))return;if(event.target!==this.textarea&&isEditableTarget(event.target))return;const key=event.key.toLowerCase();if(key==='z'){event.preventDefault();this.history(event.shiftKey?'redo':'undo');}else if(key==='c'&&!event.altKey&&!event.shiftKey&&document.activeElement!==this.textarea){if(window.getSelection()?.toString())return;event.preventDefault();void this.copyResult();}}
  private async importFile(file:File):Promise<void>{const ui=this.text.ui;const limit=this.model.preferences.fileLimitMiB*1048576;if(file.size>limit){this.message(ui.fileTooLarge(file.name,this.model.preferences.fileLimitMiB),true);return;}if(!confirm(ui.importFile(file.name,this.formatBytes(file.size))))return;try{const bytes=new Uint8Array(await file.arrayBuffer());let encoding='utf-8',offset=0;if(bytes[0]===0xff&&bytes[1]===0xfe){encoding='utf-16le';offset=2;}else if(bytes[0]===0xfe&&bytes[1]===0xff){encoding='utf-16be';offset=2;}else if(bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)offset=3;const value=new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(offset));this.model.replaceDraft(value,'Import Text File');this.syncText();this.render();this.message(ui.fileImported(file.name));}catch{this.message(ui.invalidTextFile,true);}}
  private formatBytes(bytes:number):string{const ui=this.text.ui;if(bytes<1024)return ui.bytes(new Intl.NumberFormat(this.locale).format(bytes));if(bytes<1048576)return ui.kibibytes(new Intl.NumberFormat(this.locale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(bytes/1024));return ui.mebibytes(new Intl.NumberFormat(this.locale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(bytes/1048576));}
}
