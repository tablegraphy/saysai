/* 화면과 시험이 함께 쓰는 계산. 권한의 최종 판단은 서버가 하고, 여기 값은 버튼을 보일지 정한다. */
(function () {
  'use strict';
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const DAYS = [['23', '2027-01-23'], ['24', '2027-01-24']];
  const TIMES = [['1', '13~15시'], ['2', '16~18시'], ['3', '19~21시']];
  const SLOTS = TIMES.flatMap(([t, time]) => DAYS.map(([d, date]) => ({ id: d + '-' + t, date, time, row: +t })));

  const utc = s => new Date(s + 'T00:00:00Z');
  const iso = d => d.toISOString().slice(0, 10);
  const md = s => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10));
  const mdw = s => md(s) + '(' + DOW[utc(s).getUTCDay()] + ')';

  function monthGrid(ym) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1, 1));
    d.setUTCDate(1 - d.getUTCDay());
    const end = new Date(Date.UTC(y, m, 0));
    const out = [];
    while (d <= end || out.length % 7) { out.push(iso(d)); d.setUTCDate(d.getUTCDate() + 1); }
    return out;
  }
  const eventsOn = (events, date) => events.filter(e => e.date_start <= date && date <= (e.date_end || e.date_start));
  const order = (a, b) => a.date_start.localeCompare(b.date_start) || (a.time_start || '').localeCompare(b.time_start || '');
  const upcoming = events => events.filter(e => e.status !== 'done').sort(order);
  const finished = events => events.filter(e => e.status === 'done').sort(order);
  const isOverdue = (e, today) => e.status !== 'done' && (e.date_end || e.date_start) < today;

  const canEditEvent = (me, e) => !!me && (e.created_by === me.name || (e.who || []).includes(me.name));
  const canDeleteEvent = (me, e) => !!me && e.created_by === me.name;
  const canPlace = me => !!me && !!me.is_admin;                    // 시간표 배치는 운영자만
  const canBook = (me, owner) => !!me && (me.is_admin || me.name === owner);
  const ownItems = (items, owner) => items.filter(i => i.owner === owner && i.kind !== 'bring');   // 우리가 챙기는 것
  const bringItems = (items, owner) => items.filter(i => i.owner === owner && i.kind === 'bring'); // 참가자가 챙겨 올 것
  const itemProgress = (items, owner) => {
    const mine = ownItems(items, owner);
    return { ready: mine.filter(i => i.status === 'own' || i.status === 'bought').length, total: mine.length };
  };
  const byName = (list, key) => list.slice().sort((a, b) => a[key].localeCompare(b[key], 'ko'));   // 이름 가나다순
  const isHard = (p, slot) => (p.hard_slots || []).includes(slot);
  const choice = (p, slot) => (p.wish_slots || []).includes(slot) ? 'wish' : isHard(p, slot) ? 'hard' : '';
  const rank = { wish: 0, '': 1, hard: 2 };
  const wishOrder = (list, slot) => list.slice().sort((a, b) => rank[choice(a, slot)] - rank[choice(b, slot)]);
  const prefNames = (list, slot) => ({ wish: list.filter(p => choice(p, slot) === 'wish').map(p => p.owner), hard: list.filter(p => choice(p, slot) === 'hard').map(p => p.owner) });
  const slotLabel = id => { const s = SLOTS.find(x => x.id === id); return s ? mdw(s.date) + ' ' + s.time : ''; };
  function when(e) {
    let s = mdw(e.date_start);
    if (e.date_end && e.date_end !== e.date_start) s += '~' + mdw(e.date_end);
    if (e.time_start) s += ' ' + e.time_start + (e.time_end ? '~' + e.time_end : '');
    return s;
  }
  globalThis.SGR = { DOW, DAYS, TIMES, SLOTS, md, mdw, monthGrid, eventsOn, upcoming, finished, isOverdue,
    canEditEvent, canDeleteEvent, canPlace, canBook, ownItems, bringItems, itemProgress, byName, isHard, choice, wishOrder, prefNames, slotLabel, when };
})();
