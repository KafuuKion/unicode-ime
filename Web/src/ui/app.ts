import { COMBINING_EFFECTS } from '../core/combining.js';
import { type DakutenCategory } from '../core/dakuten.js';
import { decodeEscapes, encodeEscapes } from '../core/escapes.js';
import { INTERLEAVE_CHARACTERS, interleaveDisplay } from '../core/interleave.js';
import { applyTransformation, TRANSFORMATIONS } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { HOST_STYLE_ORDER, tagScalarCount, TEXT_STYLES, transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { AppModel, type SectionId } from '../state/model.js';
import { savePreferences } from '../state/preferences.js';

const sectionNames: Readonly<Record<SectionId,string>> = { styles:'Text Styles', transformations:'Transformations', escapes:'Unicode Escapes' };
interface Result { readonly output:string; readonly title:string; readonly error:string|null; readonly issues:readonly string[]; readonly tagCount:number|null; }

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node=document.createElement(tag); if(className) node.className=className; if(text!==undefined) node.textContent=text; return node;
}
function button(text:string,action:()=>void,className=''):HTMLButtonElement { const node=element('button',className,text); node.type='button'; node.addEventListener('click',action); return node; }
function option(value:string,label:string):HTMLOptionElement { const node=element('option','',label); node.value=value; return node; }
function field(labelText:string,control:HTMLElement):HTMLLabelElement { const label=element('label','field'); label.append(element('span','field-label',labelText),control); return label; }

export class UnicodeImeApp {
  private readonly model=new AppModel();
  private readonly textarea=element('textarea','editor');
  private readonly panel=element('section','panel');
  private readonly resultBox=element('section','result-card');
  private readonly status=element('div','status');
  private readonly title=element('h1');
  private readonly navControls: HTMLButtonElement[]=[];
  private readonly undoButton=button('Undo',()=>this.history('undo'),'history-button');
  private readonly redoButton=button('Redo',()=>this.history('redo'),'history-button');
  private readonly resultDialog=element('dialog','result-dialog');
  private readonly fileInput=element('input') as HTMLInputElement;

  constructor(private readonly root:HTMLElement) { this.build(); this.render(); }

  private build():void {
    this.root.className='app-shell';
    const sidebar=element('aside','sidebar');
    sidebar.append(element('div','brand','Unicode IME'));
    const sideNav=element('nav','section-nav'); sideNav.setAttribute('aria-label','Application sections');
    const tabs=element('nav','tab-bar'); tabs.setAttribute('aria-label','Application sections');
    for(const id of Object.keys(sectionNames) as SectionId[]) {
      const select=():void=>{this.model.activeSection=id;this.render();};
      const side=button(sectionNames[id],select,'nav-button'); side.dataset.section=id;
      const tab=button(sectionNames[id],select,'tab-button'); tab.dataset.section=id;
      sideNav.append(side); tabs.append(tab); this.navControls.push(side,tab);
    }
    sidebar.append(sideNav);
    const main=element('main','main');
    const heading=element('header','page-header');
    heading.append(this.title,button('Scroll to Result',()=>this.resultBox.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}),'secondary'));
    const editorCard=element('section','editor-card');
    const editorLabel=element('label','editor-label','Input'); editorLabel.htmlFor='unicode-input';
    this.textarea.id='unicode-input'; this.textarea.rows=8; this.textarea.spellcheck=false; this.textarea.value=this.model.draft;
    this.textarea.setAttribute('aria-label','Unicode input');
    this.textarea.addEventListener('select',()=>{this.model.setSelection(this.textarea.selectionStart,this.textarea.selectionEnd);this.render();});
    this.textarea.addEventListener('input',()=>{this.model.replaceDraft(this.textarea.value,'Edit Text');this.render();});
    this.textarea.addEventListener('beforeinput',event=>{if(event.inputType==='historyUndo'||event.inputType==='historyRedo'){event.preventDefault();this.history(event.inputType==='historyUndo'?'undo':'redo');}});
    this.textarea.addEventListener('paste',event=>{const text=event.clipboardData?.getData('text/plain');if(text!==undefined){event.preventDefault();this.model.replaceDraft(text,'Paste and Replace Input');this.syncText();this.render();}});
    const utilities=element('div','utility-actions');
    utilities.append(button('Read Clipboard',()=>void this.readClipboard(),'secondary'),button('Choose Text File',()=>this.fileInput.click(),'secondary'));
    this.fileInput.type='file';this.fileInput.accept='text/*,.txt';this.fileInput.hidden=true;
    this.fileInput.addEventListener('change',()=>{const file=this.fileInput.files?.[0];if(file)void this.importFile(file);this.fileInput.value='';});
    const settings=element('details','settings'); const summary=element('summary','','Settings'); settings.append(summary,this.settingsContent()); utilities.append(settings,this.fileInput);
    editorCard.append(editorLabel,this.textarea,utilities);
    const history=element('div','history-controls');this.undoButton.setAttribute('aria-label','Undo');this.redoButton.setAttribute('aria-label','Redo');history.append(this.undoButton,this.redoButton);
    this.status.setAttribute('role','status');this.status.setAttribute('aria-live','polite');
    main.append(heading,editorCard,this.panel,this.resultBox);
    this.resultDialog.addEventListener('click',event=>{if(event.target===this.resultDialog)this.resultDialog.close();});
    this.root.append(sidebar,main,tabs,history,this.status,this.resultDialog);
    document.addEventListener('keydown',event=>this.keyDown(event));
    document.addEventListener('paste',event=>{if(event.target===this.textarea)return;const text=event.clipboardData?.getData('text/plain');if(text!==undefined){event.preventDefault();this.model.replaceDraft(text,'Paste and Replace Input');this.syncText();this.render();}});
    document.addEventListener('dragover',event=>event.preventDefault());
    document.addEventListener('drop',event=>{event.preventDefault();const file=event.dataTransfer?.files[0];if(file){void this.importFile(file);return;}const text=event.dataTransfer?.getData('text/plain');if(text!==undefined&&text!==''){this.model.replaceDraft(text,'Import Dropped Text');this.syncText();this.render();}});
  }

  private settingsContent():HTMLElement {
    const box=element('div','settings-content');
    const limit=element('input') as HTMLInputElement;limit.type='number';limit.min='1';limit.max='100';limit.value=String(this.model.preferences.fileLimitMiB);
    limit.addEventListener('change',()=>{this.model.preferences.fileLimitMiB=Math.min(100,Math.max(1,Number(limit.value)||1));limit.value=String(this.model.preferences.fileLimitMiB);this.save();});
    box.append(field('Maximum file size (MiB)',limit),element('p','help','Only preferences are stored in this browser. Draft text and history remain in memory.'));
    return box;
  }

  private render():void {
    this.title.textContent=sectionNames[this.model.activeSection];
    for(const control of this.navControls){const selected=control.dataset.section===this.model.activeSection;control.classList.toggle('selected',selected);control.setAttribute('aria-current',selected?'page':'false');}
    this.panel.replaceChildren();
    if(this.model.activeSection==='styles')this.renderStyles();
    else if(this.model.activeSection==='transformations')this.renderTransformations();
    else this.renderEscapes();
    this.renderDerived();
    this.undoButton.disabled=!this.model.canUndo;this.redoButton.disabled=!this.model.canRedo;
  }

  private renderStyles():void {
    const favorites=this.model.preferences.favoriteStyles;
    const ordered=[...favorites,...HOST_STYLE_ORDER.filter(id=>!favorites.includes(id))];
    let currentGroup='';let list:HTMLUListElement|null=null;
    for(const id of ordered){const group=favorites.includes(id)?'Favorites':'Styles';if(group!==currentGroup){this.panel.append(element('h2','group-heading',group));currentGroup=group;list=element('ul','choice-list');this.panel.append(list);}
      const style=TEXT_STYLES.find(item=>item.id===id);if(!style||!list)continue;
      const row=element('div','choice-row'); const preview=transformTextStyle(this.model.target().text,id);
      const choose=button('',()=>{if(this.model.preferences.selectedStyle===id)this.openDialog();else{this.model.preferences.selectedStyle=id;this.save();this.render();}},'choice-main');
      choose.setAttribute('aria-pressed',String(this.model.preferences.selectedStyle===id));
      choose.append(element('span','choice-title',`${this.model.preferences.selectedStyle===id?'✓ ':''}${style.title}`),element('span','choice-detail',style.invisible?`${tagScalarCount(preview)} invisible tag scalars`:preview||'No input'));
      const star=button(favorites.includes(id)?'★':'☆',()=>this.toggleFavorite(id),'favorite');star.setAttribute('aria-label',`${favorites.includes(id)?'Remove':'Add'} ${style.title} ${favorites.includes(id)?'from':'to'} Favorites`);
      row.append(choose,star);const item=element('li');item.append(row);list.append(item);
    }
  }

  private toggleFavorite(id:TextStyleId):void {const values=this.model.preferences.favoriteStyles;this.model.preferences.favoriteStyles=values.includes(id)?values.filter(value=>value!==id):[...values,id];this.save();this.render();}

  private renderTransformations():void {
    let group='';let list:HTMLUListElement|null=null;
    for(const operation of TRANSFORMATIONS){if(operation.group!==group){group=operation.group;this.panel.append(element('h2','group-heading',group));list=element('ul','choice-list');this.panel.append(list);}
      if(!list)continue;const selected=this.model.selectedTransformation===operation.id;
      const choose=button('',()=>{if(selected)this.openDialog();else{this.model.selectedTransformation=operation.id;this.render();}},'choice-main full');
      choose.setAttribute('aria-pressed',String(selected));choose.append(element('span','choice-title',`${selected?'✓ ':''}${operation.title}`),element('span','choice-detail',operation.detail));const item=element('li');item.append(choose);if(selected)this.renderTransformationControls(operation.id,item);list.append(item);
    }
  }

  private renderTransformationControls(id:string,container:HTMLElement):void {
    const controls=element('fieldset','controls');controls.append(element('legend','','Options'));
    if(id==='dakuten'||id==='handakuten'){
      const entries:readonly [DakutenCategory,string][]=[['lettersKanaHanNumbers','Letters, Kana, Han, and Numbers'],['punctuationAndSymbols','Punctuation and Symbols'],['emoji','Emoji'],['whitespace','Whitespace']];
      for(const [value,label] of entries){const input=element('input') as HTMLInputElement;input.type='checkbox';input.checked=this.model.preferences.dakutenCategories.includes(value);input.addEventListener('change',()=>{const set=new Set(this.model.preferences.dakutenCategories);input.checked?set.add(value):set.delete(value);this.model.preferences.dakutenCategories=[...set];this.save();this.renderDerived();});controls.append(field(label,input));}
    } else if(id==='interleave'){
      const charSelect=element('select');for(const item of INTERLEAVE_CHARACTERS)charSelect.append(option(item.id,`${interleaveDisplay(item)} ${item.title}`));charSelect.value=this.model.preferences.interleaveCharacter;charSelect.addEventListener('change',()=>{this.model.preferences.interleaveCharacter=charSelect.value;this.save();this.render();});
      const position=element('select');[['betweenAll','Between All'],['replaceWhitespace','Replace Whitespace'],['wordBoundaries','Word Boundaries'],['replaceHyphenMinus','Replace Hyphen-Minus'],['removeExisting','Remove Existing']].forEach(([value,label])=>position.append(option(value??'',label??'')));position.value=this.model.preferences.interleavePosition;position.addEventListener('change',()=>{this.model.preferences.interleavePosition=position.value as typeof this.model.preferences.interleavePosition;this.save();this.renderDerived();});
      controls.append(field('Character',charSelect),field('Position',position));
      if(charSelect.value==='custom'){const custom=element('input') as HTMLInputElement;custom.value=this.model.preferences.interleaveCustom;custom.addEventListener('input',()=>{this.model.preferences.interleaveCustom=custom.value;this.save();this.renderDerived();});controls.append(field('Custom characters',custom));}
    } else if(id==='zalgo'){
      const count=element('input') as HTMLInputElement;count.type='range';count.min='0';count.max='15';count.value=String(this.model.preferences.zalgoCount);const countLabel=field(`Marks per side: ${count.value}`,count);count.addEventListener('input',()=>{this.model.preferences.zalgoCount=Number(count.value);countLabel.querySelector('span')!.textContent=`Marks per side: ${count.value}`;this.save();this.renderDerived();});
      const placement=element('select');[['postfix','Below'],['prefix','Above'],['both','Both']].forEach(([value,label])=>placement.append(option(value??'',label??'')));placement.value=this.model.preferences.zalgoPlacement;placement.addEventListener('change',()=>{this.model.preferences.zalgoPlacement=placement.value as typeof this.model.preferences.zalgoPlacement;this.save();this.renderDerived();});
      const skip=element('input') as HTMLInputElement;skip.type='checkbox';skip.checked=this.model.preferences.zalgoSkipWhitespace;skip.addEventListener('change',()=>{this.model.preferences.zalgoSkipWhitespace=skip.checked;this.save();this.renderDerived();});
      controls.append(countLabel,field('Placement',placement),field('Skip whitespace',skip),button('Regenerate',()=>{this.model.zalgoSeed=AppModel.randomSeed();this.renderDerived();},'secondary'));
    } else if(id==='fixedOverlay'){
      const select=element('select');for(const effect of COMBINING_EFFECTS)select.append(option(effect.id,`◌${effect.marks} ${effect.title}`));select.value=this.model.preferences.selectedOverlay;select.addEventListener('change',()=>{this.model.preferences.selectedOverlay=select.value;this.save();this.renderDerived();});controls.append(field('Overlay',select));
    }
    if(controls.childElementCount>1)container.append(controls);
  }

  private renderEscapes():void {
    const operations=element('div','segmented');
    for(const value of ['encode','decode'] as const){const control=button(value==='encode'?'Encode':'Decode',()=>{this.model.escapeOperation=value;this.render();});control.setAttribute('aria-pressed',String(this.model.escapeOperation===value));operations.append(control);}this.panel.append(element('h2','group-heading','Conversion'),operations);
    if(this.model.escapeOperation==='encode'){
      const select=element('select');[['utf16','UTF-16'],['swift','Swift'],['uPlus','U+'],['htmlHex','HTML Hexadecimal'],['htmlDecimal','HTML Decimal']].forEach(([value,label])=>select.append(option(value??'',label??'')));select.value=this.model.preferences.escapeFormat;select.addEventListener('change',()=>{this.model.preferences.escapeFormat=select.value as typeof this.model.preferences.escapeFormat;this.save();this.renderDerived();});this.panel.append(field('Output Format',select));
    } else {const select=element('select');select.append(option('common','Common'),option('broad','Broad'));select.value=this.model.preferences.escapeMode;select.addEventListener('change',()=>{this.model.preferences.escapeMode=select.value as typeof this.model.preferences.escapeMode;this.save();this.renderDerived();});this.panel.append(field('Decode Mode',select));}
  }

  private currentResult():Result {
    const target=this.model.target();
    if(this.model.activeSection==='styles'){const style=TEXT_STYLES.find(value=>value.id===this.model.preferences.selectedStyle);const output=transformTextStyle(target.text,this.model.preferences.selectedStyle);return{output,title:`Result — ${target.label} — ${style?.title??'Style'}`,error:null,issues:[],tagCount:style?.invisible?tagScalarCount(output):null};}
    if(this.model.activeSection==='escapes'){if(this.model.escapeOperation==='encode')return{output:encodeEscapes(target.text,this.model.preferences.escapeFormat),title:`Result — ${target.label} — Encode`,error:null,issues:[],tagCount:null};const result=decodeEscapes(target.text,this.model.preferences.escapeMode);return{output:result.output,title:`Result — ${target.label} — Decode`,error:null,issues:result.issues,tagCount:null};}
    const descriptor=TRANSFORMATIONS.find(value=>value.id===this.model.selectedTransformation);try{return{output:applyTransformation(target.text,this.model.selectedTransformation,this.operationOptions()),title:`Result — ${target.label} — ${descriptor?.title??'Transformation'}`,error:null,issues:[],tagCount:null};}catch(error){const message=error instanceof ConversionError?error.message:'The transformation could not be completed.';return{output:target.text,title:`Result — ${target.label} — ${descriptor?.title??'Transformation'}`,error:message,issues:[],tagCount:null};}
  }

  private operationOptions(){const character=INTERLEAVE_CHARACTERS.find(value=>value.id===this.model.preferences.interleaveCharacter);const overlay=COMBINING_EFFECTS.find(value=>value.id===this.model.preferences.selectedOverlay);return{interleaveSeparator:character?.value===null?this.model.preferences.interleaveCustom:character?.value??' ',interleavePosition:this.model.preferences.interleavePosition,zalgoCount:this.model.preferences.zalgoCount,zalgoPlacement:this.model.preferences.zalgoPlacement,zalgoSkipWhitespace:this.model.preferences.zalgoSkipWhitespace,zalgoSeed:this.model.zalgoSeed,overlayMarks:overlay?.marks??'\u0305',dakutenCategories:new Set(this.model.preferences.dakutenCategories)};}

  private renderDerived():void {
    const result=this.currentResult();this.resultBox.replaceChildren(element('h2','',result.title));
    if(result.error)this.resultBox.append(element('p','error',result.error));
    for(const issue of result.issues)this.resultBox.append(element('p','warning',issue));
    if(result.tagCount!==null)this.resultBox.append(element('p','help',`${result.tagCount} invisible tag ${result.tagCount===1?'scalar':'scalars'}; unsupported text remains visible.`));
    const output=element('pre','result-output',result.output);output.tabIndex=0;this.resultBox.append(output);
    const actions=element('div','result-actions');const copy=button('Copy',()=>void this.copyResult(),'primary');const replace=button('Replace Input',()=>this.replaceResult(),'primary');const clear=button('Clear',()=>{this.model.replaceDraft('','Clear Input');this.syncText();this.render();},'danger');const full=button('Show Full Result',()=>this.openDialog(),'secondary');copy.disabled=!result.output||Boolean(result.error);replace.disabled=!result.output||Boolean(result.error);clear.disabled=!this.model.draft;full.disabled=!result.output;actions.append(copy,replace,clear,full);this.resultBox.append(actions);
    this.undoButton.disabled=!this.model.canUndo;this.redoButton.disabled=!this.model.canRedo;
  }

  private openDialog():void {const result=this.currentResult();this.resultDialog.replaceChildren();const heading=element('h2','',result.title);heading.id='full-result-title';this.resultDialog.setAttribute('aria-labelledby',heading.id);this.resultDialog.append(heading);if(result.error)this.resultDialog.append(element('p','error',result.error));for(const issue of result.issues)this.resultDialog.append(element('p','warning',issue));if(result.tagCount!==null)this.resultDialog.append(element('p','help',`${result.tagCount} invisible tag ${result.tagCount===1?'scalar':'scalars'}; unsupported text remains visible.`));const output=element('pre','result-output',result.output);const close=button('Close',()=>this.resultDialog.close(),'secondary');this.resultDialog.append(output,close);this.resultDialog.showModal();}
  private replaceResult():void {const result=this.currentResult();if(!result.output||result.error)return;this.model.replaceTarget(result.output,'Replace Input');this.syncText();this.render();this.resultDialog.close();}
  private async copyResult():Promise<void>{const result=this.currentResult();if(!result.output||result.error)return;try{await navigator.clipboard.writeText(result.output);this.message('Result copied.');}catch{this.message('Clipboard write was not permitted.',true);}}
  private async readClipboard():Promise<void>{try{const text=await navigator.clipboard.readText();this.model.replaceDraft(text,'Read Clipboard');this.syncText();this.render();this.message('Clipboard text replaced the input.');}catch{this.message('Clipboard read was not permitted.',true);}}
  private history(direction:'undo'|'redo'):void{direction==='undo'?this.model.undo():this.model.redo();this.syncText();this.render();}
  private syncText():void{this.textarea.value=this.model.draft;}
  private save():void{savePreferences(this.model.preferences);}
  private message(text:string,error=false):void{this.status.textContent=text;this.status.classList.toggle('error',error);this.status.classList.remove('visible');void this.status.offsetWidth;this.status.classList.add('visible');}
  private keyDown(event:KeyboardEvent):void{if(!(event.metaKey||event.ctrlKey))return;const key=event.key.toLowerCase();if(key==='z'){event.preventDefault();this.history(event.shiftKey?'redo':'undo');}else if(key==='c'&&document.activeElement!==this.textarea){event.preventDefault();void this.copyResult();}}

  private async importFile(file:File):Promise<void>{const limit=this.model.preferences.fileLimitMiB*1048576;if(file.size>limit){this.message(`${file.name} exceeds the ${this.model.preferences.fileLimitMiB} MiB limit.`,true);return;}if(!confirm(`Import ${file.name} (${this.formatBytes(file.size)})?`))return;try{const bytes=new Uint8Array(await file.arrayBuffer());let encoding='utf-8',offset=0;if(bytes[0]===0xff&&bytes[1]===0xfe){encoding='utf-16le';offset=2;}else if(bytes[0]===0xfe&&bytes[1]===0xff){encoding='utf-16be';offset=2;}else if(bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)offset=3;const text=new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(offset));this.model.replaceDraft(text,'Import Text File');this.syncText();this.render();this.message(`${file.name} imported.`);}catch{this.message('The file is not valid UTF-8 or BOM-declared UTF-16 text.',true);}}
  private formatBytes(bytes:number):string{return bytes<1024?`${bytes} bytes`:bytes<1048576?`${(bytes/1024).toFixed(1)} KiB`:`${(bytes/1048576).toFixed(1)} MiB`;}
}
