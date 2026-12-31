import type { CodecId, Direction } from '../core/codecs.js';
import { isHanReady, prepareHanConversion, restoreHanConversion } from '../core/han.js';
import type { TransformationId } from '../core/operations.js';
import { restoreText, type RestoreSource } from '../core/restore.js';
import { loadDraft, saveDraft } from './draft.js';
import { loadPreferences, type Preferences } from './preferences.js';

export type SectionId = 'styles'|'transformations'|'escapes'|'kaomoji'|'art'|'choyen'|'typesetting';
export interface Selection { readonly start: number; readonly end: number; readonly revision: number; }
interface Snapshot { readonly text: string; readonly action: string; }
export type HanDictionaryStatus = 'unloaded'|'checking'|'loading'|'failed';
interface HanRequest { readonly route: string; status: 'checking'|'loading'|'failed'; }

export class AppModel {
  draft = loadDraft();
  private savedRevision = 0;
  private importRequest = 0;
  revision = 0;
  selection: Selection | null = null;
  activeSection: SectionId = 'styles';
  selectedTransformation: TransformationId = 'dakuten';
  private readonly restoreSections = new Set<SectionId>();
  restoreSource: RestoreSource = 'auto';
  // Keep the last generated pair in memory only. Several tables collapse
  // case distinctions or use the same glyph for more than one input.
  private lastStyled: { output: string; original: string }[] = [];
  private styleRequest = 0;
  selectedCodec: CodecId = 'unicode';
  codecDirection: Direction = 'encode';
  zalgoSeed = AppModel.randomSeed();
  readonly preferences: Preferences = loadPreferences();
  // Keep incomplete edits out of local storage.
  emojiCarrier = this.preferences.emojiCarrier;
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private hanRequest: HanRequest | null = null;

  private get hanRoute(): string {
    const { hanFrom, hanTo, hanRegionalTerms } = this.preferences;
    return `${hanFrom}>${hanTo}:${hanRegionalTerms}`;
  }

  get hanDictionaryStatus(): HanDictionaryStatus | null {
    const { hanFrom, hanTo, hanRegionalTerms } = this.preferences;
    if (isHanReady(hanFrom, hanTo, hanRegionalTerms)) return null;
    return this.hanRequest?.route === this.hanRoute ? this.hanRequest.status : 'unloaded';
  }

  private get usesHan(): boolean {
    return this.activeSection === 'transformations' && !this.restoring && this.selectedTransformation === 'hanConvert';
  }

  get restoring(): boolean { return this.restoreSections.has(this.activeSection); }
  set restoring(on: boolean) {
    if (this.activeSection !== 'styles' && this.activeSection !== 'transformations') return;
    if (on) this.restoreSections.add(this.activeSection);
    else this.restoreSections.delete(this.activeSection);
  }

  rememberStyle(output: string, replacing = false): void {
    this.prepareStyleRecall(output, replacing)?.();
  }

  /** Capture the source now, but only change Restore Text after a successful copy. */
  prepareStyleRecall(output: string, replacing = false): (() => void) | undefined {
    if (this.restoring || !(this.activeSection === 'styles' || this.activeSection === 'typesetting' || (this.activeSection === 'transformations' &&
      ['fixedOverlay', 'zalgo', 'fullwidth'].includes(this.selectedTransformation)))) return;
    const target = this.target();
    if (output === target.text) return;
    const request = ++this.styleRequest;
    const pairs = [{ output, original: target.text }];
    if (replacing && target.kind === 'selection') {
      // The replacement can be restored as part of the input or selected again on its own.
      pairs.push({ output: this.draft.slice(0, target.start) + output + this.draft.slice(target.end), original: this.draft });
    }
    return () => { if (request === this.styleRequest) this.lastStyled = pairs; };
  }

  restored(text: string, limit?: number): string {
    if (this.restoreSource === 'auto') {
      const match = this.lastStyled.find(pair => pair.output === text);
      if (match) return limit ? match.original.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '') : match.original;
    }
    if (!limit || text.length <= limit) return restoreText(text, this.restoreSource);
    const sample = this.restoreSource.endsWith('Backwards') ? text.slice(-limit) : text.slice(0, limit);
    return restoreText(sample.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, ''), this.restoreSource);
  }

  commitDraft(): void {
    if (this.savedRevision === this.revision) return;
    saveDraft(this.draft);
    this.savedRevision = this.revision;
  }

  restoreHanDictionary(afterBulkDownload = false): Promise<void> | null {
    if (afterBulkDownload) this.hanRequest = null;
    if (!this.usesHan || this.hanDictionaryStatus !== 'unloaded') return null;
    const { hanFrom, hanTo, hanRegionalTerms } = this.preferences;
    const request: HanRequest = { route: this.hanRoute, status: 'checking' };
    this.hanRequest = request;
    const finish = (): void => {
      if (this.hanRequest === request) this.hanRequest = null;
    };
    return restoreHanConversion(hanFrom, hanTo, hanRegionalTerms).then(finish, finish);
  }

  /** Starts loading from an explicit Han action, independently of preview calculation. */
  prepareHanDictionary(): Promise<void> | null {
    if (!this.usesHan) return null;
    const status = this.hanDictionaryStatus;
    if (!status || status === 'loading') return null;

    const { hanFrom, hanTo, hanRegionalTerms } = this.preferences;
    const request: HanRequest = { route: this.hanRoute, status: 'loading' };
    this.hanRequest = request;
    return prepareHanConversion(hanFrom, hanTo, hanRegionalTerms).then(() => {
      if (this.hanRequest === request) this.hanRequest = null;
    }, () => {
      if (this.hanRequest === request) request.status = 'failed';
    });
  }

  static randomSeed(): bigint {
    const values = crypto.getRandomValues(new Uint32Array(2));
    return (BigInt(values[0] ?? 0) << 32n) | BigInt(values[1] ?? 0);
  }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
  /** A delayed clipboard/file read must not overwrite newer work, even after undo. */
  beginImport(): () => boolean {
    const request = ++this.importRequest;
    const { revision, activeSection } = this;
    return () => request === this.importRequest && revision === this.revision && activeSection === this.activeSection;
  }
  cancelImport(): void { this.importRequest++; }

  /** A textarea exposes LF offsets, but codecs and file imports preserve CRLF in the draft. */
  setEditorSelection(start: number, end: number): void {
    if (end > start) {
      for (let i = this.draft.indexOf('\r\n'); i >= 0 && i < end; i = this.draft.indexOf('\r\n', i + 2)) {
        if (i < start) start++;
        end++;
      }
    }
    this.setSelection(start, end);
  }
  setSelection(start: number, end: number): void {
    this.selection = start >= 0 && end > start && end <= this.draft.length ? {start,end,revision:this.revision} : null;
  }
  target(): { readonly text:string; readonly start:number; readonly end:number; readonly kind:'selection'|'entireInput' } {
    const selection = this.selection;
    if (selection && selection.revision === this.revision && selection.start >= 0 && selection.end <= this.draft.length && selection.end > selection.start) {
      return {text:this.draft.slice(selection.start,selection.end),start:selection.start,end:selection.end,kind:'selection'};
    }
    return {text:this.draft,start:0,end:this.draft.length,kind:'entireInput'};
  }
  replaceDraft(text: string, action: string): void {
    if (text === this.draft) return;
    this.past.push({text:this.draft,action});
    this.future = [];
    this.draft = text;
    this.revision += 1;
    this.selection = null;
  }
  replaceTarget(replacement: string, action: string): void {
    const target = this.target();
    this.replaceDraft(this.draft.slice(0,target.start)+replacement+this.draft.slice(target.end),action);
  }
  undo(): void {
    const snapshot = this.past.pop(); if (!snapshot) return;
    this.future.push({text:this.draft,action:snapshot.action});
    this.draft=snapshot.text; this.revision+=1; this.selection=null;
  }
  redo(): void {
    const snapshot = this.future.pop(); if (!snapshot) return;
    this.past.push({text:this.draft,action:snapshot.action});
    this.draft=snapshot.text; this.revision+=1; this.selection=null;
  }
}
