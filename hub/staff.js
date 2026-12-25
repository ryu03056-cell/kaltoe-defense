// 칼퇴 직원 저장 (공용) — 칼퇴 서바이버 · 칼퇴 디펜스가 같이 쓰는 직원 성장 기록
// 기존 게임 파일은 건드리지 않는 새 파일. 두 모드가 같은 주소(ryu03056-cell.github.io) 아래라 브라우저 저장소를 같이 씀
// 저장: localStorage 'kt_staff_v1'  { ver:1, staff:{ doctor:{lv,xp,total,runs,wins,best,modes}, ... }, updated }
//   · ver 를 넣어 두었으니 나중에 서버(Firebase)로 옮길 때 KTStaff.exportData() / importData() 로 통째로 옮기면 됨
//   · 앱으로 감쌀 때는 KTStaff.storage 를 바꾸면 됨 (예: Capacitor Preferences)
// 디펜스 비품(kt_items)은 디펜스가 관리하는 그대로 '읽기만' 함 — 이 파일은 kt_items 에 쓰지 않음
(function(){
'use strict';
if (window.KTStaff) return;
const KEY = 'kt_staff_v1', VER = 1;

// 직원(직업) 목록 — 번호(def)는 디펜스 직업 번호와 같음 (0의사 1변호사 2건축가 3회계사 4개발자 5경찰 6소방관 7공무원 8군인)
const JOBS = [
  { key:'doctor',     def:0, name:'의사',   icon:'🩺', col:'#7fe0ff', ranks:['인턴 의사','레지던트','전문의','진료 과장','병원장'] },
  { key:'lawyer',     def:1, name:'변호사', icon:'⚖️', col:'#ffe066', ranks:['수습 변호사','어쏘 변호사','시니어 변호사','파트너 변호사','로펌 대표'] },
  { key:'architect',  def:2, name:'건축가', icon:'📐', col:'#ffa94d', ranks:['인턴 건축가','설계 담당','현장 실장','건축 소장','건축사무소 대표'] },
  { key:'accountant', def:3, name:'회계사', icon:'🧮', col:'#69db7c', ranks:['수습 회계사','시니어 회계사','회계 매니저','회계 파트너','회계법인 대표'] },
  { key:'developer',  def:4, name:'개발자', icon:'💻', col:'#b197fc', ranks:['인턴 개발자','주니어 개발자','시니어 개발자','테크 리드','CTO'] },
  // 아래는 디펜스에만 있는 직업 (only:'defense' — 서바이버에서는 아직 고를 수 없음). def 번호·직급은 jobs10.js · jobs18.js 와 같음
  { key:'police',     def:5,  only:'defense', name:'경찰',     icon:'👮', col:'#5c8dff', ranks:['순경','경사','경위','총경','치안총감'] },
  { key:'fire',       def:6,  only:'defense', name:'소방관',   icon:'🧑‍🚒', col:'#ff6b6b', ranks:['소방사','소방교','소방위','소방정','소방총감'] },
  { key:'civil',      def:7,  only:'defense', name:'공무원',   icon:'🏛️', col:'#20c997', ranks:['9급 주무관','7급 주사보','5급 사무관','3급 국장','장관'] },
  { key:'soldier',    def:8,  only:'defense', name:'군인',     icon:'🪖', col:'#a9e34b', ranks:['이등병','병장','대위','대령','★5 원수'] },
  { key:'reporter',   def:9,  only:'defense', name:'기자',     icon:'📰', col:'#ffd43b', ranks:['수습기자','기자','차장 기자','부장 기자','언론사 사장'] },
  { key:'chef',       def:10, only:'defense', name:'요리사',   icon:'🧑‍🍳', col:'#ff922b', ranks:['견습 요리사','요리사','수셰프','총괄 셰프','미쉐린 셰프'] },
  { key:'courier',    def:11, only:'defense', name:'택배기사', icon:'📦', col:'#74c0fc', ranks:['택배 알바','택배기사','배송 팀장','물류 소장','택배 회장'] },
];
// 직원 레벨에 따른 직급 단계 (로비 그림 pixel/{key}_{단계}.png)
const RANK_LV = [1, 6, 12, 18, 24];
const rankOf = lv => { let g = 0; for (let i = 0; i < RANK_LV.length; i++) if (lv >= RANK_LV[i]) g = i; return g; };
const BYKEY = {}; JOBS.forEach(j => { BYKEY[j.key] = j; });

// ---- 성장 수치 (기본값) ----
const CONF = {
  maxLv: 30,
  // 직원 레벨마다: 공격력 +2% · 최대 체력 +2 (서바이버 기준)
  mightPerLv: 0.02, hpPerLv: 2,
  // 디펜스 비품의 공격력 효과를 서바이버에서는 절반만 (그대로 넣으면 너무 쉬워짐)
  itemShare: 0.5,
};
const xpNeed = lv => 80 + lv * 40;           // Lv1→2: 120, Lv10→11: 480
// 한 판 경험치: 버틴 초 ÷ 6 + 처리 수 ÷ 10 + 칼퇴 50 + 판 안 승진 단계 × 10  (7분 칼퇴 한 판 ≈ 200 안팎)
function xpOfRun(r){
  r = r || {};
  if (r.mode === 'defense') return Math.round(num(r.wave) * 5 + (r.won || r.win ? 100 : 0) + num(r.stars) * 20); // 디펜스 연결 시 사용 (내 레벨 경험치와 같은 식)
  return Math.round(num(r.sec) / 6 + num(r.kills) / 10 + (r.win ? 50 : 0) + num(r.grade) * 10);
}

// ---- 저장 ----
const storage = {
  load(){ try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch(e){ return null; } },
  save(d){ try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch(e){ return false; } },
};
function num(v, d){ v = +v; return Number.isFinite(v) && v >= 0 ? v : (d || 0); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const DEF1 = () => ({ lv:1, xp:0, total:0, runs:0, wins:0, best:0, modes:{} });
function cleanOne(raw){
  const s = Object.assign(DEF1(), obj(raw));
  s.lv = Math.min(CONF.maxLv, Math.max(1, Math.floor(num(s.lv, 1))));
  ['xp','total','runs','wins','best'].forEach(k => { s[k] = Math.floor(num(s[k])); });
  const m = {}; Object.entries(obj(s.modes)).forEach(([k, v]) => { if (/^[a-z]{1,16}$/.test(k)){ const o = obj(v); m[k] = { runs:Math.floor(num(o.runs)), wins:Math.floor(num(o.wins)), best:Math.floor(num(o.best)) }; } });
  s.modes = m;
  if (s.lv >= CONF.maxLv) s.xp = 0;
  return { lv:s.lv, xp:s.xp, total:s.total, runs:s.runs, wins:s.wins, best:s.best, modes:s.modes };
}
// 저장 값이 깨져 있거나 옛 형식이어도 게임이 멈추지 않게 바로잡음
function clean(raw){
  const d = obj(raw), st = obj(d.staff), out = { ver:VER, staff:{}, updated:Math.floor(num(d.updated)) };
  JOBS.forEach(j => { out.staff[j.key] = cleanOne(st[j.key]); });
  // 아직 목록에 없는 직업 기록도 지우지 않고 남겨 둠 (나중에 직업이 늘어날 때 대비)
  Object.keys(st).forEach(k => { if (!out.staff[k] && /^[a-z_]{1,20}$/.test(k)) out.staff[k] = cleanOne(st[k]); });
  return out;
}
let D = clean(storage.load());
const subs = [];
function save(){ D.updated = Date.now(); const ok = api.storage.save(D); subs.forEach(f => { try { f(D); } catch(e){} }); return ok; }
// 다른 탭(예: 로비와 게임을 같이 열어 둔 경우)에서 바뀌면 다시 읽음
window.addEventListener('storage', e => { if (e.key === KEY){ D = clean(api.storage.load()); subs.forEach(f => { try { f(D); } catch(er){} }); } });

// ---- 디펜스 비품 (읽기 전용) ----
// items16.js 의 비품 표 중 직업 비품만 옮겨 둠 (id: [직업번호, 등급, 그림, 이름]) — items16.js 에 비품이 늘면 여기도 같이 늘려야 함
const ITEM = {
  stetho:[0,0,'🩺','청진기'], scalpel:[0,1,'🔪','반짝이는 메스'], bag_doc:[0,2,'💼','금빛 왕진가방'],
  lawbook:[1,0,'📕','두꺼운 법전'], gavel:[1,1,'🔨','의사봉'], scale:[1,2,'⚖️','황금 저울'],
  tape:[2,0,'📏','줄자'], helmet:[2,1,'⛑️','안전모'], blueprint:[2,2,'📜','황금 설계도'],
  calc:[3,0,'🧮','계산기'], pen:[3,1,'🖋️','만년필'], vault:[3,2,'🔑','금고 열쇠'],
  keyboard:[4,0,'⌨️','기계식 키보드'], energy:[4,1,'🥤','에너지 드링크'], laptop:[4,2,'💻','황금 노트북'],
  radio:[5,0,'📻','무전기'], cuffs:[5,1,'⛓️','은빛 수갑'], badge:[5,2,'🛡️','황금 경찰 배지'],
  extin:[6,0,'🧯','소화기'], hose:[6,1,'🚒','소방 호스'], axe:[6,2,'🪓','황금 도끼'],
  stamp:[7,0,'📮','결재 도장'], binder:[7,1,'🗂️','민원 서류철'], seal:[7,2,'🏛️','황금 관인'],
  tags:[8,0,'🪪','군번줄'], boots:[8,1,'🥾','전투화'], medal:[8,2,'🎖️','황금 훈장'],
  // 기자·요리사·택배기사는 아직 디펜스 비품이 없음
};
const TIER = [{ n:'일반', c:'#a3abb9', dmg:0.10 }, { n:'희귀', c:'#4aa3ff', dmg:0.20 }, { n:'영웅', c:'#b875ff', dmg:0.35 }, { n:'전설', c:'#ff9a2e', dmg:0.50 }];
function itemOf(key){
  const j = BYKEY[key]; if (!j) return null;
  let p = null; try { p = JSON.parse(localStorage.getItem('kt_items') || 'null'); } catch(e){}
  const id = p && p.eq && p.eq[j.def], own = p && p.own && num(p.own[id]);
  const it = id && ITEM[id];
  if (!it || it[0] !== j.def || !own) return null;
  const lv = Math.min(5, Math.max(1, Math.floor(own))), t = TIER[it[1]];
  return { id, icon:it[2], name:it[3], tier:it[1], tierName:t.n, col:t.c, lv, dmg:t.dmg * (1 + 0.2 * (lv - 1)) };
}

// ---- 판 결과 반영 ----
function addRun(key, r){
  const j = BYKEY[key]; if (!j) return null;
  r = r || {}; const mode = /^[a-z]{1,16}$/.test(r.mode) ? r.mode : 'survivor';
  // r.xp: 경험치를 직접 정할 때 (디펜스는 편성 인원에게 나눠 줌) · r.again: 이어하기로 같은 판이 다시 끝난 경우 (판 수는 안 늘림)
  const s = D.staff[key], before = s.lv, gain = Math.max(0, r.xp != null ? Math.floor(num(r.xp)) : xpOfRun(r));
  const win = !!(r.win || r.won), score = Math.floor(num(r.sec != null ? r.sec : r.wave)), again = !!r.again;
  if (!again) s.runs++; if (win) s.wins++; s.total += gain;
  const m = s.modes[mode] || (s.modes[mode] = { runs:0, wins:0, best:0 });
  if (!again) m.runs++; if (win) m.wins++; if (score > m.best) m.best = score;
  if (mode === 'survivor' && score > s.best) s.best = score;
  if (s.lv < CONF.maxLv){
    s.xp += gain;
    while (s.lv < CONF.maxLv && s.xp >= xpNeed(s.lv)){ s.xp -= xpNeed(s.lv); s.lv++; }
    if (s.lv >= CONF.maxLv) s.xp = 0;
  }
  const saved = save();
  return { key, gain, before, after:s.lv, ups:s.lv - before, xp:s.xp, need:xpNeed(s.lv), saved };
}

// ---- 모드별 보너스 ----
function bonus(key, mode){
  const s = D.staff[key]; if (!s) return { might:1, hp:0, lv:1, item:null };
  const lvB = s.lv - 1, it = itemOf(key);
  if (mode === 'defense') return { might:1 + lvB * CONF.mightPerLv, hp:0, lv:s.lv, item:null }; // 디펜스는 비품을 이미 자체 적용하므로 레벨분만
  return { might:(1 + lvB * CONF.mightPerLv) * (1 + (it ? it.dmg * CONF.itemShare : 0)), hp:lvB * CONF.hpPerLv, lv:s.lv, item:it };
}

const api = {
  VER, KEY, JOBS, CONF, RANK_LV, rankOf, xpNeed, xpOfRun, storage,
  job:key => BYKEY[key] || null,
  get:key => D.staff[key] ? Object.assign({}, D.staff[key]) : null,
  all:() => JOBS.map(j => Object.assign({ job:j, item:itemOf(j.key) }, D.staff[j.key])),
  itemOf, addRun, bonus,
  hasItems:key => { const j = BYKEY[key]; return !!j && Object.values(ITEM).some(v => v[0] === j.def); },
  on:f => { subs.push(f); },
  reload(){ D = clean(api.storage.load()); return D; },
  // 서버 저장으로 옮길 때 쓰는 통째 내보내기/가져오기
  exportData:() => JSON.parse(JSON.stringify(D)),
  importData(raw){ D = clean(raw); return save(); },
};
window.KTStaff = api;
})();
