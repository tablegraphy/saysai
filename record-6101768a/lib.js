// 기록 앱의 순수 로직. 화면·서버와 상관없이 node 로 시험한다.
const TZ = 'Asia/Seoul';

export const KINDS = {
  note: { label: '기록' },
  bookmark: { label: '북마크' },
  work: { label: '일' },
};

const blank = (s) => !s || /^\s*$/.test(s);

export function validateEntry(kind, body, source) {
  if (blank(body)) return { ok: false, error: 'body_required' };
  if (kind === 'bookmark' && blank(source)) return { ok: false, error: 'source_required' };
  return { ok: true };
}

export function formatKST(iso) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

// 화면 위쪽에 적는 오늘 날짜. 예: 12월 2일 수요일
export function formatDayKST(iso) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'numeric', day: 'numeric', weekday: 'long' })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.month}월 ${p.day}일 ${p.weekday}`;
}

const kstDate = (iso) => formatKST(iso).slice(0, 10);
const isMondayKST = (iso) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date(iso)) === 'Mon';
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

// 월요일이거나 마지막으로 옮긴 지 7일이 넘으면 묻는다. 오늘 이미 옮겼거나 오늘 [다음에]를 눌렀으면 묻지 않는다.
export function shouldAskExport({ now, lastExport, snoozedOn, entryCount }) {
  if (!(entryCount > 0)) return false;
  const today = kstDate(now);
  if (snoozedOn === today) return false;
  if (lastExport && kstDate(lastExport) === today) return false;
  if (isMondayKST(now)) return true;
  if (!lastExport) return true;
  return daysBetween(kstDate(lastExport), today) > 7;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const multiline = (s) => esc(s).replace(/\r\n|\r|\n/g, '<br>');

// 종류별 통 문서(구글 문서로 변환될 HTML). 휴지통 행은 빼고 최신이 위.
export function buildExportHtml(label, rows, now) {
  const live = rows
    .filter((r) => !r.trashed_at)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const items = live.map((r) =>
    `<p><b>${esc(formatKST(r.created_at))}</b></p>\n<p>${multiline(r.body)}</p>\n` +
    (r.source ? `<p>— ${multiline(r.source)}</p>\n` : '') + '<hr>',
  ).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(label)}</title></head><body>\n` +
    `<h1>${esc(label)}</h1>\n<p>${esc(formatKST(now))} 기준 ${live.length}건</p>\n${items}\n</body></html>`;
}

// 쓴 날짜와 고친 날짜가 1초 넘게 벌어졌을 때만 '고침'으로 본다(새 글은 두 값이 마이크로초 단위로 어긋날 수 있다).
export function isEdited(row) {
  if (!row || !row.created_at || !row.updated_at) return false;
  return Date.parse(row.updated_at) - Date.parse(row.created_at) > 1000;
}

// 저장이 끝났을 때 입력 칸에 남길 내용. 보낸 글과 같을 때만 비우고, 저장 중에 더 쓴 글은 그대로 둔다.
export function draftAfterSave(current, sent) {
  return current.b === sent.b && current.s === sent.s ? { b: '', s: '' } : current;
}

// fetchPage(before, size) 를 이어 불러 전부 모은다. 서버가 한 번에 주는 양에 한도가 있어도 빠지지 않게 한다.
export async function collectPages(fetchPage, size) {
  const all = [];
  let before = null;
  for (let i = 0; i < 500; i++) {
    const page = await fetchPage(before, size);
    all.push(...page);
    if (page.length < size) break;
    before = page[page.length - 1].created_at;
  }
  return all;
}

// 정해진 시간 안에 끝나지 않으면 error 로 실패한다.
export function withTimeout(promise, ms, error) {
  let t;
  const timer = new Promise((_, reject) => { t = setTimeout(() => reject(error), ms); });
  return Promise.race([promise, timer]).finally(() => clearTimeout(t));
}

// 한글 조합 중에 누른 Enter 인지(저장 신호로 쓰면 안 된다)
export function isImeEnter(e) {
  return e.isComposing === true || e.keyCode === 229;
}
