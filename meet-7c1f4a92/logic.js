// 서버와 화면이 같이 쓰는 순수 함수. 외부 의존 없음.
const LINE = /(만남|참석자)\s*:\s*/;
const SEP = /(<br\s*\/?>|\n)/i;
const strip = s => s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
const split = s => s.split(',').map(x => x.trim()).filter(Boolean);
const isHtml = s => /<[a-z][^>]*>/i.test(s);

// 설명 칸 → {people, bare}. bare = 설명 전체가 아는 이름 나열뿐(11~12월에 적은 방식)
export function parseDesc(desc, known = new Set()) {
  const text = desc || '';
  for (const part of text.split(SEP)) {
    const plain = strip(part);
    const m = plain.match(LINE);
    if (m && m.index === 0) return { people: split(plain.slice(m[0].length)), bare: false };
  }
  const names = split(strip(text));
  if (names.length && !/\n|<br/i.test(text.trim()) && names.every(n => known.has(n))) return { people: names, bare: true };
  return { people: [], bare: false };
}

// 다른 글은 그대로 두고 '만남:' 줄만 붙이거나 바꾼다
export function writeDesc(desc, people, known = new Set()) {
  const text = desc || '';
  const html = isHtml(text);
  const esc = s => html ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : s;
  const line = people.length ? '만남: ' + people.map(esc).join(', ') : '';
  const parts = text.split(SEP);                       // [줄, 구분, 줄, ...]
  const at = parts.findIndex((p, i) => i % 2 === 0 && strip(p).search(LINE) === 0);
  if (at >= 0) {
    if (line) parts[at] = parts[at].replace(/(만남|참석자)\s*:[^<]*/, () => line);
    else parts.splice(at ? at - 1 : 0, 2);
    return parts.join('');
  }
  if (parseDesc(text, known).bare) return line;
  if (!line) return text;
  if (!text.trim()) return line;
  return text + (html ? '<br>' : '\n') + line;
}

export function normalizeEvent(g, calendarId) {
  const allDay = !!g.start?.date;
  return {
    key: calendarId + '|' + g.id, calendarId, eventId: g.id,
    title: (g.summary || '(제목 없음)').trim(),
    start: allDay ? g.start.date : g.start.dateTime,
    end: allDay ? g.end.date : g.end.dateTime,
    allDay, location: (g.location || '').trim(), description: g.description || '',
  };
}

export const kstDay = now => new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);

// 여러 날 일정(종일 이틀 이상, 또는 24시간 이상)은 날짜마다 한 건. 키 뒤에 '@날짜' 를 붙인다
export function splitDays(ev) {
  if (!ev.allDay && Date.parse(ev.end) - Date.parse(ev.start) < 86400e3) return [ev];
  const first = ev.allDay ? ev.start : kstDay(new Date(ev.start));
  const last = kstDay(new Date(Date.parse(ev.end) - (ev.allDay ? 86400e3 : 1)));
  if (first >= last) return [ev];
  const next = d => new Date(Date.parse(d + 'T00:00:00Z') + 86400e3).toISOString().slice(0, 10);
  const out = [];
  for (let day = first; day <= last; day = next(day)) out.push({ ...ev, key: ev.key + '@' + day, start: day, end: next(day), allDay: true, split: true });
  return out;
}

// 종일 일정의 end 는 마지막 날의 다음 날
export const hasEnded = (ev, now) => ev.allDay ? kstDay(now) >= ev.end : Date.parse(ev.end) <= now.getTime();

export const isPushable = ev => !ev.allDay && !ev.title.includes('[대관]');

export function prefill(ev, records, rosters, known = new Set()) {
  const last = records.filter(r => r.title === ev.title && !r.skipped)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
  const fromDesc = parseDesc(ev.description, known).people;
  const roster = rosters.find(r => ev.title.includes(r.pattern) && (!r.calendar_id || r.calendar_id === ev.calendarId));
  return {
    place: ev.location || last?.place || '',
    people: fromDesc.length ? fromDesc : roster ? [...roster.names] : [...(last?.people || [])],
  };
}

// ---------- 시트 기록·통계 ----------
export const STATS_START = '2025-11-01';   // 사이시옷 공간을 만든 달
const SHEET_FROM = '2025-11-01', SHEET_TO = '2026-12-09';   // 시트를 옮겨 온 기간. 이 안의 모임 목록은 시트가 기준
const norm = t => t.replace(/\s+/g, ' ').trim().replace(/^BDC /, '');   // BDC 캘린더의 일정 제목에는 'BDC' 가 없다
const dayOf = start => kstDay(new Date(start));
// 시트 줄(row)과 기록·일정이 같은 모임인가. 시트는 'A / B' 로 합쳐 적은 줄이 있다
const covers = (row, x) => row.start === dayOf(x.start) && [row.title, ...row.title.split(' / ')].map(norm).includes(norm(x.title));

export function sheetEvent(row) {
  const end = new Date(Date.parse(row.start + 'T00:00:00Z') + 86400e3).toISOString().slice(0, 10);
  return { key: `sheet|${row.start}|${row.title}`, calendarId: 'sheet', eventId: '', title: row.title, start: row.start, end, allDay: true, location: row.place, description: '' };
}

export function pendingItems(events, history, records) {
  const done = new Set(records.map(r => r.key));
  const blank = history.filter(h => !h.people.length && !records.some(r => covers(h, r)));
  const out = [];
  for (const ev of events) {
    if (done.has(ev.key)) continue;
    const day = dayOf(ev.start);
    if (day >= SHEET_FROM && day <= SHEET_TO) {
      const at = blank.findIndex(h => covers(h, ev));
      if (at < 0) continue;              // 시트에 이미 적었거나 모임이 아닌 일정
      blank.splice(at, 1);
    }
    out.push(ev);
  }
  return [...out, ...blank.map(sheetEvent)];   // 캘린더에서 못 찾은 빈 줄도 적을 수 있게
}

const rank = list => [...list.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map())]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
function tally(rows) {
  const names = rows.flatMap(r => [...new Set(r.people)]);   // 연인원 = 모임마다 한 명씩
  const people = rank(names);
  return { meetings: rows.length, peopleCount: people.length, visits: names.length, people };
}

// 장소가 온라인이면 비대면 만남
const isOnline = r => /온라인|비대면|^줌|^zoom/i.test((r.place || '').trim());

export function summarize(records, history, from, to, withOnline = true) {
  const all = [...records.filter(r => !r.skipped), ...history.filter(h => !records.some(r => covers(h, r)))]
    // 만난 사람이 빈 것(만남 없는 일정, 이름 모르는 손님)은 세지 않는다
    .filter(r => { const d = dayOf(r.start); return r.people.length && d >= from && d >= STATS_START && d <= to; });
  const { people: _, ...online } = tally(all.filter(isOnline));
  const rows = withOnline ? all : all.filter(r => !isOnline(r));
  const places = rank(rows.map(r => r.place).filter(Boolean)).map(([name]) => ({ name, ...tally(rows.filter(r => r.place === name)) }));
  // 이름을 눌렀을 때 보여 줄 만남 목록: 사람 → [날짜, 일정, 장소], 최근 것부터
  const meetingsOf = {};
  for (const r of [...rows].sort((a, b) => dayOf(b.start).localeCompare(dayOf(a.start))))
    for (const n of new Set(r.people)) (meetingsOf[n] ??= []).push([dayOf(r.start), r.title, r.place || '']);
  return { ...tally(rows), online, places, meetingsOf, titles: rank(rows.map(r => r.title)) };
}
