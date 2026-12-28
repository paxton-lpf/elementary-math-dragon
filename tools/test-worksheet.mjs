// 打印练习卷：填空位置、混合难度文案、薄弱/章节组卷去重。
// 用法：node tools/test-worksheet.mjs
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { buildIndex } from '../js/knowledge.js';
import { canGenerate } from '../js/topic-gen.js';

globalThis.window = {
  speechSynthesis: { getVoices: () => [], cancel() {}, speak() {}, onvoiceschanged: null },
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
globalThis.document = {
  addEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, appendChild() {}, style: {}, dataset: {} }),
  body: { appendChild() {}, classList: { add() {}, remove() {} } },
  dispatchEvent() {},
};
globalThis.localStorage = { getItem: () => null, setItem() {} };

const {
  assemblePrintQuestions, formatWorksheetStem, isWideWorksheetItem, mixScopeLabel,
  questionPrintKey, shortfallNotice, worksheetGridColumns,
} = await import('../js/worksheet.js');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data', 'knowledge');
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const index = buildIndex({
  meta: read('meta.json'),
  topics: read('topics.json'),
  edges: read('edges.json'),
  questions: read('questions.json'),
});

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);
const visible = (html) => html.replace(/<span class="ws-blank ws-blank-inline"[^>]*><\/span>/g, '____');

const left = formatWorksheetStem({ op: 'eq', form: 'x+a', a: 5, b: 12 });
check('未知数在左：____ + 5 = 12', visible(left.html) === '____ + 5 = 12' && !left.trailingBlank, visible(left.html));

const mid = formatWorksheetStem({ op: 'eq', form: 'a×x', a: 8, b: 56 });
check('未知数在中：8 × ____ = 56', visible(mid.html) === '8 × ____ = 56' && !mid.trailingBlank, visible(mid.html));

const right = formatWorksheetStem({ op: 'eq', form: 'x÷a', a: 7, b: 8 });
check('未知数在左的除法：____ ÷ 7 = 8', visible(right.html) === '____ ÷ 7 = 8' && !right.trailingBlank, visible(right.html));

const subLeft = formatWorksheetStem({ op: 'eq', form: 'x-a', a: 4, b: 9 });
check('未知数在左的减法：____ − 4 = 9', visible(subLeft.html) === '____ − 4 = 9' && !subLeft.trailingBlank, visible(subLeft.html));

const oral = formatWorksheetStem({ a: 3, b: 5, op: '+' });
check('常规求和在等号后留空', oral.html === '3 + 5 =' && oral.trailingBlank, oral.html);

const chain = formatWorksheetStem({ prompt: '3 + 4 + 5 = ？' });
check('算式末尾问号改成填空线', visible(chain.html) === '3 + 4 + 5 = ____' && !chain.trailingBlank, visible(chain.html));

const boxLeft = formatWorksheetStem({ prompt: '□＋250＝600，□是多少？' });
check('题干方框留在原位', visible(boxLeft.html).startsWith('____＋250＝600') && !boxLeft.trailingBlank, visible(boxLeft.html));

const boxMid = formatWorksheetStem({ prompt: '9＋□＝15，□ 里应填几？' });
check('中间方框留在原位', visible(boxMid.html).includes('9＋____＝15') && !boxMid.trailingBlank, visible(boxMid.html));

const word = formatWorksheetStem({ prompt: '按形状把扣子分开，先要确定什么？' });
check('文字题仍在题后作答', word.trailingBlank && !word.html.includes('ws-blank'), word.html);

check('混合难度文案含混合且不含加法', mixScopeLabel(2, '上') === '二年级上册混合' && !mixScopeLabel(2, '上').includes('加法'));
check('一年级下册混合文案', mixScopeLabel(1, '下') === '一年级下册混合');
check('题量不足提示', shortfallNotice(8, 20) === '当前范围共有 8 道不重复题，已全部列出。');
check('题量足够不提示', shortfallNotice(20, 20) === '');

function uniqueKeys(questions) {
  return new Set(questions.map(questionPrintKey));
}

const classify = index.byId.get('cnm_p037');
const layer = index.byId.get('cnm_p261');
check('分类题不能参数化出题', !canGenerate('cnm_p037') && !canGenerate('cnm_p261'));

const weakOne = assemblePrintQuestions([classify], index, { mastery: { cnm_p037: { seen: [], correct: 1, wrong: 2 } } }, 20);
check('只学 1 个薄弱知识点时 0 重复', uniqueKeys(weakOne.questions).size === weakOne.questions.length, String(weakOne.questions.length));
check('只学 1 个薄弱知识点时不超过静态题量', weakOne.questions.length === 4 && weakOne.short, String(weakOne.questions.length));

const weakTwo = assemblePrintQuestions([classify, layer], index, { mastery: {} }, 20);
check('只学 2 个知识点时 0 重复', uniqueKeys(weakTwo.questions).size === weakTwo.questions.length, String(weakTwo.questions.length));
check('分类章节静态题全部列出且不凑重复', weakTwo.questions.length === 8 && weakTwo.short, String(weakTwo.questions.length));

const chapter = index.chaptersOf(2, '上').find(g => g.chapter.includes('分类与整理'));
const chapterSheet = assemblePrintQuestions(chapter.topics, index, { mastery: {} }, 20);
check('按章节小章节 0 重复', uniqueKeys(chapterSheet.questions).size === chapterSheet.questions.length);
check('按章节小章节宁可少题', chapterSheet.questions.length === 8 && chapterSheet.short, String(chapterSheet.questions.length));

const oralTopic = index.byId.get('cnm_p039');
const oralSheet = assemblePrintQuestions([oralTopic], index, { mastery: {} }, 20);
check('可生成变式的知识点能补足且 0 重复', oralSheet.questions.length === 20 && uniqueKeys(oralSheet.questions).size === 20, String(oralSheet.questions.length));

const keys = chapterSheet.questions.map(q => q.prompt || questionPrintKey(q));
check('分类卷题面互不相同', new Set(keys).size === keys.length);

check('10/20 题两列', worksheetGridColumns(10) === 2 && worksheetGridColumns(20) === 2);
check('30/50 题三列', worksheetGridColumns(30) === 3 && worksheetGridColumns(50) === 3);
check('口算题不跨列', !isWideWorksheetItem({ a: 3, b: 5, op: '+' }));
check('连加算式不跨列', !isWideWorksheetItem({ prompt: '3 + 4 + 5 = ？', op: '+', a: 3, b: 4 }));
check('混合运算不跨列', !isWideWorksheetItem({ prompt: '8 × 6 + 3 × 4 = ？', op: '×' }));
check('方程填空不跨列', !isWideWorksheetItem({ prompt: '□＋250＝600，□是多少？' }));
check('文字应用题跨列', isWideWorksheetItem({ prompt: '按形状把扣子分开，先要确定什么？' }));
check('带图题跨列', isWideWorksheetItem({ prompt: '看图填空', figure: '<svg></svg>' }));

const css = readFileSync(join(root, 'css', 'style.css'), 'utf8');
check('填空线固定短宽', /--ws-blank-width:\s*2\.6em/.test(css) && /\.ws-blank[\s\S]*?flex-grow:\s*0/.test(css) && !/\.ws-blank \{[^}]*flex:\s*1/.test(css));
check('整卷不再因 wrap 退回单列', !/\.ws-grid\.wrap\s*\{[^}]*grid-template-columns:\s*1fr/.test(css));
check('长题跨列样式', /\.ws-q\.span\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/.test(css));
check('打印样式保持多列', /@media print[\s\S]*grid-template-columns:\s*repeat\(3/.test(css));
check('打印页边距和行距加大', /--ws-print-paper-pad:\s*8mm 12mm/.test(css) && /--ws-print-row-gap:\s*16px/.test(css) && /@page \{[^}]*margin:\s*var\(--ws-print-page-margin\)/.test(css));

console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(failed ? `FAILED ${failed}` : `ALL ${results.length} PASSED`);
process.exit(failed ? 1 : 0);
