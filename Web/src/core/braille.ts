const CAPITAL = '⠠';
const GRADE_ONE = '⠰';
const NUMBER = '⠼';
const letters = Object.freeze({ a:'⠁',b:'⠃',c:'⠉',d:'⠙',e:'⠑',f:'⠋',g:'⠛',h:'⠓',i:'⠊',j:'⠚',k:'⠅',l:'⠇',m:'⠍',n:'⠝',o:'⠕',p:'⠏',q:'⠟',r:'⠗',s:'⠎',t:'⠞',u:'⠥',v:'⠧',w:'⠺',x:'⠭',y:'⠽',z:'⠵' });
const digits = Object.freeze({ '1':'⠁','2':'⠃','3':'⠉','4':'⠙','5':'⠑','6':'⠋','7':'⠛','8':'⠓','9':'⠊','0':'⠚' });
const reverse = (record: Readonly<Record<string,string>>): Readonly<Record<string,string>> => Object.fromEntries(Object.entries(record).map(([key,value]) => [value,key]));
const lettersByCell = reverse(letters);
const digitsByCell = reverse(digits);
const wordsigns = Object.freeze({ but:'⠃',can:'⠉',do:'⠙',every:'⠑',from:'⠋',go:'⠛',have:'⠓',just:'⠚',knowledge:'⠅',like:'⠇',more:'⠍',not:'⠝',people:'⠏',quite:'⠟',rather:'⠗',so:'⠎',that:'⠞',us:'⠥',very:'⠧',will:'⠺',it:'⠭',you:'⠽',as:'⠵' });
const wordsignsByCell = reverse(wordsigns);
const lower = Object.freeze({ enough:'⠢',in:'⠔',was:'⠴' });
const wholeWords = new Map(Object.entries({ ...wordsigns, ...lower }));
const lowerByCell: Readonly<Record<string,string>> = Object.freeze({ ...reverse(lower), '⠆':'be', '⠶':'were', '⠦':'his' });
const contractions: readonly [string,string][] = [['ing','⠬'],['and','⠯'],['for','⠿'],['of','⠷'],['the','⠮'],['with','⠾'],['ch','⠡'],['sh','⠩'],['th','⠹'],['wh','⠱'],['ed','⠫'],['er','⠻'],['ou','⠳'],['ow','⠪'],['st','⠌'],['ar','⠜'],['gh','⠣']];
const contractionsByCell = Object.fromEntries(contractions.map(([text,cell]) => [cell,text])) as Readonly<Record<string,string>>;
const punctuation: Readonly<Record<string,string>> = Object.freeze({ ',':'⠂',';':'⠆',':':'⠒','.':'⠲','!':'⠖','?':'⠦',"'":'⠄','-':'⠤','"':'⠶','(':'⠐⠣',')':'⠐⠜','[':'⠨⠣',']':'⠨⠜','{':'⠸⠣','}':'⠸⠜','/':'⠸⠌','\\':'⠸⠡','*':'⠐⠔','+':'⠐⠖','=':'⠐⠶','&':'⠈⠯','@':'⠈⠁','#':'⠸⠹','$':'⠈⠙','%':'⠨⠴','_':'⠨⠤','|':'⠸⠳','~':'⠈⠔','^':'⠈⠢','<':'⠈⠣','>':'⠈⠜' });
const punctuationByPair = reverse(Object.fromEntries(Object.entries(punctuation).filter(([,value]) => Array.from(value).length === 2)));
const unambiguous: Readonly<Record<string,string>> = Object.freeze({ '⠂':',','⠒':':','⠲':'.','⠖':'!','⠄':"'",'⠤':'-' });
const asciiLetter = (value: string): boolean => /^[A-Za-z]$/.test(value);
const asciiDigit = (value: string): boolean => /^\d$/.test(value);

function encodeWord(word: string, followsDigit: boolean): string {
  const lowercase = word.toLowerCase();
  const allLower = /^[a-z]+$/.test(word);
  const allUpper = word.length > 1 && /^[A-Z]+$/.test(word);
  const title = /^[A-Z][a-z]*$/.test(word);
  const canContract = !followsDigit && (allLower || allUpper || title);
  let result = followsDigit ? GRADE_ONE : '';
  if (allUpper) result += CAPITAL + CAPITAL;
  else if (title) result += CAPITAL;
  if (canContract) {
    const whole = wholeWords.get(lowercase);
    if (whole) return result + whole;
    if (word.length === 1 && wordsignsByCell[letters[lowercase as keyof typeof letters] ?? '']) result = GRADE_ONE + result;
    for (let index = 0; index < lowercase.length;) {
      const match = contractions.find(([text]) => !(text === 'ing' && index === 0) && lowercase.startsWith(text, index));
      if (match) { result += match[1]; index += match[0].length; }
      else { result += letters[lowercase[index] as keyof typeof letters] ?? ''; index += 1; }
    }
    return result;
  }
  // After a digit the word stays uncontracted, but its case prefix still applies.
  for (const character of allUpper || title ? lowercase : word) {
    if (/^[A-Z]$/.test(character)) result += CAPITAL;
    result += letters[character.toLowerCase() as keyof typeof letters] ?? character;
  }
  return result;
}

export function encodeBraille(input: string): string {
  const characters = Array.from(input);
  let output = '';
  for (let index = 0; index < characters.length;) {
    const character = characters[index] ?? '';
    if (asciiLetter(character)) {
      const start = index;
      while (index < characters.length && asciiLetter(characters[index] ?? '')) index += 1;
      output += encodeWord(characters.slice(start,index).join(''), start > 0 && asciiDigit(characters[start-1] ?? ''));
      continue;
    }
    if (asciiDigit(character)) {
      output += NUMBER;
      while (index < characters.length && asciiDigit(characters[index] ?? '')) {
        output += digits[characters[index] as keyof typeof digits] ?? '';
        index += 1;
      }
      continue;
    }
    output += punctuation[character] ?? character;
    index += 1;
  }
  return output;
}

const isSixDot = (value: string): boolean => { const point = value.codePointAt(0) ?? 0; return Array.from(value).length === 1 && point >= 0x2800 && point <= 0x283f; };
const isWordCell = (value: string): boolean => Boolean(lettersByCell[value] || contractionsByCell[value] || lowerByCell[value]);
function hasWordCell(values: readonly string[], from: number, step: -1|1): boolean {
  for (let index = from + step; index >= 0 && index < values.length; index += step) {
    const value = values[index] ?? '';
    if (/^\s$/u.test(value) || !isSixDot(value)) return false;
    if (isWordCell(value)) return true;
  }
  return false;
}
const appendCase = (text: string, next: boolean, word: boolean): string => word ? text.toUpperCase() : next ? text.slice(0,1).toUpperCase()+text.slice(1) : text;

export function decodeBraille(input: string): string {
  const values = Array.from(input);
  let output = '';
  let numeric = false, gradeOne = false, capitalizeNext = false, capitalizeWord = false;
  const reset = (): void => { numeric=false; gradeOne=false; capitalizeNext=false; capitalizeWord=false; };
  const append = (text: string): void => { output += appendCase(text,capitalizeNext,capitalizeWord); capitalizeNext=false; };
  for (let index = 0; index < values.length;) {
    const cell = values[index] ?? '';
    const pair = cell + (values[index+1] ?? '');
    if (punctuationByPair[pair]) { output += punctuationByPair[pair]; reset(); index += 2; continue; }
    if (cell === NUMBER) { reset(); numeric=true; index+=1; continue; }
    if (cell === GRADE_ONE) { numeric=false; gradeOne=true; index+=1; continue; }
    if (cell === CAPITAL) {
      if (values[index+1] === CAPITAL) { capitalizeWord=true; capitalizeNext=false; index+=2; }
      else { capitalizeNext=true; index+=1; }
      continue;
    }
    if (numeric && digitsByCell[cell]) { output += digitsByCell[cell]; index+=1; continue; }
    numeric=false;
    if (gradeOne && lettersByCell[cell]) { append(lettersByCell[cell]); gradeOne=false; index+=1; continue; }
    if (contractionsByCell[cell]) { append(contractionsByCell[cell]); gradeOne=false; index+=1; continue; }
    // Only word cells need the decision, so punctuation runs are not rescanned for every cell.
    const standalone = isWordCell(cell) && !hasWordCell(values,index,-1) && !hasWordCell(values,index,1);
    if (standalone && lowerByCell[cell]) { append(lowerByCell[cell]); gradeOne=false; index+=1; continue; }
    if (!standalone && (cell === '⠢' || cell === '⠔')) { append(cell === '⠢' ? 'en' : 'in'); index+=1; continue; }
    const ambiguous = cell === '⠆' ? ';' : cell === '⠦' ? '?' : cell === '⠶' ? '"' : '';
    if (!standalone && ambiguous) { output += ambiguous; reset(); index+=1; continue; }
    if (lettersByCell[cell]) { append(standalone && wordsignsByCell[cell] ? wordsignsByCell[cell] : lettersByCell[cell]); gradeOne=false; index+=1; continue; }
    if (unambiguous[cell]) { output += unambiguous[cell]; reset(); index+=1; continue; }
    output += cell; reset(); index+=1;
  }
  return output;
}
