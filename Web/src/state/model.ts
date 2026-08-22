import type { TransformationId } from '../core/operations.js';
import { loadPreferences, type Preferences } from './preferences.js';

export type SectionId = 'styles'|'transformations'|'escapes';
export interface Selection { readonly start: number; readonly end: number; readonly revision: number; }
interface Snapshot { readonly text: string; readonly action: string; }

export class AppModel {
  draft = 'Hello · 你好 · こんにちは · 안녕하세요 · 👋';
  revision = 0;
  selection: Selection | null = null;
  activeSection: SectionId = 'styles';
  selectedTransformation: TransformationId = 'dakuten';
  escapeOperation: 'encode'|'decode' = 'encode';
  zalgoSeed = AppModel.randomSeed();
  readonly preferences: Preferences = loadPreferences();
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];

  static randomSeed(): bigint {
    const values = crypto.getRandomValues(new Uint32Array(2));
    return (BigInt(values[0] ?? 0) << 32n) | BigInt(values[1] ?? 0);
  }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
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
