'use strict';
// 화면 코드에는 글이 하나도 없다. 모든 내용은 로그인한 뒤 gift_* 함수로 받아 온다.
const CFG = { url:'https://zoyufmawgmjzltykhbdl.supabase.co', key:'sb_publishable_0Blcnfa2_UnzeZ2zNx6K6g_MD2sODTc' };
// 기록 앱과 같은 주소(github.io) 아래라 로그인을 같이 쓴다. 기록 앱이 로그인돼 있으면 바로 열린다.
const sb = window.supabase.createClient(CFG.url, CFG.key, { auth:{ persistSession:true, autoRefreshToken:true, storageKey:'rec-auth' } });

const KINDS = {
  worry:     { name:'고민', status:[['thinking','고민 중'],['decided','정해짐'],['hold','보류']] },
  memo:      { name:'생각' },
  minutes:   { name:'회의록', date:'날짜', meta:[['type','누구와',['클로드와','사람 만남','혼자']],['with','함께한 사람'],['place','장소']], hint:'나눈 이야기와 정한 것' },
  essay:     { name:'에세이', date:'날짜', status:[['idea','글감'],['draft','쓰는 중'],['published','올림']], meta:[['channel','올린 곳'],['link','올린 주소']], hint:'그날 있었던 일부터' },
  podcast:   { name:'팟캐스트', date:'날짜', status:[['idea','아이디어'],['planned','섭외·기획'],['recorded','녹음함'],['published','공개']], meta:[['guest','이야기 나눌 사람'],['link','공개 주소'],['audio','녹음 파일 위치']], hint:'나누고 싶은 이야기, 순서, 들은 말' },
  interview: { name:'인터뷰', date:'날짜', status:[['want','만나고 싶음'],['contacted','연락함'],['done','만남'],['published','소개함']], meta:[['who','사람'],['brand','브랜드·가게'],['link','관련 주소']], hint:'물어볼 것\n\n들은 이야기' },
  ref:       { name:'참고', meta:[['link','주소']] },
  log:       { name:'한 일', date:'날짜' },
  step:      { name:'걸어온 길' },
  doc:       { name:'한 줄' },
  slide:     { name:'발표 장표', meta:[['layout','모양',[['cover','표지'],['text','글'],['steps','순서'],['cols','세 칸']]]], hint:'순서 모양은 한 줄에 하나, 세 칸 모양은 빈 줄로 나눠요' },
};
const MENU = [['home','현황'],['desk','고민 책상','worry'],['minutes','회의록','minutes'],['essay','에세이','essay'],['podcast','팟캐스트','podcast'],['interview','인터뷰','interview'],['ref','참고','ref'],null,['slides','소개 발표']];
const FIELDS = ['id','kind','title','body','status','day','meta','parent_id','ord'];

const $ = (id) => document.getElementById(id);
let ITEMS = new Map();   // id → 항목
let SEL = null;          // 고민 책상에서 고른 것: 고민 id 또는 'loose'
let FILTER = '전체';

/* ── 작은 도구 ── */
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs || {})){
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}
const bow = () => { const s = document.createElementNS('http://www.w3.org/2000/svg','svg'); s.setAttribute('viewBox','0 0 120 90'); s.setAttribute('class','knot');
  const u = document.createElementNS('http://www.w3.org/2000/svg','use'); u.setAttribute('href','#bow'); s.append(u); return s; };
const pad = (n) => String(n).padStart(2,'0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const md = (day) => day ? `${+day.slice(5,7)}월 ${+day.slice(8,10)}일` : '';
const dayLabel = (day) => !day ? '' : day.slice(0,4) === today().slice(0,4) ? md(day) : `${day.slice(2,4)}. ${+day.slice(5,7)}. ${+day.slice(8,10)}.`;
const first = (s) => (s || '').split('\n').map(x => x.trim()).find(Boolean) || '';
const nameOf = (it) => it.title.trim() || first(it.body).slice(0,40) || '(빈 글)';
const excerpt = (it) => { if (!it.title.trim()) return ''; const line = it.body.split('\n').find(x => x.startsWith('- ')); return line ? line.slice(2) : first(it.body); };
const statusLabel = (it) => (KINDS[it.kind].status || []).find(s => s[0] === it.status)?.[1] || '';
const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : null;
const live = (kind) => [...ITEMS.values()].filter(i => i.kind === kind && !i.trashed_at);
const byOrd = (a,b) => a.ord - b.ord || (a.created_at || '').localeCompare(b.created_at || '');
const byDay = (a,b) => (b.day || '').localeCompare(a.day || '') || byOrd(b,a);
function toast(msg){ const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, 2600); }
function grow(ta){ ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }
function area(attrs){ const ta = h('textarea', attrs); ta.addEventListener('input', () => grow(ta)); requestAnimationFrame(() => grow(ta)); return ta; }
function ask(text, yes = '지우기'){
  return new Promise((res) => {
    const d = $('ask'); $('askText').textContent = text; $('askYes').textContent = yes;
    const done = (v) => { d.close(); $('askYes').onclick = $('askNo').onclick = d.oncancel = null; res(v); };
    $('askYes').onclick = () => done(true); $('askNo').onclick = () => done(false); d.oncancel = () => done(false);
    d.setAttribute('tabindex','-1'); d.showModal(); d.focus();   // 버튼에 파란 테두리가 먼저 뜨지 않게
  });
}

/* ── 서버 ── */
async function rpc(fn, args){ const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; }
async function load(){
  const rows = await rpc('gift_all');
  const next = new Map(rows.map(r => [r.id, r]));
  for (const it of ITEMS.values()) if (it._dirty || it._busy) next.set(it.id, it);
  ITEMS = next;
}

/* ── 자동 저장 ── */
const DRAFTS = 'gift-drafts';
const drafts = () => { try { return JSON.parse(localStorage.getItem(DRAFTS)) || {}; } catch { return {}; } };
function keepDraft(it){ try { const d = drafts(); d[it.id] = payload(it); localStorage.setItem(DRAFTS, JSON.stringify(d)); } catch {} }
function dropDraft(id){ try { const d = drafts(); delete d[id]; localStorage.setItem(DRAFTS, JSON.stringify(d)); } catch {} }
function payload(it){ const p = {}; for (const k of FIELDS) p[k] = it[k] ?? null; p.base = it.updated_at || null; return p; }
function create(kind, extra){
  const it = { id:crypto.randomUUID(), kind, title:'', body:'', status:KINDS[kind].status?.[0][0] || null, day:today(), meta:{}, parent_id:null, ord:0, ...extra };
  if (['slide','step'].includes(kind)) it.ord = Math.max(-1, ...live(kind).map(x => x.ord)) + 1;
  return it;
}
function setState(text){ document.querySelectorAll('.state').forEach(e => e.textContent = text); }
function touch(it){
  it._dirty = true;
  if (!it.updated_at && (it.title.trim() || it.body.trim())) ITEMS.set(it.id, it);
  keepDraft(it); setState('저장 중');
  clearTimeout(it._timer); it._timer = setTimeout(() => flush(it), 700);
}
async function flush(it){
  clearTimeout(it._timer);
  if (it._busy) return it._busy;
  if (!it._dirty || it._conflict) return;
  if (!it.updated_at && !it.title.trim() && !it.body.trim()){ it._dirty = false; dropDraft(it.id); setState(''); return; }
  it._busy = (async () => {
    try {
      while (it._dirty){
        it._dirty = false;
        const r = await rpc('gift_save', { p:payload(it) });
        if (r.conflict){ it._dirty = true; it._conflict = r.item; setState('저장 멈춤'); showConflict(it); return; }
        it.updated_at = r.item.updated_at; it.created_at = r.item.created_at; ITEMS.set(it.id, it);
        if (it._dirty) keepDraft(it);
      }
      dropDraft(it.id); setState('저장됨'); counts();
    } catch {
      it._dirty = true; setState('저장 못 함. 다시 시도할게요');
      it._timer = setTimeout(() => flush(it), 5000);
    }
  })();
  await it._busy; it._busy = null;
}
async function showConflict(it){
  const server = it._conflict;
  openSheet(it);
  $('sheet').querySelector('.body').prepend(h('div', { class:'conflict' },
    h('p', {}, '다른 기기에서 먼저 바뀐 글이에요. 어느 쪽을 남길까요?'),
    h('div', { class:'row' },
      h('button', { class:'btn', onclick:() => { it.updated_at = server.updated_at; it._conflict = null; touch(it); openSheet(it); } }, '지금 화면 것으로 저장'),
      h('button', { class:'btn', onclick:() => { clearTimeout(it._timer); ITEMS.set(server.id, server); dropDraft(it.id); openSheet(server); render(); } }, '다른 기기 것 불러오기')),
    h('div', { class:'old' }, (server.title ? server.title + '\n\n' : '') + server.body)));
}
async function recover(){
  // 저장 못 하고 닫힌 글을 되살린다. 그사이 서버 글이 바뀌었으면 새 글로 따로 남긴다.
  for (const [id, p] of Object.entries(drafts())){
    try {
      let r = await rpc('gift_save', { p });
      if (r.conflict) r = await rpc('gift_save', { p:{ ...p, id:crypto.randomUUID(), base:null, title:(p.title || '') + ' (다시 살린 글)' } });
      dropDraft(id);
    } catch {}
  }
}
const pending = () => [...ITEMS.values()].some(i => i._dirty || i._busy);
async function trash(it, on = true){
  clearTimeout(it._timer);
  if (it._busy) await it._busy;
  if (it.updated_at){ try { await rpc('gift_trash', { p_id:it.id, p_on:on }); } catch { toast('지우지 못했어요. 다시 해 보세요.'); return false; } }
  it._dirty = false; dropDraft(it.id);
  if (!it.updated_at) ITEMS.delete(it.id); else it.trashed_at = on ? new Date().toISOString() : null;
  return true;
}

/* ── 편집 창 ── */
let OPEN = null;
function closeSheet(){ if (OPEN) flush(OPEN); OPEN = null; $('sheet').hidden = true; $('sheet').replaceChildren(); render(); }
function openSheet(it){
  if (OPEN && OPEN !== it) flush(OPEN);
  OPEN = it;
  const k = KINDS[it.kind], sheet = $('sheet');
  const set = (key, value) => { it[key] = value; touch(it); };
  const setMeta = (key, value) => { it.meta = { ...it.meta, [key]:value }; touch(it); };
  const field = (label, control) => h('label', { class:'field' }, h('span', {}, label), control);
  const parts = [];
  parts.push(h('input', { class:'t', value:it.title, placeholder:it.kind === 'slide' ? '큰 글씨' : '제목 (비우면 첫 줄)', 'aria-label':'제목', oninput:(e) => set('title', e.target.value) }));
  if (k.status){
    const seg = h('div', { class:'seg' }, k.status.map(([v,l]) => h('button', { type:'button', 'aria-pressed':String(it.status === v),
      onclick:(e) => { set('status', v); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, l)));
    parts.push(seg);
  }
  if (k.date) parts.push(field(k.date, h('input', { type:'date', value:it.day || '', onchange:(e) => set('day', e.target.value || null) })));
  for (const [key, label, opts] of k.meta || []){
    const value = it.meta[key] || '';
    if (opts){
      parts.push(field(label, h('select', { onchange:(e) => setMeta(key, e.target.value) },
        opts.map(o => { const [v,l] = Array.isArray(o) ? o : [o,o]; return h('option', { value:v, selected:v === value }, l); }))));
    } else {
      const input = h('input', { value, type:key === 'link' ? 'url' : 'text', oninput:(e) => setMeta(key, e.target.value) });
      if (key === 'link'){
        const a = h('a', { target:'_blank', rel:'noopener noreferrer', class:'small' }, '열기');
        const sync = () => { const u = safeUrl(input.value); a.hidden = !u; if (u) a.href = u; };
        input.addEventListener('input', sync); sync();
        parts.push(field(label, h('div', { class:'row' }, input, a)));
      } else parts.push(field(label, input));
    }
  }
  const count = h('span', { class:'state' });
  const countNow = () => { count.textContent = it.kind === 'essay' ? `${[...it.body].length}자` : ''; };
  parts.push(area({ class:'write', value:it.body, placeholder:k.hint || '', 'aria-label':'내용', oninput:(e) => { set('body', e.target.value); countNow(); } }));
  countNow();
  const old = h('div');
  const foot = h('div', { class:'row' }, count,
    it.updated_at && h('button', { class:'btn', onclick:async () => {
      if (old.childElementCount){ old.replaceChildren(); return; }
      try {
        const rows = await rpc('gift_history', { p_id:it.id });
        old.replaceChildren(...(rows.length ? rows.map(r => h('div', { class:'old' }, h('div', { class:'small muted' }, `${new Date(r.saved_at).toLocaleString('ko-KR')}까지의 글`), (r.title ? r.title + '\n\n' : '') + r.body)) : [h('p', { class:'muted small' }, '고치기 전 글이 아직 없어요.')]));
      } catch { toast('불러오지 못했어요.'); }
    } }, '고치기 전 글 보기'));
  parts.push(foot, old);
  if (['slide','step'].includes(it.kind)){
    const move = async (d) => {
      const list = live(it.kind).sort(byOrd), i = list.indexOf(it), j = i + d;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      list.forEach((x, n) => { if (x.ord !== n){ x.ord = n; touch(x); flush(x); } });
      render();
    };
    foot.append(h('button', { class:'btn', onclick:() => move(-1) }, '앞으로 옮기기'), h('button', { class:'btn', onclick:() => move(1) }, '뒤로 옮기기'));
  }
  sheet.replaceChildren(
    h('header', {},
      h('div', { class:'row' }, h('button', { class:'btn', onclick:closeSheet }, '닫기'), h('span', { class:'muted small' }, k.name), h('span', { class:'state', role:'status' })),
      it.kind !== 'doc' && h('button', { class:'btn danger', onclick:async () => {
        if (!(await ask(`「${nameOf(it)}」 휴지통으로 옮길까요?`))) return;
        if (await trash(it)){ OPEN = null; sheet.hidden = true; render(); toast('휴지통으로 옮겼어요.'); }
      } }, '지우기')),
    h('div', { class:'body' }, parts));
  sheet.hidden = false;
}
const addNew = (kind, extra) => { const it = create(kind, extra); if (kind === 'worry') SEL = it.id; openSheet(it); $('sheet').querySelector('.t')?.focus(); };

/* ── 화면들 ── */
const head = (title, ...right) => h('div', { class:'head' }, h('h1', { class:'title' }, title), h('div', { class:'row' }, right));
function row(it, { date = true, meta = '' } = {}){
  return h('li', {}, h('button', { class:'item' + (date ? '' : ' nodate'), onclick:() => openSheet(it) },
    date && h('time', {}, dayLabel(it.day)),
    h('div', {}, h('b', {}, nameOf(it)), excerpt(it) && h('span', { class:'x' }, excerpt(it))),
    h('em', {}, meta)));
}

const VIEWS = {
  home(){
    const doc = live('doc')[0];
    const worries = live('worry').filter(w => w.status === 'thinking').sort(byOrd);
    const logs = live('log').sort(byDay).slice(0,6);
    const essays = live('essay');
    const link = (hash, text) => h('a', { href:'#' + hash }, text);
    let quick = create('memo');
    const quickState = h('span', { class:'state', role:'status' });
    const box = area({ class:'quick', placeholder:'지금 떠오른 생각', 'aria-label':'지금 떠오른 생각', oninput:(e) => { if (!quick.updated_at) quick.day = today(); quick.body = e.target.value; touch(quick); },
      onblur:async () => { if (!quick.body.trim()) return; const done = quick; await flush(done); if (!done._dirty && quick === done && document.activeElement !== box){ quick = create('memo'); box.value = ''; grow(box); quickState.textContent = '고민 책상의 ‘따로 적은 생각’에 남겼어요'; } } });
    return [
      head('현황', h('button', { class:'btn primary', onclick:() => addNew('minutes', { meta:{ type:'클로드와' } }) }, `${md(today())} 회의록 쓰기`)),
      doc && h('button', { class:'oneline', onclick:() => openSheet(doc) }, doc.body),
      h('h2', {}, '생각이 걸어온 길'),
      h('ol', { class:'path' }, live('step').sort(byOrd).map(s => h('li', {}, h('button', { onclick:() => openSheet(s) }, h('b', {}, s.title), h('span', {}, s.body))))),
      h('p', { class:'sum' },
        link('minutes', `회의록 ${live('minutes').length}건`), ', ', link('essay', `올린 에세이 ${essays.filter(e => e.status === 'published').length}편과 글감 ${essays.filter(e => e.status === 'idea').length}개`), ', ',
        link('podcast', `팟캐스트 ${live('podcast').length}편`), ', ', link('interview', `인터뷰 ${live('interview').length}건`), '이 쌓였어요.'),
      h('div', { class:'cols' },
        h('section', {}, h('h2', {}, '지금 붙잡고 있는 고민'),
          h('ul', { class:'list' }, worries.map(w => h('li', {}, h('button', { class:'item nodate', onclick:() => { SEL = w.id; location.hash = 'desk'; } }, h('div', {}, h('span', { class:'dot thinking' }), nameOf(w))))))),
        h('section', {}, h('h2', {}, '최근 한 일'),
          h('ul', { class:'list' }, logs.map(l => row(l))),
          h('button', { class:'btn', onclick:() => addNew('log') }, `${md(today())} 한 일 적기`))),
      box, quickState,
    ];
  },

  desk(){
    const worries = live('worry').sort(byOrd);
    const loose = live('memo').filter(m => !m.parent_id);
    const w = worries.find(x => x.id === SEL);
    const wide = matchMedia('(min-width:761px)').matches;
    const cur = w ? w.id : SEL === 'loose' ? 'loose' : wide ? (worries.find(x => x.status === 'thinking')?.id || 'loose') : null;
    const sel = worries.find(x => x.id === cur);
    if (sel) SEL = cur;   // 상태를 바꿔도 보던 고민에 머문다
    const choose = (id) => { SEL = id; render(); window.scrollTo(0,0); };
    const picks = h('div', { class:'picks' },
      KINDS.worry.status.map(([v,l]) => { const g = worries.filter(x => x.status === v); return g.length > 0 && h('div', { class:'group' }, h('h2', {}, h('span', { class:'dot ' + v }), l),
        g.map(x => h('button', { class:'pick', 'aria-current':x.id === cur, onclick:() => choose(x.id) }, nameOf(x)))); }),
      h('div', { class:'group' }, h('button', { class:'pick', 'aria-current':cur === 'loose', onclick:() => choose('loose') }, `따로 적은 생각 ${loose.length}`)));
    const paper = h('div', { class:'paper' });
    if (cur){
      paper.append(h('button', { class:'btn back', onclick:() => choose(null) }, '고민 목록으로'));
      if (sel){
        const save = (k, v) => { sel[k] = v; touch(sel); };
        const seg = h('div', { class:'seg' }, KINDS.worry.status.map(([v,l]) => h('button', { type:'button', 'aria-pressed':String(sel.status === v), onclick:async () => { save('status', v); await flush(sel); render(); } }, l)));
        paper.append(
          area({ class:'q', rows:1, value:sel.title, 'aria-label':'고민', oninput:(e) => save('title', e.target.value) }),
          area({ class:'ghost', rows:1, value:sel.body, placeholder:'왜 고민인지', 'aria-label':'왜 고민인지', oninput:(e) => save('body', e.target.value) }),
          h('div', { class:'row', style:'margin-top:12px;justify-content:space-between' }, seg,
            h('div', { class:'row' }, h('span', { class:'state', role:'status' }),
              h('button', { class:'btn danger', onclick:async () => { if (await ask(`「${nameOf(sel)}」 고민을 휴지통으로 옮길까요?`) && await trash(sel)){ SEL = null; render(); } } }, '지우기'))));
      } else paper.append(h('h2', {}, '따로 적은 생각'), h('span', { class:'state', role:'status' }));
      const parent = sel ? sel.id : null;
      const thought = (m) => {
        const box = h('div', { class:'thought' },
          h('div', { class:'meta' }, h('span', {}, dayLabel(m.day)),
            h('button', { onclick:async () => { if (await ask('이 생각을 휴지통으로 옮길까요?') && await trash(m)) render(); } }, '지우기')),
          area({ rows:1, value:m.body, 'aria-label':'생각', oninput:(e) => { m.body = e.target.value; touch(m); } }));
        return box;
      };
      paper.append(...live('memo').filter(m => (m.parent_id || null) === parent).sort((a,b) => (a.created_at || '').localeCompare(b.created_at || '')).map(thought));
      let draft = create('memo', { parent_id:parent });
      const composer = area({ class:'composer', placeholder:'생각을 이어 적어요', 'aria-label':'새 생각',
        oninput:(e) => { if (!draft.updated_at) draft.day = today(); draft.body = e.target.value; touch(draft); },
        onblur:async () => {
          if (!draft.body.trim()) return;
          const done = draft; await flush(done);
          if (done._dirty || draft !== done || document.activeElement === composer) return;   // 계속 쓰는 중이면 옮기지 않는다
          composer.before(thought(done));
          draft = create('memo', { parent_id:parent }); composer.value = ''; grow(composer);
        } });
      paper.append(composer);
    }
    return [ head('고민 책상', h('button', { class:'btn primary', onclick:() => addNew('worry') }, '새 고민')), h('div', { class:'desk' + (cur ? ' open' : '') }, picks, paper) ];
  },

  minutes(){
    const kinds = ['전체','클로드와','사람 만남','혼자'];
    const list = live('minutes').filter(m => FILTER === '전체' || m.meta.type === FILTER).sort(byDay);
    return [
      head('회의록', h('button', { class:'btn primary', onclick:() => addNew('minutes', { meta:{ type:FILTER === '전체' ? '사람 만남' : FILTER } }) }, `${md(today())} 회의록 쓰기`)),
      h('div', { class:'seg', style:'margin-bottom:14px' }, kinds.map(k => h('button', { type:'button', 'aria-pressed':String(FILTER === k), onclick:() => { FILTER = k; render(); } }, k))),
      list.length ? h('ul', { class:'list' }, list.map(m => row(m, { meta:m.meta.type || '' }))) : h('div', { class:'empty' }, '이 갈래의 회의록이 아직 없어요.'),
    ];
  },

  essay(){ return board('essay', '새 에세이', '첫 글감을 적어 보세요.'); },
  podcast(){ return board('podcast', '새 에피소드', '아직 녹음한 편이 없어요. 이야기를 나눠 보고 싶은 사람부터 적어 두세요.'); },
  interview(){ return board('interview', '새 인터뷰', '아직 만난 기록이 없어요. 만나고 싶은 사람이나 브랜드부터 적어 두세요.'); },

  ref(){
    return [ head('참고', h('button', { class:'btn primary', onclick:() => addNew('ref') }, '새 참고 자료')),
      h('ul', { class:'list' }, live('ref').sort(byOrd).map(r => row(r, { date:false }))) ];
  },

  slides(){
    const list = live('slide').sort(byOrd);
    return [
      head('소개 발표', h('button', { class:'btn', onclick:() => addNew('slide', { meta:{ layout:'text' } }) }, '장표 더하기'),
        list.length > 0 && h('button', { class:'btn primary', onclick:() => present(0) }, '처음부터 보여 주기')),
      h('div', { class:'thumbs' }, list.map((s, i) => h('div', {},
        h('button', { class:'thumb', onclick:() => openSheet(s), 'aria-label':`${i+1}번째 장표 고치기` }, slide(s)),
        h('div', { class:'row small', style:'justify-content:space-between;margin-top:4px' }, h('span', { class:'muted' }, `${i+1}번째`),
          h('button', { class:'btn', onclick:() => present(i) }, '여기부터 보기'))))),
    ];
  },

  trash(){
    const list = [...ITEMS.values()].filter(i => i.trashed_at).sort((a,b) => b.trashed_at.localeCompare(a.trashed_at));
    return [ head('휴지통'),
      list.length ? h('ul', { class:'list' }, list.map(it => h('li', {}, h('div', { class:'item', style:'cursor:default' },
        h('time', {}, KINDS[it.kind].name), h('div', {}, nameOf(it)),
        h('button', { class:'btn', onclick:async () => { if (await trash(it, false)){ render(); toast('되살렸어요.'); } } }, '되살리기')))))
      : h('p', { class:'muted' }, '비어 있어요.') ];
  },

  search(){
    const q = $('q').value.trim().toLowerCase();
    const hits = [...ITEMS.values()].filter(i => !i.trashed_at && (i.title + '\n' + i.body + '\n' + Object.values(i.meta).join(' ')).toLowerCase().includes(q)).sort(byDay);
    return [ head(`「${$('q').value.trim()}」 찾은 것 ${hits.length}개`),
      h('ul', { class:'list' }, hits.map(it => row(it, { meta:KINDS[it.kind].name }))) ];
  },
};

function board(kind, label, emptyText){
  const k = KINDS[kind], all = live(kind);
  return [
    head(k.name, h('button', { class:'btn primary', onclick:() => addNew(kind) }, label)),
    !all.length && h('div', { class:'empty' }, emptyText),
    h('div', { class:'board' }, k.status.map(([v,l]) => {
      const g = all.filter(i => i.status === v).sort(byDay);
      return h('section', { class:'lane' }, h('h2', {}, l, h('span', { class:'muted' }, String(g.length))),
        g.map(i => h('button', { class:'card', onclick:() => openSheet(i) }, h('b', {}, nameOf(i)),
          h('span', {}, [dayLabel(i.day), i.meta.guest || i.meta.who || i.meta.channel].filter(Boolean).join(', ')))),
        h('button', { class:'card muted', onclick:() => addNew(kind, { status:v }) }, `‘${l}’에 더하기`));
    })),
  ];
}

/* ── 발표 ── */
function slide(s){
  const layout = s.meta.layout || 'text', lines = s.body.split('\n').filter(x => x.trim());
  let content;
  if (layout === 'steps') content = h('ol', {}, lines.map(x => h('li', {}, x)));
  else if (layout === 'cols') content = h('div', { class:'three' }, s.body.split(/\n\s*\n/).map(block => { const [a, ...b] = block.trim().split('\n'); return h('div', {}, h('b', {}, a || ''), b.join('\n')); }));
  else content = h('p', {}, s.body);
  return h('div', { class:'slide lay-' + layout }, layout === 'cover' && bow(), h('div', { class:'in' }, h('h3', {}, s.title), content));
}
let SHOW = null;
function present(i){
  const list = live('slide').sort(byOrd);
  if (!list.length) return;
  SHOW = { list, i };
  const el = $('show'); el.hidden = false;
  document.activeElement?.blur();
  draw();
  el.requestFullscreen?.().catch(() => {});
}
function draw(){
  const { list, i } = SHOW;
  const stage = h('div', { class:'stage', onclick:() => step(1) }, slide(list[i]));
  let x = null;
  stage.addEventListener('touchstart', (e) => x = e.touches[0].clientX, { passive:true });
  stage.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - x; if (Math.abs(d) > 50){ e.preventDefault(); step(d < 0 ? 1 : -1); } });
  $('show').replaceChildren(stage, h('footer', {},
    h('button', { onclick:() => step(-1) }, '이전'), h('span', {}, `${i+1} / ${list.length}`), h('button', { onclick:() => step(1) }, '다음'), h('button', { onclick:endShow }, '끝내기')));
}
function step(d){ const n = SHOW.i + d; if (n < 0 || n >= SHOW.list.length) return; SHOW.i = n; draw(); }
function endShow(){ SHOW = null; $('show').hidden = true; $('show').replaceChildren(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }

/* ── 틀 ── */
const route = () => { const r = location.hash.slice(1); return VIEWS[r] ? r : 'home'; };
function counts(){
  $('menu').replaceChildren(...MENU.map(m => {
    if (!m) return h('hr');
    const [key, label, kind] = m;
    return h('a', { href:'#' + key, 'aria-current':route() === key ? 'page' : null }, label, kind && h('small', {}, String(live(kind).length)));
  }));
}
function render(){
  if ($('app').hidden) return;
  $('main').replaceChildren(...VIEWS[route()]().flat().filter(Boolean));
  counts();
}
function exportAll(){
  const order = ['doc','step','worry','memo','minutes','essay','podcast','interview','ref','log','slide'];
  let out = `# 다정한 응원 현황판 내려받기 (${today()})\n`;
  for (const kind of order){
    const list = live(kind).sort(byOrd);
    if (!list.length) continue;
    out += `\n## ${KINDS[kind].name}\n`;
    for (const it of list){
      const parent = it.parent_id && ITEMS.get(it.parent_id);
      out += `\n### ${nameOf(it)}\n`;
      const info = [it.day, statusLabel(it), parent && `고민: ${nameOf(parent)}`, ...Object.entries(it.meta).filter(([k,v]) => v && k !== 'layout').map(([k,v]) => v)].filter(Boolean);
      if (info.length) out += `${info.join(', ')}\n\n`;
      out += `${it.body}\n`;
    }
  }
  const a = h('a', { href:URL.createObjectURL(new Blob([out], { type:'text/markdown' })), download:`다정한응원_${today()}.md` });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function show(which){ for (const id of ['boot','login','app']) $(id).hidden = id !== which; }
function wipe(){ $('pwForm').reset(); $('pwDialog').close(); ITEMS = new Map(); OPEN = null; SEL = null; endShow(); $('sheet').hidden = true; $('sheet').replaceChildren(); $('main').replaceChildren(); $('q').value = ''; }
async function start(){
  show('boot');
  try {
    if (!(await rpc('gift_ok'))){ await sb.auth.signOut({ scope:'local' }); show('login'); $('loginErr').textContent = '이 계정으로는 열 수 없어요.'; return; }
    await recover(); await load();
  } catch {
    show('login'); $('loginErr').textContent = '불러오지 못했어요. 잠시 뒤 다시 해 주세요.'; return;
  }
  show('app'); render();
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginBtn').disabled = true; $('loginErr').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email:$('email').value.trim(), password:$('pw').value });
  $('loginBtn').disabled = false;
  if (error){ $('loginErr').textContent = '이메일이나 비밀번호가 맞지 않아요.'; return; }
  $('pw').value = '';
  await start();
});
$('logout').addEventListener('click', async () => {
  await Promise.all([...ITEMS.values()].filter(i => i._dirty).map(flush));
  if (pending()){ toast('아직 저장 못 한 글이 있어요. 연결을 확인해 주세요.'); return; }
  if (!(await ask('기록 앱도 함께 로그아웃돼요. 다시 들어가려면 비밀번호가 필요해요.', '로그아웃'))) return;
  await sb.auth.signOut({ scope:'local' }); wipe(); show('login');
});
$('export').addEventListener('click', exportAll);
$('pwOpen').addEventListener('click', async () => {
  const { data } = await sb.auth.getSession();
  $('pwForm').reset(); $('pwErr').textContent = '';
  $('pwUser').value = data.session?.user?.email || '';
  const d = $('pwDialog'); d.setAttribute('tabindex','-1'); d.showModal(); d.focus();
});
$('pwCancel').addEventListener('click', () => { $('pwForm').reset(); $('pwDialog').close(); });
$('pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('pw1').value;
  if (a !== $('pw2').value){ $('pwErr').textContent = '두 칸의 비밀번호가 달라요.'; return; }
  $('pwSave').disabled = true; $('pwErr').textContent = '';
  const { error } = await sb.auth.updateUser({ password:a });
  $('pwSave').disabled = false;
  if (error){ $('pwErr').textContent = error.code === 'same_password' ? '지금 비밀번호와 같아요. 다른 것으로 해 주세요.' : '바꾸지 못했어요. ' + error.message; return; }
  $('pwForm').reset(); $('pwDialog').close(); toast('비밀번호를 바꿨어요.');
});
$('q').addEventListener('input', () => { if (!$('q').value.trim()){ render(); return; } $('main').replaceChildren(...VIEWS.search()); });
window.addEventListener('hashchange', () => { $('q').value = ''; if (OPEN) closeSheet(); else render(); window.scrollTo(0,0); });
document.addEventListener('keydown', (e) => {
  if (SHOW){
    if (['ArrowRight','PageDown'].includes(e.key) || ([' ','Enter'].includes(e.key) && e.target.tagName !== 'BUTTON')){ e.preventDefault(); step(1); }
    else if (['ArrowLeft','PageUp'].includes(e.key)) step(-1);
    else if (e.key === 'Escape') endShow();
  } else if (e.key === 'Escape' && OPEN && !$('ask').open && !$('pwDialog').open) closeSheet();
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && SHOW) endShow(); });
window.addEventListener('beforeunload', (e) => { if (pending()){ e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', async () => {
  if (document.hidden){ [...ITEMS.values()].filter(i => i._dirty).forEach(flush); return; }
  const typing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
  if ($('app').hidden || typing || OPEN || pending()) return;
  try { await load(); render(); } catch {}
});

(async () => {
  const { data } = await sb.auth.getSession();
  if (data.session) await start(); else show('login');
})();
