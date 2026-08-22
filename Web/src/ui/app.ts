import { COMBINING_EFFECTS, type ZalgoPlacement } from '../core/combining.js';
import { type DakutenCategory } from '../core/dakuten.js';
import { decodeEscapes, encodeEscapes } from '../core/escapes.js';
import { INTERLEAVE_CHARACTERS, interleaveDisplay, type InterleavePosition } from '../core/interleave.js';
import { applyTransformation, TRANSFORMATIONS } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { HOST_STYLE_ORDER, tagScalarCount, TEXT_STYLES, transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { conversionErrorMessage, escapeIssueMessage, LOCALE_IDS, localeName, messages, type LocaleId } from '../localization.js';
import { AppModel, type SectionId } from '../state/model.js';
import { savePreferences } from '../state/preferences.js';

interface Result { readonly output:string; readonly title:string; readonly error:string|null; readonly issues:readonly string[]; readonly tagCount:number|null; }

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;
}
function button(text:string,action:()=>void,className=''):HTMLButtonElement {const node=element('button',className,text);node.type='button';node.addEventListener('click',action);return node;}
const ICON_PATHS={
  undo:'M9 3 5 7l4 4M5 7h8a6 6 0 1 1-6 6',
  redo:'m15 3 4 4-4 4m4-4h-8a6 6 0 1 0 6 6',
  bottom:'M12 4v12m-5-5 5 5 5-5M5 20h14',
  copy:'M9 9h10v10H9zM5 15H4V4h11v1',
  replace:'M4 12h10m-4-4 4 4-4 4M17 5h3v14h-3',
  clear:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5',
  expand:'M9 4H4v5m0-5 6 6m5 10h5v-5m0 5-6-6',
} as const;
type IconName=keyof typeof ICON_PATHS;
function icon(name:IconName):SVGSVGElement {const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICON_PATHS[name]);svg.append(path);return svg;}
function setIconButtonLabel(node:HTMLButtonElement,label:string):void {node.setAttribute('aria-label',label);node.title=label;}
function iconButton(label:string,name:IconName,action:()=>void,className=''):HTMLButtonElement {const node=button('',action,[className,'icon-button'].filter(Boolean).join(' '));node.append(icon(name));setIconButtonLabel(node,label);return node;}
function option(value:string,label:string):HTMLOptionElement {const node=element('option','',label);node.value=value;return node;}
function field(labelNode:HTMLElement,control:HTMLElement):HTMLLabelElement {const label=element('label','field');label.append(labelNode,control);return label;}
function catalogName(catalog:Readonly<Record<string,string>>,id:string):string {return catalog[id]??id;}
function isEditableTarget(target:EventTarget|null):boolean {
  return target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
}

export class UnicodeImeApp {
  private readonly model=new AppModel();
  private readonly textarea=element('textarea','editor');
  private readonly panel=element('section','panel');
  private readonly resultBox=element('section','result-card');
  private readonly resultDock=element('div','result-dock');
  private readonly status=element('div','status');
  private readonly title=element('h1');
  private readonly sideNav=element('nav','section-nav');
  private readonly tabs=element('nav','tab-bar');
  private readonly navControls:{readonly section:SectionId;readonly control:HTMLButtonElement}[]=[];
  private readonly undoButton=iconButton('','undo',()=>this.history('undo'),'history-button');
  private readonly redoButton=iconButton('','redo',()=>this.history('redo'),'history-button');
  private readonly historyControls=element('div','history-controls');
  private readonly scrollBottomButton=iconButton('','bottom',()=>this.scrollToBottom(),'secondary');
  private readonly editorLabel=element('label','editor-label');
  private readonly readClipboardButton=button('',()=>void this.readClipboard(),'secondary');
  private readonly chooseFileButton=button('',()=>this.fileInput.click(),'secondary');
  private readonly settingsSummary=element('summary');
  private readonly languageLabel=element('span','field-label');
  private readonly limitLabel=element('span','field-label');
  private readonly preferencesHelp=element('p','help');
  private readonly languageSelect=element('select');
  private readonly limitInput=element('input') as HTMLInputElement;
  private readonly resultDialog=element('dialog','result-dialog');
  private readonly fileInput=element('input') as HTMLInputElement;

  constructor(private readonly root:HTMLElement) {this.build();this.refreshLocale();}

  private get locale():LocaleId{return this.model.preferences.locale;}
  private get text(){return messages(this.locale);}

  private build():void {
    this.root.className='app-shell';
    const sidebar=element('aside','sidebar');
    sidebar.append(element('div','brand','Unicode IME'));
    for(const id of ['styles','transformations','escapes'] as const){
      const select=():void=>{this.model.activeSection=id;this.render();};
      const side=button('',select,'nav-button');side.dataset.section=id;
      const tab=button('',select,'tab-button');tab.dataset.section=id;
      this.sideNav.append(side);this.tabs.append(tab);
      this.navControls.push({section:id,control:side},{section:id,control:tab});
    }
    sidebar.append(this.sideNav);

    const main=element('main','main');
    const heading=element('header','page-header');const headerActions=element('div','header-actions');this.historyControls.append(this.undoButton,this.redoButton);headerActions.append(this.historyControls,this.scrollBottomButton);heading.append(this.title,headerActions);
    const editorCard=element('section','editor-card');
    this.editorLabel.htmlFor='unicode-input';
    this.textarea.id='unicode-input';this.textarea.rows=8;this.textarea.spellcheck=false;this.textarea.value=this.model.draft;
    this.textarea.addEventListener('select',()=>{this.model.setSelection(this.textarea.selectionStart,this.textarea.selectionEnd);this.render();});
    this.textarea.addEventListener('input',()=>{this.model.replaceDraft(this.textarea.value,'Edit Text');this.render();});
    this.textarea.addEventListener('beforeinput',event=>{if(event.inputType==='historyUndo'||event.inputType==='historyRedo'){event.preventDefault();this.history(event.inputType==='historyUndo'?'undo':'redo');}});
    this.textarea.addEventListener('paste',event=>{const value=event.clipboardData?.getData('text/plain');if(value!==undefined){event.preventDefault();this.model.replaceDraft(value,'Paste and Replace Input');this.syncText();this.render();}});

    const utilities=element('div','utility-actions');utilities.append(this.readClipboardButton,this.chooseFileButton);
    this.fileInput.type='file';this.fileInput.accept='text/*,.txt';this.fileInput.hidden=true;
    this.fileInput.addEventListener('change',()=>{const file=this.fileInput.files?.[0];if(file)void this.importFile(file);this.fileInput.value='';});
    const settings=element('details','settings');settings.append(this.settingsSummary,this.settingsContent());utilities.append(settings,this.fileInput);
    editorCard.append(this.editorLabel,this.textarea,utilities);
    main.append(heading,editorCard,this.panel);

    this.resultBox.setAttribute('aria-labelledby','result-title');
    this.resultDock.append(this.resultBox);
    this.status.setAttribute('role','status');this.status.setAttribute('aria-live','polite');
    this.resultDialog.addEventListener('click',event=>{if(event.target===this.resultDialog)this.resultDialog.close();});
    this.root.append(sidebar,main,this.resultDock,this.tabs,this.status,this.resultDialog);

    document.addEventListener('keydown',event=>this.keyDown(event));
    document.addEventListener('paste',event=>{if(isEditableTarget(event.target))return;const value=event.clipboardData?.getData('text/plain');if(value!==undefined){event.preventDefault();this.model.replaceDraft(value,'Paste and Replace Input');this.syncText();this.render();}});
    document.addEventListener('dragover',event=>{if(!isEditableTarget(event.target))event.preventDefault();});
    document.addEventListener('drop',event=>{if(isEditableTarget(event.target))return;event.preventDefault();const file=event.dataTransfer?.files[0];if(file){void this.importFile(file);return;}const value=event.dataTransfer?.getData('text/plain');if(value!==undefined&&value!==''){this.model.replaceDraft(value,'Import Dropped Text');this.syncText();this.render();}});
  }

  private settingsContent():HTMLElement {
    const box=element('div','settings-content');
    for(const id of LOCALE_IDS)this.languageSelect.append(option(id,localeName(id)));
    this.languageSelect.value=this.locale;
    this.languageSelect.addEventListener('change',()=>{this.model.preferences.locale=this.languageSelect.value as LocaleId;this.save();this.refreshLocale();});
    this.limitInput.type='number';this.limitInput.min='1';this.limitInput.max='100';this.limitInput.value=String(this.model.preferences.fileLimitMiB);
    this.limitInput.addEventListener('change',()=>{this.model.preferences.fileLimitMiB=Math.min(100,Math.max(1,Number(this.limitInput.value)||1));this.limitInput.value=String(this.model.preferences.fileLimitMiB);this.save();});
    box.append(field(this.languageLabel,this.languageSelect),field(this.limitLabel,this.limitInput),this.preferencesHelp);
    return box;
  }

  private refreshLocale():void {
    const ui=this.text.ui;
    document.documentElement.lang=this.locale;document.title='Unicode IME';
    this.sideNav.setAttribute('aria-label',ui.applicationSections);this.tabs.setAttribute('aria-label',ui.applicationSections);
    for(const {section,control} of this.navControls)control.textContent=ui.sections[section];
    setIconButtonLabel(this.scrollBottomButton,ui.scrollBottom);
    this.editorLabel.textContent=ui.input;this.textarea.setAttribute('aria-label',ui.unicodeInput);
    this.readClipboardButton.textContent=ui.readClipboard;this.chooseFileButton.textContent=ui.chooseTextFile;
    this.settingsSummary.textContent=ui.settings;this.languageLabel.textContent=ui.language;this.limitLabel.textContent=ui.maximumFileSize;
    this.preferencesHelp.textContent=ui.preferencesHelp;this.languageSelect.value=this.locale;
    setIconButtonLabel(this.undoButton,ui.undo);setIconButtonLabel(this.redoButton,ui.redo);
    this.render();
  }

  private render():void {
    this.title.textContent=this.text.ui.sections[this.model.activeSection];
    for(const {section,control} of this.navControls){const selected=section===this.model.activeSection;control.classList.toggle('selected',selected);control.setAttribute('aria-current',selected?'page':'false');}
    this.panel.replaceChildren();
    if(this.model.activeSection==='styles')this.renderStyles();
    else if(this.model.activeSection==='transformations')this.renderTransformations();
    else this.renderEscapes();
    this.renderDerived();
  }

  private renderStyles():void {
    const ui=this.text.ui;const favorites=this.model.preferences.favoriteStyles;
    const ordered=[...favorites,...HOST_STYLE_ORDER.filter(id=>!favorites.includes(id))];
    let currentGroup='';let list:HTMLUListElement|null=null;
    for(const id of ordered){
      const group=favorites.includes(id)?ui.favorites:ui.styles;
      if(group!==currentGroup){this.panel.append(element('h2','group-heading',group));currentGroup=group;list=element('ul','choice-list');this.panel.append(list);}
      const style=TEXT_STYLES.find(item=>item.id===id);if(!style||!list)continue;
      const styleName=this.text.styles[id];const row=element('div','choice-row');const preview=transformTextStyle(this.model.target().text,id);
      const choose=button('',()=>{if(this.model.preferences.selectedStyle===id)this.openDialog();else{this.model.preferences.selectedStyle=id;this.save();this.render();}},'choice-main');
      choose.setAttribute('aria-pressed',String(this.model.preferences.selectedStyle===id));
      choose.append(element('span','choice-title',`${this.model.preferences.selectedStyle===id?'✓ ':''}${styleName}`),element('span','choice-detail',style.invisible?ui.invisiblePreview(tagScalarCount(preview)):preview||ui.noInput));
      const favorite=favorites.includes(id);const star=button(favorite?'★':'☆',()=>this.toggleFavorite(id),'favorite');star.setAttribute('aria-label',favorite?ui.removeFavorite(styleName):ui.addFavorite(styleName));
      row.append(choose,star);const item=element('li');item.append(row);list.append(item);
    }
  }

  private toggleFavorite(id:TextStyleId):void {const values=this.model.preferences.favoriteStyles;this.model.preferences.favoriteStyles=values.includes(id)?values.filter(value=>value!==id):[...values,id];this.save();this.render();}

  private renderTransformations():void {
    let group='';let list:HTMLUListElement|null=null;
    for(const operation of TRANSFORMATIONS){
      if(operation.group!==group){group=operation.group;this.panel.append(element('h2','group-heading',this.text.transformationGroups[operation.group]));list=element('ul','choice-list');this.panel.append(list);}
      if(!list)continue;const selected=this.model.selectedTransformation===operation.id;const descriptor=this.text.transformations[operation.id];
      const choose=button('',()=>{if(selected)this.openDialog();else{this.model.selectedTransformation=operation.id;this.render();}},'choice-main full');
      choose.setAttribute('aria-pressed',String(selected));choose.append(element('span','choice-title',`${selected?'✓ ':''}${descriptor.title}`),element('span','choice-detail',descriptor.detail));
      const item=element('li');item.append(choose);if(selected)this.renderTransformationControls(operation.id,item);list.append(item);
    }
  }

  private renderTransformationControls(id:string,container:HTMLElement):void {
    const ui=this.text.ui;const controls=element('fieldset','controls');controls.append(element('legend','',ui.options));
    if(id==='dakuten'||id==='handakuten'){
      const entries:readonly [DakutenCategory,string][]=[['lettersKanaHanNumbers',ui.dakutenCategories.lettersKanaHanNumbers],['punctuationAndSymbols',ui.dakutenCategories.punctuationAndSymbols],['emoji',ui.dakutenCategories.emoji],['whitespace',ui.dakutenCategories.whitespace]];
      for(const [value,label] of entries){const input=element('input') as HTMLInputElement;input.type='checkbox';input.checked=this.model.preferences.dakutenCategories.includes(value);input.addEventListener('change',()=>{const set=new Set(this.model.preferences.dakutenCategories);input.checked?set.add(value):set.delete(value);this.model.preferences.dakutenCategories=[...set];this.save();this.renderDerived();});controls.append(field(element('span','field-label',label),input));}
    }else if(id==='interleave'){
      const character=element('select');for(const item of INTERLEAVE_CHARACTERS)character.append(option(item.id,`${interleaveDisplay(item)} ${catalogName(this.text.interleaveCharacters,item.id)}`));character.value=this.model.preferences.interleaveCharacter;character.addEventListener('change',()=>{this.model.preferences.interleaveCharacter=character.value;this.save();this.render();});
      const position=element('select');const positions:readonly [InterleavePosition,string][]=[['betweenAll',ui.interleavePositions.betweenAll],['replaceWhitespace',ui.interleavePositions.replaceWhitespace],['wordBoundaries',ui.interleavePositions.wordBoundaries],['replaceHyphenMinus',ui.interleavePositions.replaceHyphenMinus],['removeExisting',ui.interleavePositions.removeExisting]];for(const [value,label] of positions)position.append(option(value,label));position.value=this.model.preferences.interleavePosition;position.addEventListener('change',()=>{this.model.preferences.interleavePosition=position.value as InterleavePosition;this.save();this.renderDerived();});
      controls.append(field(element('span','field-label',ui.character),character),field(element('span','field-label',ui.position),position));
      if(character.value==='custom'){const custom=element('input') as HTMLInputElement;custom.value=this.model.preferences.interleaveCustom;custom.addEventListener('input',()=>{this.model.preferences.interleaveCustom=custom.value;this.save();this.renderDerived();});controls.append(field(element('span','field-label',ui.customCharacters),custom));}
    }else if(id==='zalgo'){
      const count=element('input') as HTMLInputElement;count.type='range';count.min='0';count.max='15';count.value=String(this.model.preferences.zalgoCount);const countText=element('span','field-label',ui.marksPerSide(Number(count.value)));const countLabel=field(countText,count);count.addEventListener('input',()=>{this.model.preferences.zalgoCount=Number(count.value);countText.textContent=ui.marksPerSide(Number(count.value));this.save();this.renderDerived();});
      const placement=element('select');const placements:readonly [ZalgoPlacement,string][]=[['postfix',ui.zalgoPlacements.postfix],['prefix',ui.zalgoPlacements.prefix],['both',ui.zalgoPlacements.both]];for(const [value,label] of placements)placement.append(option(value,label));placement.value=this.model.preferences.zalgoPlacement;placement.addEventListener('change',()=>{this.model.preferences.zalgoPlacement=placement.value as ZalgoPlacement;this.save();this.renderDerived();});
      const skip=element('input') as HTMLInputElement;skip.type='checkbox';skip.checked=this.model.preferences.zalgoSkipWhitespace;skip.addEventListener('change',()=>{this.model.preferences.zalgoSkipWhitespace=skip.checked;this.save();this.renderDerived();});
      controls.append(countLabel,field(element('span','field-label',ui.placement),placement),field(element('span','field-label',ui.skipWhitespace),skip),button(ui.regenerate,()=>{this.model.zalgoSeed=AppModel.randomSeed();this.renderDerived();},'secondary'));
    }else if(id==='fixedOverlay'){
      const select=element('select');for(const effect of COMBINING_EFFECTS)select.append(option(effect.id,`◌${effect.marks} ${catalogName(this.text.effects,effect.id)}`));select.value=this.model.preferences.selectedOverlay;select.addEventListener('change',()=>{this.model.preferences.selectedOverlay=select.value;this.save();this.renderDerived();});controls.append(field(element('span','field-label',ui.overlay),select));
    }
    if(controls.childElementCount>1)container.append(controls);
  }

  private renderEscapes():void {
    const ui=this.text.ui;const operations=element('div','segmented');
    for(const value of ['encode','decode'] as const){const control=button(value==='encode'?ui.encode:ui.decode,()=>{this.model.escapeOperation=value;this.render();});control.setAttribute('aria-pressed',String(this.model.escapeOperation===value));operations.append(control);}
    this.panel.append(element('h2','group-heading',ui.conversion),operations);
    if(this.model.escapeOperation==='encode'){
      const select=element('select');for(const [value,label] of [['utf16','UTF-16'],['swift','Swift'],['uPlus','U+'],['htmlHex','HTML Hexadecimal'],['htmlDecimal','HTML Decimal']] as const)select.append(option(value,label));select.value=this.model.preferences.escapeFormat;select.addEventListener('change',()=>{this.model.preferences.escapeFormat=select.value as typeof this.model.preferences.escapeFormat;this.save();this.renderDerived();});this.panel.append(field(element('span','field-label',ui.outputFormat),select));
    }else{
      const select=element('select');select.append(option('common',ui.common),option('broad',ui.broad));select.value=this.model.preferences.escapeMode;select.addEventListener('change',()=>{this.model.preferences.escapeMode=select.value as typeof this.model.preferences.escapeMode;this.save();this.renderDerived();});this.panel.append(field(element('span','field-label',ui.decodeMode),select));
    }
  }

  private currentResult():Result {
    const target=this.model.target();const ui=this.text.ui;const targetName=target.kind==='selection'?ui.selection:ui.entireInput;
    if(this.model.activeSection==='styles'){
      const style=TEXT_STYLES.find(value=>value.id===this.model.preferences.selectedStyle);const output=transformTextStyle(target.text,this.model.preferences.selectedStyle);const styleName=this.text.styles[this.model.preferences.selectedStyle]??ui.styleFallback;
      return{output,title:ui.resultTitle(targetName,styleName),error:null,issues:[],tagCount:style?.invisible?tagScalarCount(output):null};
    }
    if(this.model.activeSection==='escapes'){
      if(this.model.escapeOperation==='encode')return{output:encodeEscapes(target.text,this.model.preferences.escapeFormat),title:ui.resultTitle(targetName,ui.encode),error:null,issues:[],tagCount:null};
      const result=decodeEscapes(target.text,this.model.preferences.escapeMode);return{output:result.output,title:ui.resultTitle(targetName,ui.decode),error:null,issues:result.issues.map(issue=>escapeIssueMessage(this.locale,issue)),tagCount:null};
    }
    const descriptor=this.text.transformations[this.model.selectedTransformation];
    try{return{output:applyTransformation(target.text,this.model.selectedTransformation,this.operationOptions()),title:ui.resultTitle(targetName,descriptor?.title??ui.transformationFallback),error:null,issues:[],tagCount:null};}
    catch(error){return{output:target.text,title:ui.resultTitle(targetName,descriptor?.title??ui.transformationFallback),error:error instanceof ConversionError?conversionErrorMessage(this.locale,error):ui.transformationFailed,issues:[],tagCount:null};}
  }

  private operationOptions(){const character=INTERLEAVE_CHARACTERS.find(value=>value.id===this.model.preferences.interleaveCharacter);const overlay=COMBINING_EFFECTS.find(value=>value.id===this.model.preferences.selectedOverlay);return{interleaveSeparator:character?.value===null?this.model.preferences.interleaveCustom:character?.value??' ',interleavePosition:this.model.preferences.interleavePosition,zalgoCount:this.model.preferences.zalgoCount,zalgoPlacement:this.model.preferences.zalgoPlacement,zalgoSkipWhitespace:this.model.preferences.zalgoSkipWhitespace,zalgoSeed:this.model.zalgoSeed,overlayMarks:overlay?.marks??'\u0305',dakutenCategories:new Set(this.model.preferences.dakutenCategories)};}

  private renderDerived():void {
    const result=this.currentResult();const ui=this.text.ui;
    const heading=element('h2','result-title',result.title);heading.id='result-title';const header=element('div','result-header');header.append(heading);
    this.resultBox.replaceChildren(header);
    if(result.error)this.resultBox.append(element('p','error',result.error));
    for(const issue of result.issues)this.resultBox.append(element('p','warning',issue));
    if(result.tagCount!==null)this.resultBox.append(element('p','help',ui.invisibleResult(result.tagCount)));
    const output=element('pre','result-output',result.output);output.tabIndex=0;this.resultBox.append(output);
    const actions=element('div','result-actions');const copy=iconButton(ui.copy,'copy',()=>void this.copyResult(),'primary');const replace=iconButton(ui.replaceInput,'replace',()=>this.replaceResult(),'primary');const clear=iconButton(ui.clear,'clear',()=>{this.model.replaceDraft('','Clear Input');this.syncText();this.render();},'clear-action');const full=iconButton(ui.showFullResult,'expand',()=>this.openDialog(),'secondary');
    copy.disabled=!result.output||Boolean(result.error);replace.disabled=!result.output||Boolean(result.error);clear.disabled=!this.model.draft;full.disabled=!result.output;actions.append(copy,replace,clear,full);this.resultBox.append(actions);
    this.undoButton.disabled=!this.model.canUndo;this.redoButton.disabled=!this.model.canRedo;
    if(this.resultDialog.open)this.renderResultDialog(result);
  }

  private renderResultDialog(result:Result):void {
    const heading=element('h2','',result.title);heading.id='full-result-title';this.resultDialog.setAttribute('aria-labelledby',heading.id);this.resultDialog.replaceChildren(heading);
    if(result.error)this.resultDialog.append(element('p','error',result.error));for(const issue of result.issues)this.resultDialog.append(element('p','warning',issue));if(result.tagCount!==null)this.resultDialog.append(element('p','help',this.text.ui.invisibleResult(result.tagCount)));
    const output=element('pre','result-output full-result-output',result.output);output.tabIndex=0;const close=button(this.text.ui.close,()=>this.resultDialog.close(),'secondary');this.resultDialog.append(output,close);
  }

  private openDialog():void {this.renderResultDialog(this.currentResult());if(!this.resultDialog.open)this.resultDialog.showModal();queueMicrotask(()=>this.resultDialog.querySelector<HTMLElement>('.full-result-output')?.focus({preventScroll:true}));}
  private replaceResult():void {const result=this.currentResult();if(!result.output||result.error)return;this.model.replaceTarget(result.output,'Replace Input');this.syncText();this.render();this.resultDialog.close();}
  private async copyResult():Promise<void>{const result=this.currentResult();if(!result.output||result.error)return;try{await navigator.clipboard.writeText(result.output);this.message(this.text.ui.resultCopied);}catch{this.message(this.text.ui.clipboardWriteDenied,true);}}
  private async readClipboard():Promise<void>{try{const value=await navigator.clipboard.readText();this.model.replaceDraft(value,'Read Clipboard');this.syncText();this.render();this.message(this.text.ui.clipboardReplaced);}catch{this.message(this.text.ui.clipboardReadDenied,true);}}
  private history(direction:'undo'|'redo'):void{direction==='undo'?this.model.undo():this.model.redo();this.syncText();this.render();}
  private syncText():void{this.textarea.value=this.model.draft;}
  private save():void{savePreferences(this.model.preferences);}
  private message(value:string,error=false):void{this.status.textContent=value;this.status.classList.toggle('error',error);this.status.classList.remove('visible');void this.status.offsetWidth;this.status.classList.add('visible');}
  private scrollToBottom():void{const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;window.scrollTo({top:Math.max(document.body.scrollHeight,document.documentElement.scrollHeight),behavior:reduced?'auto':'smooth'});}
  private keyDown(event:KeyboardEvent):void{if(!(event.metaKey||event.ctrlKey))return;if(event.target!==this.textarea&&isEditableTarget(event.target))return;const key=event.key.toLowerCase();if(key==='z'){event.preventDefault();this.history(event.shiftKey?'redo':'undo');}else if(key==='c'&&document.activeElement!==this.textarea){event.preventDefault();void this.copyResult();}}

  private async importFile(file:File):Promise<void>{const ui=this.text.ui;const limit=this.model.preferences.fileLimitMiB*1048576;if(file.size>limit){this.message(ui.fileTooLarge(file.name,this.model.preferences.fileLimitMiB),true);return;}if(!confirm(ui.importFile(file.name,this.formatBytes(file.size))))return;try{const bytes=new Uint8Array(await file.arrayBuffer());let encoding='utf-8',offset=0;if(bytes[0]===0xff&&bytes[1]===0xfe){encoding='utf-16le';offset=2;}else if(bytes[0]===0xfe&&bytes[1]===0xff){encoding='utf-16be';offset=2;}else if(bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)offset=3;const value=new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(offset));this.model.replaceDraft(value,'Import Text File');this.syncText();this.render();this.message(ui.fileImported(file.name));}catch{this.message(ui.invalidTextFile,true);}}
  private formatBytes(bytes:number):string{const ui=this.text.ui;if(bytes<1024)return ui.bytes(new Intl.NumberFormat(this.locale).format(bytes));if(bytes<1048576)return ui.kibibytes(new Intl.NumberFormat(this.locale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(bytes/1024));return ui.mebibytes(new Intl.NumberFormat(this.locale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(bytes/1048576));}
}
