// 칼퇴 서바이버 (시제품) — 칼퇴 디펜스 캐릭터로 만든 서바이버라이크(뱀서류)
// 기존 게임 파일은 하나도 건드리지 않음. 그림만 ../pixel, ../mob 에서 읽어 씀
// 저장: localStorage 'kts_best_v1' (기존 게임 저장 데이터와 분리)
// 직원 성장: ../hub/staff.js (KTStaff, 'kt_staff_v1') — 판이 끝나면 직원 경험치가 쌓이고, 다음 판 시작 때 직원 레벨·디펜스 비품 보너스가 붙음
// 한 판 = 오전 11시 → 오후 6시 (실제 7분). 6시까지 살아남으면 칼퇴 성공
(function(){
'use strict';

// ================= 기본 설정 =================
const RUN_SEC = 420;                 // 한 판 길이 (7분)
const MAX_ENEMIES = 240;
const SLOT_MAX = 5;                  // 무기 5칸 · 장비 5칸
const REROLLS = 2;

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, ZOOM = 1;
function resize(){
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ZOOM = Math.max(0.8, Math.min(1.35, Math.min(W, H) / 430));
}
addEventListener('resize', resize); resize();

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

// ================= 그림 =================
const IMG = {};
function img(path){
  if (IMG[path]) return IMG[path];
  const im = new Image(); im.src = path; IMG[path] = im; return im;
}
const ok = im => im && im.complete && im.naturalWidth > 0;

// ================= 직업 =================
const JOBS = [
  { key:'doctor', name:'의사', col:'#7fe0ff', start:'syringe',
    ranks:['인턴 의사','레지던트','전문의','진료 과장','병원장'],
    trait:'초당 체력 0.6 회복', apply:p => { p.regen += 0.6; } },
  { key:'lawyer', name:'변호사', col:'#ffe066', start:'lawbook',
    ranks:['수습 변호사','어쏘 변호사','시니어 변호사','파트너 변호사','로펌 대표'],
    trait:'모든 공격 10% 확률로 기절 "이의 있음!"', apply:p => { p.stun += 0.10; } },
  { key:'architect', name:'건축가', col:'#ffa94d', start:'blueprint',
    ranks:['인턴 건축가','설계 담당','현장 실장','건축 소장','건축사무소 대표'],
    trait:'공격 범위 +20%', apply:p => { p.area += 0.20; } },
  { key:'accountant', name:'회계사', col:'#69db7c', start:'coin',
    ranks:['수습 회계사','시니어 회계사','회계 매니저','회계 파트너','회계법인 대표'],
    trait:'실적(경험치) +20%', apply:p => { p.xpMul += 0.20; } },
  { key:'developer', name:'개발자', col:'#b197fc', start:'wifi',
    ranks:['인턴 개발자','주니어 개발자','시니어 개발자','테크 리드','CTO'],
    trait:'공격 쿨타임 -10%', apply:p => { p.cd -= 0.10; } },
];
const PROMO_LV = [1, 5, 10, 15, 21];     // 이 레벨에 승진 (직급 그림이 바뀜)

// ================= 무기 (자동 공격) =================
// st(lv, evo): 레벨별 수치 / pair: 진화에 필요한 장비
const WEAPONS = {
  syringe:{ name:'주사기 연사', icon:'💉', job:'doctor', pair:'might', evoName:'명의 등판',
    desc:['가장 가까운 진상에게 주사기 발사','피해 +20%','주사기 +1','피해 +30% · 연사 +20%','주사기 +1 · 관통 +1'],
    evoDesc:'사방으로 주사기 난사, 관통 +2',
    st(l,e){ const s={dmg:10,cd:0.6,n:1,pierce:1}; if(l>=2)s.dmg=12; if(l>=3)s.n=2; if(l>=4){s.dmg=16;s.cd=0.48;} if(l>=5){s.n=3;s.pierce=2;}
      if(e){s.dmg=22;s.cd=0.42;s.n=4;s.pierce=4;s.ring=8;} return s; } },
  lawbook:{ name:'법전 던지기', icon:'📕', job:'lawyer', pair:'armor', evoName:'대법원 판결',
    desc:['돌아오는 법전, 맞으면 25% 기절','피해 +25%','법전 +1','피해 +30% · 크기 +30%','법전 +1'],
    evoDesc:'법전 4권, 맞으면 무조건 기절',
    st(l,e){ const s={dmg:14,cd:1.6,n:1,size:14,stun:0.25}; if(l>=2)s.dmg=18; if(l>=3)s.n=2; if(l>=4){s.dmg=24;s.size=18;} if(l>=5)s.n=3;
      if(e){s.dmg=34;s.cd=1.2;s.n=4;s.size=22;s.stun=1;} return s; } },
  blueprint:{ name:'설계도 폭격', icon:'📐', job:'architect', pair:'area', evoName:'재건축',
    desc:['진상 머리 위에 설계도가 떨어져 폭발','폭발 범위 +20%','폭격 +1','피해 +50%','폭격 +1'],
    evoDesc:'폭격 5개 · 초대형 폭발',
    st(l,e){ const s={dmg:30,cd:2.2,n:1,r:70}; if(l>=2)s.r=84; if(l>=3)s.n=2; if(l>=4)s.dmg=45; if(l>=5)s.n=3;
      if(e){s.dmg=70;s.cd=1.6;s.n=5;s.r=120;} return s; } },
  coin:{ name:'절세 코인', icon:'🪙', job:'accountant', pair:'magnet', evoName:'절세 폭풍',
    desc:['몸 주위를 도는 동전 3개','동전 +1','피해 +50%','동전 +1 · 반경 +20%','동전 +1 · 피해 +25%'],
    evoDesc:'동전 8개 · 넓은 반경 · 밀쳐내기',
    st(l,e){ const s={dmg:10,n:3,rad:88,spin:3.4,kb:6}; if(l>=2)s.n=4; if(l>=3)s.dmg=12; if(l>=4){s.n=5;s.rad=104;} if(l>=5){s.n=6;s.dmg=15;}
      if(e){s.dmg=22;s.n=8;s.rad=130;s.spin=4.2;s.kb=26;} return s; } },
  wifi:{ name:'로딩 중 오라', icon:'📶', job:'developer', pair:'haste', evoName:'서버 점검 중…',
    desc:['주변 진상에게 지속 피해 + 둔화','범위 +20%','피해 +60%','범위 +15% · 둔화 강화','피해 +40% · 더 자주'],
    evoDesc:'초대형 범위 · 강력 둔화',
    st(l,e){ const s={dmg:8,tick:0.5,r:100,slow:0.3}; if(l>=2)s.r=118; if(l>=3)s.dmg=12; if(l>=4){s.r=132;s.slow=0.4;} if(l>=5){s.dmg=16;s.tick=0.4;}
      if(e){s.dmg=24;s.r=170;s.slow=0.55;s.tick=0.35;} return s; } },
  email:{ name:'전체 회신', icon:'📧', job:null, pair:'amount', evoName:'참조 폭탄',
    desc:['번개처럼 진상 사이를 튀는 메일','튕김 +1','피해 +40%','튕김 +1 · 더 자주','메일 +1'],
    evoDesc:'메일 3통 · 튕김 8번',
    st(l,e){ const s={dmg:16,cd:1.4,jumps:3,n:1}; if(l>=2)s.jumps=4; if(l>=3)s.dmg=22; if(l>=4){s.jumps=5;s.cd=1.1;} if(l>=5)s.n=2;
      if(e){s.dmg=30;s.cd=0.9;s.jumps=8;s.n=3;} return s; } },
  stamp:{ name:'결재 도장', icon:'🔴', job:null, pair:'tonic', evoName:'최종 결재',
    desc:['주변을 쾅! 내리쳐 밀어냄','범위 +20%','피해 +45%','더 자주','범위 +20% · 피해 +30%'],
    evoDesc:'초대형 충격파 + 기절',
    st(l,e){ const s={dmg:22,cd:3.0,r:110,kb:60,stun:0}; if(l>=2)s.r=130; if(l>=3)s.dmg=32; if(l>=4)s.cd=2.4; if(l>=5){s.r=158;s.dmg=42;}
      if(e){s.dmg=70;s.cd=2.0;s.r=220;s.stun=0.6;} return s; } },
};
// 장비 (패시브)
const PASSIVES = {
  might:{ name:'에너지 드링크', icon:'🥤', desc:'공격력 +12%', max:5, apply:p=>{p.might+=0.12;} },
  haste:{ name:'아이스 아메리카노', icon:'🧊', desc:'공격 쿨타임 -8%', max:5, apply:p=>{p.cd-=0.08;} },
  shoes:{ name:'출근 운동화', icon:'👟', desc:'이동 속도 +10%', max:5, apply:p=>{p.speed*=1.10;} },
  tonic:{ name:'보약', icon:'🍵', desc:'최대 체력 +20 · 바로 회복', max:5, apply:p=>{p.maxhp+=20;p.hp=Math.min(p.maxhp,p.hp+20);} },
  magnet:{ name:'인맥 관리', icon:'🤝', desc:'실적 줍는 범위 +35%', max:5, apply:p=>{p.magnet*=1.35;} },
  area:{ name:'듀얼 모니터', icon:'🖥️', desc:'공격 범위 +12%', max:5, apply:p=>{p.area+=0.12;} },
  amount:{ name:'부사수', icon:'🧑‍💼', desc:'투사체·동전·메일 +1', max:2, apply:p=>{p.amount+=1;} },
  armor:{ name:'방탄 멘탈', icon:'🛡️', desc:'받는 피해 -8%', max:5, apply:p=>{p.armor+=0.08;} },
};

// 추가 직업 (survivor/jobs7.js 가 먼저 불러와 두면 여기서 합침 · 없으면 기존 5직업 그대로)
const EXT = window.KTSurvExt || null;
if (EXT){ (EXT.jobs || []).forEach(J => JOBS.push(J)); Object.assign(WEAPONS, EXT.weapons || {}); }

// ================= 적 =================
const ENEMY = {
  task:    {img:'task',    hp:8,  spd:48, dmg:6,  xp:1, r:14},
  urgent:  {img:'urgent',  hp:5,  spd:84, dmg:5,  xp:1, r:13},
  call:    {img:'call',    hp:4,  spd:112,dmg:4,  xp:1, r:12},
  client:  {img:'client',  hp:30, spd:42, dmg:10, xp:3, r:18},
  revision:{img:'revision',hp:22, spd:56, dmg:8,  xp:2, r:15, regen:0.04},
  meeting: {img:'meeting', hp:62, spd:30, dmg:12, xp:5, r:21},
  angry:   {img:'angry',   hp:40, spd:72, dmg:12, xp:4, r:17},
  suit:    {img:'suit',    hp:95, spd:52, dmg:14, xp:6, r:19},
};
// 분 단위 출현 비율
const MIX = [
  {task:80, urgent:20},
  {task:55, urgent:25, call:20},
  {task:40, urgent:20, call:15, client:25},
  {task:30, call:20, client:30, revision:20},
  {call:20, client:25, revision:20, meeting:15, angry:20},
  {call:20, client:20, meeting:20, angry:30, suit:10},
  {call:15, client:15, meeting:20, angry:25, suit:25},
];
const QUOTE = {
  task:['Re:Re:Re: 최종.hwp','금일 중 회신 바람','엑셀 좀 정리해줘'],
  client:['그냥 대충 해주세요','이거 간단한 거죠?','무료로는 안 돼요?','느낌 아시죠?'],
  meeting:['잠깐 회의 좀','5분이면 끝나요'],
  revision:['폰트만 바꿔 주세요','처음 걸로 다시'],
  angry:['책임자 나와!','내가 누군 줄 알아?'],
  suit:['이거 오늘까지야','주말에 잠깐 나와'],
  call:['따르릉!','왜 안 받아요?'],
  urgent:['ASAP!!','10분 안에요'],
};
// 보스 (시간, 이름, 그림, 체력, 패턴)
const BOSSES = [
  {at:120, key:'kim',      name:'김부장',       img:'boss_kim',      hp:850, spd:62, r:34, dmg:16, line:'잠깐 회의 좀 하지?'},
  {at:240, key:'client',   name:'갑 클라이언트', img:'boss_client',   hp:3200, spd:58, r:36, dmg:20, line:'처음 시안이 제일 낫네요'},
  {at:360, key:'chairman', name:'회장님',       img:'boss_chairman', hp:6400, spd:46, r:40, dmg:24, line:'오늘 다 같이 야근하지'},
];
// 이벤트 (중반 변화용)
const EVENTS = [
  {at:75,  key:'mailbomb', name:'📧 메일 폭탄!',   desc:'사방에서 긴급 메일이 몰려옵니다'},
  {at:180, key:'party',    name:'🍻 회식 습격!',   desc:'한쪽에서 업무 떼가 밀려옵니다'},
  {at:300, key:'overtime', name:'🌙 야근 러시!',   desc:'20초 동안 진상이 두 배'},
];

// ================= 상태 =================
let S = null;          // 현재 판
let jobSel = 0;
const STAFF = () => window.KTStaff || null;   // 공용 직원 저장 (없으면 예전처럼 저장 없이 돌아감)
let lastGain = null;
// 로비에서 ?job=doctor 처럼 넘어오면 그 직원으로 시작
(function(){ try { const k = new URLSearchParams(location.search).get('job'); const i = JOBS.findIndex(J => J.key === k); if (i >= 0) jobSel = i; } catch(e){} })();
let running = false, paused = false, uiOpen = false;
let soundOn = true;
let nextId = 1;

function newRun(jobIdx){
  const J = JOBS[jobIdx];
  const p = { x:0, y:0, r:16, hp:120, maxhp:120, speed:150, regen:0, magnet:100, xpMul:1,
    might:1, cd:1, area:1, amount:0, armor:0, stun:0, iframe:0, slowT:0, slowV:0, face:1, dirx:1, diry:0, moving:false, walk:0,
    lv:1, xp:0, grade:0 };
  J.apply(p);
  const B = STAFF() ? STAFF().bonus(J.key, 'survivor') : null;
  if (B){ p.might *= B.might; p.maxhp += B.hp; p.hp = p.maxhp; }
  S = { job:jobIdx, J, p, t:0, kills:0, enemies:[], shots:[], zones:[], ebullets:[], gems:[], items:[], fx:[], texts:[],
    weapons:[], passives:{}, spawnAcc:0, pendingLv:0, chestLv:0, rerolls:REROLLS, bossAlive:null, bossDone:{}, evDone:{},
    overtimeT:0, banner:null, shake:0, grid:new Map(), over:false, win:false, dmgDealt:0, quoteT:0, staffB:B };
  addWeapon(J.start);
}
function need(lv){ return Math.floor(5 + lv * 4.2 + lv * lv * 0.22); }
function weaponOf(key){ return S.weapons.find(w => w.key === key); }
function addWeapon(key){ S.weapons.push({ key, lv:1, evo:false, t:0.3, ang:0, hitMap:new Map() }); }
function statsOf(w){
  const base = WEAPONS[w.key].st(w.lv, w.evo), p = S.p, s = Object.assign({}, base);
  s.dmg *= p.might * (1 + S.p.grade * 0.05);
  if (s.cd) s.cd *= Math.max(0.35, p.cd);
  if (s.tick) s.tick *= Math.max(0.5, p.cd);
  if (s.r) s.r *= p.area;
  if (s.rad) s.rad *= (1 + (p.area - 1) * 0.6);
  if (s.size) s.size *= p.area;
  if (s.n && w.key !== 'wifi' && w.key !== 'stamp') s.n += p.amount;
  return s;
}

// 추가 직업 파일(jobs7.js)이 쓰는 도구 (판 상태·피해·적 찾기 등)
const X = { get S(){ return S; }, get W(){ return W; }, get H(){ return H; }, get ZOOM(){ return ZOOM; },
  damage:(e, a, o) => damage(e, a, o), enemiesIn:(x, y, r) => enemiesIn(x, y, r), nearest:(x, y, r, sk) => nearest(x, y, r, sk),
  shot:(...a) => shot(...a), burst:(...a) => burst(...a), floatText:(...a) => floatText(...a), beep:k => beep(k), statsOf:w => statsOf(w), weaponOf:k => weaponOf(k),
  rnd, pick, clamp, dist2, img, ok };

// ================= 소리 (WebAudio로 짧게 합성) =================
let AC = null;
function audio(){ if (!AC){ try{ AC = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){} } if (AC && AC.state === 'suspended') AC.resume(); }
let lastBeep = {};
function beep(kind){
  if (!soundOn || !AC) return;
  const now = AC.currentTime;
  if (lastBeep[kind] && now - lastBeep[kind] < (kind === 'hit' ? 0.06 : 0.02)) return;
  lastBeep[kind] = now;
  const o = AC.createOscillator(), g = AC.createGain();
  const P = { hit:[220,140,0.05,0.04,'square'], gem:[880,1320,0.06,0.05,'sine'], lv:[523,1046,0.35,0.12,'triangle'],
    hurt:[160,60,0.18,0.12,'sawtooth'], boss:[110,70,0.9,0.18,'sawtooth'], boom:[120,40,0.25,0.12,'square'], promo:[392,784,0.5,0.14,'triangle'] }[kind];
  if (!P) return;
  o.type = P[4]; o.frequency.setValueAtTime(P[0], now); o.frequency.exponentialRampToValueAtTime(P[1], now + P[2]);
  g.gain.setValueAtTime(P[3], now); g.gain.exponentialRampToValueAtTime(0.0001, now + P[2]);
  o.connect(g); g.connect(AC.destination); o.start(now); o.stop(now + P[2] + 0.02);
}

// ================= 입력 =================
const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (e.key === 'Escape' || e.key === 'p') togglePause(); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
const stick = { on:false, id:null, ox:0, oy:0, x:0, y:0 };
cv.addEventListener('pointerdown', e => {
  audio();
  if (!running || paused || uiOpen) return;
  stick.on = true; stick.id = e.pointerId; stick.ox = stick.x = e.clientX; stick.oy = stick.y = e.clientY;
  try { cv.setPointerCapture(e.pointerId); } catch(_){}
});
cv.addEventListener('pointermove', e => { if (stick.on && e.pointerId === stick.id){ stick.x = e.clientX; stick.y = e.clientY; } });
const endStick = e => { if (e.pointerId === stick.id){ stick.on = false; stick.id = null; } };
cv.addEventListener('pointerup', endStick); cv.addEventListener('pointercancel', endStick);
document.addEventListener('gesturestart', e => e.preventDefault());
function inputDir(){
  let dx = 0, dy = 0;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (stick.on){
    const sx = stick.x - stick.ox, sy = stick.y - stick.oy, L = Math.hypot(sx, sy);
    if (L > 6){ const k = Math.min(1, L / 48); dx = sx / L * k; dy = sy / L * k; }
  }
  const L = Math.hypot(dx, dy);
  if (L > 1){ dx /= L; dy /= L; }
  return [dx, dy];
}
// 테스트용 자동 조종 (페이지 밖에서 window.KTS.bot 을 켜야만 동작)
let BOT = null;

// ================= 판 진행 =================
function spawnEnemy(type, x, y, mul){
  if (S.enemies.length >= MAX_ENEMIES && !mul?.force) return null;
  const B = ENEMY[type], m = S.t / 60;
  const hpMul = 1 + 0.28 * m + 0.05 * m * m;
  const e = { id:nextId++, type, x, y, r:B.r, hp:B.hp * hpMul * (mul?.hp || 1), spd:B.spd * (mul?.spd || 1) * rnd(0.9, 1.1),
    dmg:B.dmg * (1 + 0.12 * m), xp:B.xp, regen:B.regen || 0, img:img('../mob/' + B.img + '.png'),
    slowT:0, slowV:0, stunT:0, hitT:0, kbx:0, kby:0, face:1, ph:Math.random() * 6 };
  e.maxhp = e.hp;
  S.enemies.push(e); return e;
}
function ringPos(rad){
  const a = Math.random() * Math.PI * 2;
  return [S.p.x + Math.cos(a) * rad, S.p.y + Math.sin(a) * rad];
}
function offscreenRad(){ return Math.hypot(W, H) / ZOOM / 2 + 40; }
function mixPick(){
  const M = MIX[Math.min(MIX.length - 1, Math.floor(S.t / 60))];
  let tot = 0; for (const k in M) tot += M[k];
  let r = Math.random() * tot;
  for (const k in M){ r -= M[k]; if (r <= 0) return k; }
  return 'task';
}
function spawner(dt){
  const m = S.t / 60;
  let rate = 1.3 + m * 1.15;                       // 초당 마릿수
  if (S.bossAlive) rate *= 0.55;
  if (S.overtimeT > 0) rate *= 2;
  S.spawnAcc += rate * dt;
  while (S.spawnAcc >= 1){
    S.spawnAcc -= 1;
    const [x, y] = ringPos(offscreenRad() * rnd(1, 1.15));
    spawnEnemy(mixPick(), x, y);
  }
  // 이벤트
  for (const ev of EVENTS){
    if (S.t >= ev.at && !S.evDone[ev.key]){
      S.evDone[ev.key] = true; banner(ev.name, ev.desc, '#7fe0ff');
      if (ev.key === 'mailbomb'){ const R = offscreenRad() * 0.95; for (let i = 0; i < 28; i++){ const a = i / 28 * Math.PI * 2; spawnEnemy('urgent', S.p.x + Math.cos(a) * R, S.p.y + Math.sin(a) * R, {force:true, spd:0.9}); } }
      if (ev.key === 'party'){ const a = Math.random() * Math.PI * 2, R = offscreenRad(); for (let i = 0; i < 45; i++){ const ox = rnd(-140, 140); spawnEnemy(i % 5 ? 'task' : 'client', S.p.x + Math.cos(a) * R - Math.sin(a) * ox + rnd(-40, 40), S.p.y + Math.sin(a) * R + Math.cos(a) * ox + rnd(-40, 40), {force:true, spd:1.25}); } }
      if (ev.key === 'overtime') S.overtimeT = 20;
    }
  }
  // 보스
  for (const b of BOSSES){
    if (S.t >= b.at && !S.bossDone[b.key]){
      S.bossDone[b.key] = true; spawnBoss(b);
    }
  }
}
function spawnBoss(b){
  const [x, y] = ringPos(offscreenRad() * 0.8);
  const e = { id:nextId++, type:'boss', boss:b, x, y, r:b.r, hp:b.hp, maxhp:b.hp, spd:b.spd, dmg:b.dmg, xp:0, regen:0,
    img:img('../mob/' + b.img + '.png'), slowT:0, slowV:0, stunT:0, hitT:0, kbx:0, kby:0, face:1, ph:0,
    pat:2.5, patN:0, dash:null, say:b.line, sayT:3 };
  S.enemies.push(e); S.bossAlive = e;
  banner('⚠️ ' + b.name + ' 등장!', '"' + b.line + '"', '#ff6b6b'); beep('boss'); S.shake = 0.6;
}
function banner(title, sub, col){ S.banner = { title, sub, col, t:2.6 }; }

function bossAI(e, dt){
  const p = S.p, b = e.boss;
  e.pat -= dt;
  if (e.dash){
    e.dash.t -= dt;
    if (e.dash.phase === 0 && e.dash.t <= 0){ e.dash.phase = 1; e.dash.t = 0.55; }
    if (e.dash.phase === 1){ e.x += e.dash.dx * 560 * dt; e.y += e.dash.dy * 560 * dt; if (e.dash.t <= 0) e.dash = null; }
    return true;   // 돌진 중에는 보통 이동 안 함
  }
  if (e.pat > 0) return false;
  e.patN++;
  if (b.key === 'kim'){
    if (e.patN % 2){   // 회의 소집: 플레이어 주위에 회의 소환
      say(e, '회의 소집!'); for (let i = 0; i < 6; i++){ const a = i / 6 * Math.PI * 2; spawnEnemy('meeting', p.x + Math.cos(a) * 210, p.y + Math.sin(a) * 210, {force:true, hp:0.45}); }
    } else {           // 잔소리: 가까우면 느려짐
      say(e, '내가 신입 때는 말이야…'); S.zones.push({ hostile:true, x:e.x, y:e.y, r:200, t:0.9, max:0.9, kind:'nag' });
    }
    e.pat = 4.2;
  } else if (b.key === 'client'){
    if (e.patN % 3 !== 0){   // 돌진 (빨간 선으로 미리 보여 줌)
      const dx = p.x - e.x, dy = p.y - e.y, L = Math.hypot(dx, dy) || 1;
      e.dash = { phase:0, t:0.85, dx:dx / L, dy:dy / L }; say(e, '잠깐만요!!');
      e.pat = 2.6;
    } else {                 // 수정 요청: 주변 진상 회복 + 수정 요청 소환
      say(e, '조금만 수정해 주세요~');
      for (const o of S.enemies) if (o !== e && dist2(o.x, o.y, e.x, e.y) < 300 * 300) o.hp = Math.min(o.maxhp, o.hp + o.maxhp * 0.5);
      for (let i = 0; i < 8; i++){ const [x, y] = ringPos(offscreenRad() * 0.9); spawnEnemy('revision', x, y, {force:true}); }
      e.pat = 3.2;
    }
  } else if (b.key === 'chairman'){
    if (e.patN % 2){         // 결재 서류 탄막
      say(e, '이것도 결재해!');
      const n = 18, off = Math.random();
      for (let i = 0; i < n; i++){ const a = (i + off) / n * Math.PI * 2; S.ebullets.push({ x:e.x, y:e.y, vx:Math.cos(a) * 150, vy:Math.sin(a) * 150, r:9, dmg:e.dmg * 0.7, life:5 }); }
    } else {                 // 구조조정: 바닥 경고 후 폭발
      say(e, '구조조정이다!');
      for (let i = 0; i < 4; i++) S.zones.push({ hostile:true, x:p.x + rnd(-120, 120), y:p.y + rnd(-120, 120), r:70, t:1.25, max:1.25, kind:'cut', dmg:e.dmg * 1.3 });
    }
    e.pat = 3.0;
  }
  return false;
}
function say(e, s){ e.say = s; e.sayT = 1.8; }

function update(dt){
  const p = S.p;
  S.t += dt;
  if (S.overtimeT > 0) S.overtimeT -= dt;
  if (S.banner){ S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
  if (S.shake > 0) S.shake -= dt;

  // 이동
  let [dx, dy] = BOT ? BOT() : inputDir();
  const slow = p.slowT > 0 ? (1 - p.slowV) : 1;
  if (p.slowT > 0) p.slowT -= dt;
  p.moving = Math.abs(dx) + Math.abs(dy) > 0.05;
  if (p.moving){ p.x += dx * p.speed * slow * dt; p.y += dy * p.speed * slow * dt; const L = Math.hypot(dx, dy); p.dirx = dx / L; p.diry = dy / L; if (Math.abs(dx) > 0.1) p.face = dx > 0 ? 1 : -1; p.walk += dt * 10; }
  if (p.iframe > 0) p.iframe -= dt;
  if (p.regen > 0) p.hp = Math.min(p.maxhp, p.hp + p.regen * dt);

  spawner(dt);
  buildGrid();

  // 적 이동
  for (const e of S.enemies){
    if (e.hitT > 0) e.hitT -= dt;
    if (e.regen) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * e.regen * dt);
    if (e.sayT > 0) e.sayT -= dt;
    e.x += e.kbx * dt; e.y += e.kby * dt; e.kbx *= Math.pow(0.02, dt); e.kby *= Math.pow(0.02, dt);
    if (e.stunT > 0){ e.stunT -= dt; continue; }
    if (e.boss && bossAI(e, dt)) { /* 돌진 중 */ }
    else {
      let sp = e.spd; if (e.slowT > 0){ e.slowT -= dt; sp *= 1 - e.slowV; }
      const ex = p.x - e.x, ey = p.y - e.y, L = Math.hypot(ex, ey) || 1;
      e.x += ex / L * sp * dt; e.y += ey / L * sp * dt; e.face = ex > 0 ? 1 : -1; e.ph += dt * 8;
      // 너무 멀어진 잡몹은 앞쪽으로 다시 보냄
      if (!e.boss && L > offscreenRad() * 1.8){ const [nx, ny] = ringPos(offscreenRad()); e.x = nx; e.y = ny; }
    }
    // 겹침 풀기 (가까운 칸만)
    separate(e);
    // 플레이어와 닿음
    const rr = e.r + p.r - 4;
    if (dist2(e.x, e.y, p.x, p.y) < rr * rr) hurt(e.dmg);
  }

  // 무기
  for (const w of S.weapons) fireWeapon(w, dt);
  updateShots(dt);
  updateZones(dt);
  updateEBullets(dt);

  // 죽은 적 정리
  for (let i = S.enemies.length - 1; i >= 0; i--){
    const e = S.enemies[i];
    if (e.hp <= 0){
      S.enemies.splice(i, 1); S.kills++;
      if (e.boss){
        S.bossAlive = null; S.items.push({ kind:'chest', x:e.x, y:e.y }); banner('🎉 ' + e.boss.name + ' 처리!', '성과급 상자가 떨어졌어요', '#f4c542'); beep('boom'); S.shake = 0.4;
        burst(e.x, e.y, '#f4c542', 30);
      } else {
        dropGem(e.x, e.y, e.xp);
        const r = Math.random();
        if (r < 0.012) S.items.push({ kind:'coffee', x:e.x, y:e.y });
        else if (r < 0.015) S.items.push({ kind:'magnet', x:e.x, y:e.y });
        burst(e.x, e.y, '#ffffff', 5);
      }
    }
  }
  pickups(dt);
  updateFx(dt);

  // 끝
  if (S.t >= RUN_SEC && !S.over){ endRun(true); return; }
  if (S.pendingLv > 0 && !uiOpen && !S.over) openLevelUp(false);
  if (S.chestLv > 0 && !uiOpen && !S.over) openLevelUp(true);
}

// ----- 충돌 칸 -----
const CELL = 64;
function buildGrid(){
  const g = S.grid; g.clear();
  for (const e of S.enemies){
    const k = ((e.x / CELL) | 0) + ',' + ((e.y / CELL) | 0);
    let a = g.get(k); if (!a){ a = []; g.set(k, a); } a.push(e);
  }
}
function separate(e){
  if (e.boss) return;   // 보스는 밀리지 않음
  const k = ((e.x / CELL) | 0) + ',' + ((e.y / CELL) | 0), a = S.grid.get(k);
  if (!a) return;
  let n = 0;
  for (const o of a){
    if (o === e) continue;
    const dx = e.x - o.x, dy = e.y - o.y, d2 = dx * dx + dy * dy, rr = (e.r + o.r) * 0.8;
    if (d2 > 0.01 && d2 < rr * rr){ const d = Math.sqrt(d2), push = (rr - d) * (o.boss ? 0.6 : 0.3); e.x += dx / d * push; e.y += dy / d * push; if (++n > 6) break; }
  }
}
// 범위 안 적 찾기 (칸 키를 buildGrid와 같은 |0 방식으로 맞춤)
function enemiesIn(x, y, r){
  const out = [], g = S.grid, r2 = r * r;
  const kx0 = ((x - r) / CELL) | 0, kx1 = ((x + r) / CELL) | 0, ky0 = ((y - r) / CELL) | 0, ky1 = ((y + r) / CELL) | 0;
  for (let cx = Math.min(kx0, kx1) - 1; cx <= Math.max(kx0, kx1) + 1; cx++) for (let cy = Math.min(ky0, ky1) - 1; cy <= Math.max(ky0, ky1) + 1; cy++){
    const a = g.get(cx + ',' + cy);
    if (a) for (const e of a){ const rr = r + e.r; if (e.hp > 0 && dist2(e.x, e.y, x, y) < rr * rr) out.push(e); }
  }
  return out;
}
function nearest(x, y, maxR, skip){
  // 화면에 보이는 진상만 노림 (보이지 않는 곳으로 쏘면 재미가 없음)
  let best = null, bd = maxR * maxR;
  const vx = W / ZOOM / 2 + 10, vy = H / ZOOM / 2 + 10, p = S.p;
  for (const e of S.enemies){ if (e.hp <= 0 || (skip && skip.has(e.id))) continue;
    if (Math.abs(e.x - p.x) > vx || Math.abs(e.y - p.y) > vy) continue; const d = dist2(e.x, e.y, x, y); if (d < bd){ bd = d; best = e; } }
  return best;
}

// ----- 피해 -----
function damage(e, amt, o){
  if (e.hp <= 0) return;
  if (EXT && EXT.dmgMul) amt *= EXT.dmgMul(e, X);
  e.hp -= amt; e.hitT = 0.12; S.dmgDealt += amt;
  const p = S.p;
  const st = (o && o.stun) || 0;
  if (st >= 1 || (st > 0 && Math.random() < st)) e.stunT = Math.max(e.stunT, e.boss ? 0.2 : 0.6);
  else if (p.stun > 0 && Math.random() < p.stun){ e.stunT = Math.max(e.stunT, e.boss ? 0.15 : 0.45); if (Math.random() < 0.15) floatText(e.x, e.y - 20, '이의 있음!', '#ffe066'); }
  if (o && o.slow){ if (e.slowT <= 0) e.slowV = 0; e.slowT = 0.6; e.slowV = Math.max(e.slowV, o.slow); }
  if (o && o.kb && !e.boss){ const dx = e.x - (o.kx ?? p.x), dy = e.y - (o.ky ?? p.y), L = Math.hypot(dx, dy) || 1; e.kbx += dx / L * o.kb * 6; e.kby += dy / L * o.kb * 6; }
  if (S.texts.length < 40 && (amt >= 12 || Math.random() < 0.3)) floatText(e.x + rnd(-6, 6), e.y - e.r, Math.round(amt), e.boss ? '#ff9a9a' : '#ffffff');
  beep('hit');
}
function hurt(d){
  const p = S.p;
  if (p.iframe > 0 || S.over) return;
  const v = Math.max(1, d * (1 - Math.min(0.6, p.armor)));
  p.hp -= v; p.iframe = 0.45; S.shake = Math.max(S.shake, 0.15); beep('hurt');
  floatText(p.x, p.y - 30, '-' + Math.round(v), '#ff6b6b');
  if (p.hp <= 0){ p.hp = 0; endRun(false); }
}

// ----- 무기 발사 -----
function fireWeapon(w, dt){
  const p = S.p, s = statsOf(w);
  w.t -= dt;
  switch (w.key){
    case 'syringe': {
      if (w.t > 0) break; w.t = s.cd;
      if (s.ring){
        for (let i = 0; i < s.ring; i++){ const a = i / s.ring * Math.PI * 2 + S.t; shot('syringe', a, 520, s.dmg * 0.7, s.pierce, 6, 1.0); }
      }
      const used = new Set();
      for (let i = 0; i < s.n; i++){
        const e = nearest(p.x, p.y, 520, used) || nearest(p.x, p.y, 520);
        const a = e ? Math.atan2(e.y - p.y, e.x - p.x) + (i ? rnd(-0.08, 0.08) : 0) : Math.atan2(p.diry, p.dirx) + rnd(-0.3, 0.3);
        if (e) used.add(e.id);
        shot('syringe', a, 520, s.dmg, s.pierce, 6, 1.0);
      }
      break;
    }
    case 'lawbook': {
      if (w.t > 0) break; w.t = s.cd;
      const e = nearest(p.x, p.y, 400);
      const base = e ? Math.atan2(e.y - p.y, e.x - p.x) : Math.atan2(p.diry, p.dirx);
      for (let i = 0; i < s.n; i++){
        const a = base + (i - (s.n - 1) / 2) * (Math.PI * 2 / Math.max(3, s.n)) * (s.n > 1 ? 1 : 0);
        S.shots.push({ kind:'lawbook', x:p.x, y:p.y, vx:Math.cos(a) * 420, vy:Math.sin(a) * 420, dmg:s.dmg, r:s.size, life:2.6, back:false, t:0, stun:s.stun, hits:new Map(), spin:0 });
      }
      break;
    }
    case 'blueprint': {
      if (w.t > 0) break; w.t = s.cd;
      const vis = S.enemies.filter(e => Math.abs(e.x - p.x) < W / ZOOM / 2 && Math.abs(e.y - p.y) < H / ZOOM / 2);
      for (let i = 0; i < s.n; i++){
        const e = vis.length ? pick(vis) : null;
        const x = e ? e.x : p.x + rnd(-150, 150), y = e ? e.y : p.y + rnd(-150, 150);
        S.zones.push({ hostile:false, x, y, r:s.r, t:0.55, max:0.55, kind:'blue', dmg:s.dmg });
      }
      break;
    }
    case 'coin': {
      w.ang += s.spin * dt;
      for (let i = 0; i < s.n; i++){
        const a = w.ang + i / s.n * Math.PI * 2, x = p.x + Math.cos(a) * s.rad, y = p.y + Math.sin(a) * s.rad;
        for (const e of enemiesIn(x, y, 14)){
          const last = w.hitMap.get(e.id) || -9;
          if (S.t - last > 0.45){ w.hitMap.set(e.id, S.t); damage(e, s.dmg, { kb:s.kb, kx:p.x, ky:p.y }); }
        }
      }
      if (w.hitMap.size > 600) w.hitMap.clear();
      break;
    }
    case 'wifi': {
      if (w.t > 0) break; w.t = s.tick;
      for (const e of enemiesIn(p.x, p.y, s.r)) damage(e, s.dmg, { slow:s.slow });
      break;
    }
    case 'email': {
      if (w.t > 0) break; w.t = s.cd;
      for (let c = 0; c < s.n; c++){
        const hit = new Set(); let from = { x:p.x, y:p.y }, e = nearest(p.x, p.y, 380, hit);
        const pts = [[p.x, p.y]];
        for (let j = 0; j <= s.jumps && e; j++){
          hit.add(e.id); damage(e, s.dmg); pts.push([e.x, e.y]); from = e;
          e = nearest(from.x, from.y, 170, hit);
        }
        if (pts.length > 1) S.fx.push({ kind:'bolt', pts, t:0.22, max:0.22 });
      }
      break;
    }
    case 'stamp': {
      if (w.t > 0) break; w.t = s.cd;
      for (const e of enemiesIn(p.x, p.y, s.r)) damage(e, s.dmg, { kb:s.kb, stun:s.stun });
      S.fx.push({ kind:'ring', x:p.x, y:p.y, r:s.r, t:0.35, max:0.35, col:'#ff5a5a' }); S.shake = Math.max(S.shake, 0.08); beep('boom');
      break;
    }
    default: if (EXT && EXT.fire && EXT.fire[w.key]) EXT.fire[w.key](w, s, dt, X);
  }
}
function shot(kind, a, spd, dmg, pierce, r, life){
  S.shots.push({ kind, x:S.p.x, y:S.p.y, vx:Math.cos(a) * spd, vy:Math.sin(a) * spd, dmg, pierce, r, life, hit:new Set(), a });
}
function updateShots(dt){
  const p = S.p;
  for (let i = S.shots.length - 1; i >= 0; i--){
    const s = S.shots[i];
    s.life -= dt;
    if (s.kind === 'lawbook'){
      s.t += dt; s.spin += dt * 14;
      if (!s.back && s.t > 0.55) s.back = true;
      if (s.back){
        const dx = p.x - s.x, dy = p.y - s.y, L = Math.hypot(dx, dy) || 1;
        s.vx += dx / L * 1500 * dt; s.vy += dy / L * 1500 * dt;
        const v = Math.hypot(s.vx, s.vy); if (v > 520){ s.vx *= 520 / v; s.vy *= 520 / v; }
        if (L < 24) s.life = 0;
      } else { s.vx *= Math.pow(0.25, dt); s.vy *= Math.pow(0.25, dt); }
      s.x += s.vx * dt; s.y += s.vy * dt;
      for (const e of enemiesIn(s.x, s.y, s.r)){
        const last = s.hits.get(e.id) || -9;
        if (S.t - last > 0.35){ s.hits.set(e.id, S.t); damage(e, s.dmg, { stun:s.stun, kb:8, kx:s.x, ky:s.y }); }
      }
    } else if (EXT && EXT.shot && EXT.shot[s.kind]){ EXT.shot[s.kind](s, dt, X);
    } else {
      s.x += s.vx * dt; s.y += s.vy * dt;
      for (const e of enemiesIn(s.x, s.y, s.r)){
        if (s.hit.has(e.id)) continue;
        s.hit.add(e.id); damage(e, s.dmg, { kb:4, kx:s.x - s.vx, ky:s.y - s.vy }); s.pierce--;
        if (s.pierce <= 0){ s.life = 0; break; }
      }
    }
    if (s.life <= 0) S.shots.splice(i, 1);
  }
}
function updateZones(dt){
  const p = S.p;
  for (let i = S.zones.length - 1; i >= 0; i--){
    const z = S.zones[i]; z.t -= dt;
    if (z.t <= 0){
      if (!z.hostile){
        for (const e of enemiesIn(z.x, z.y, z.r)) damage(e, z.dmg, { kb:20, kx:z.x, ky:z.y });
        S.fx.push({ kind:'ring', x:z.x, y:z.y, r:z.r, t:0.3, max:0.3, col:'#ffa94d' }); burst(z.x, z.y, '#ffa94d', 8); beep('boom');
      } else if (z.kind === 'nag'){
        if (dist2(z.x, z.y, p.x, p.y) < z.r * z.r){ p.slowT = 2.2; p.slowV = 0.45; floatText(p.x, p.y - 34, '잔소리에 느려짐', '#ffb3b3'); }
        S.fx.push({ kind:'ring', x:z.x, y:z.y, r:z.r, t:0.35, max:0.35, col:'#c38bff' });
      } else if (z.kind === 'cut'){
        if (dist2(z.x, z.y, p.x, p.y) < (z.r + p.r * 0.5) ** 2) { p.iframe = 0; hurt(z.dmg); }
        S.fx.push({ kind:'ring', x:z.x, y:z.y, r:z.r, t:0.3, max:0.3, col:'#ff4d4d' }); burst(z.x, z.y, '#ff4d4d', 8);
      }
      S.zones.splice(i, 1);
    }
  }
}
function updateEBullets(dt){
  const p = S.p;
  for (let i = S.ebullets.length - 1; i >= 0; i--){
    const b = S.ebullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (dist2(b.x, b.y, p.x, p.y) < (b.r + p.r * 0.6) ** 2){ hurt(b.dmg); b.life = 0; }
    if (b.life <= 0) S.ebullets.splice(i, 1);
  }
}

// ----- 줍기 -----
function dropGem(x, y, v){
  if (S.gems.length > 320){ const g = S.gems[(Math.random() * S.gems.length) | 0]; g.v += v; return; }
  S.gems.push({ x:x + rnd(-4, 4), y:y + rnd(-4, 4), v, pull:false, vx:0, vy:0 });
}
function pickups(dt){
  const p = S.p, mr2 = p.magnet * p.magnet;
  for (let i = S.gems.length - 1; i >= 0; i--){
    const g = S.gems[i], d2 = dist2(g.x, g.y, p.x, p.y);
    if (!g.pull && d2 < mr2) g.pull = true;
    if (g.pull){
      const dx = p.x - g.x, dy = p.y - g.y, L = Math.sqrt(d2) || 1, sp = 260 + (g.sp = (g.sp || 0) + dt * 900);
      g.x += dx / L * sp * dt; g.y += dy / L * sp * dt;
      if (L < p.r + 6){ S.gems.splice(i, 1); gainXp(g.v); beep('gem'); }
    }
  }
  for (let i = S.items.length - 1; i >= 0; i--){
    const it = S.items[i];
    if (dist2(it.x, it.y, p.x, p.y) < (p.r + 18) ** 2){
      S.items.splice(i, 1);
      if (it.kind === 'coffee'){ p.hp = Math.min(p.maxhp, p.hp + 30); floatText(p.x, p.y - 34, '☕ +30', '#69db7c'); }
      if (it.kind === 'magnet'){ for (const g of S.gems) g.pull = true; floatText(p.x, p.y - 34, '🪪 실적 전부 회수!', '#7fe0ff'); }
      if (it.kind === 'chest'){ S.chestLv++; floatText(p.x, p.y - 34, '💰 성과급!', '#f4c542'); }
    }
  }
}
function gainXp(v){
  const p = S.p; p.xp += v * p.xpMul;
  while (p.xp >= need(p.lv)){ p.xp -= need(p.lv); p.lv++; S.pendingLv++; checkPromo(); }
}
function checkPromo(){
  const p = S.p; let g = 0; for (let i = 0; i < PROMO_LV.length; i++) if (p.lv >= PROMO_LV[i]) g = i;
  if (g > p.grade){
    p.grade = g; p.hp = Math.min(p.maxhp, p.hp + p.maxhp * 0.3);
    banner('🎖️ 승진! ' + S.J.ranks[g], '모든 공격 +5% · 체력 30% 회복', '#f4c542'); beep('promo');
    burst(p.x, p.y, S.J.col, 24);
  }
}

// ----- 효과 -----
function burst(x, y, col, n){
  if (S.fx.length > 260) return;
  for (let i = 0; i < n; i++){ const a = Math.random() * Math.PI * 2, v = rnd(40, 180); S.fx.push({ kind:'p', x, y, vx:Math.cos(a) * v, vy:Math.sin(a) * v, t:rnd(0.25, 0.5), max:0.5, col }); }
}
function floatText(x, y, s, col){ S.texts.push({ x, y, s:String(s), col, t:0.8 }); }
function updateFx(dt){
  for (let i = S.fx.length - 1; i >= 0; i--){ const f = S.fx[i]; f.t -= dt; if (f.kind === 'p'){ f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9; } if (f.t <= 0) S.fx.splice(i, 1); }
  for (let i = S.texts.length - 1; i >= 0; i--){ const t = S.texts[i]; t.t -= dt; t.y -= 30 * dt; if (t.t <= 0) S.texts.splice(i, 1); }
  // 가끔 진상이 한마디
  S.quoteT -= dt;
  if (S.quoteT <= 0 && S.enemies.length){
    S.quoteT = rnd(2.5, 5);
    const e = pick(S.enemies); if (!e.boss && QUOTE[e.type]) say(e, pick(QUOTE[e.type]));
  }
}

// ================= 레벨업 (3개 중 1개) =================
function choices(){
  const pool = [], p = S.p, J = S.J;
  const nW = S.weapons.length, nP = Object.keys(S.passives).length;
  for (const w of S.weapons){
    const D = WEAPONS[w.key];
    if (w.lv >= 5 && !w.evo && S.passives[D.pair]) pool.push({ type:'evo', key:w.key, w:100 });
    else if (w.lv < 5) pool.push({ type:'wup', key:w.key, w:(D.job === J.key ? 3.2 : 2.4) });
  }
  if (nW < SLOT_MAX) for (const k in WEAPONS) if (!weaponOf(k) && !(WEAPONS[k].only && WEAPONS[k].job !== J.key)) pool.push({ type:'wnew', key:k, w:1.4 });
  for (const k in PASSIVES){
    const lv = S.passives[k] || 0;
    if (lv >= PASSIVES[k].max) continue;
    if (!lv && nP >= SLOT_MAX) continue;
    // 진화 짝이 맞는 장비는 조금 더 자주
    const pairHit = S.weapons.some(w => WEAPONS[w.key].pair === k);
    pool.push({ type:'pup', key:k, w:lv ? 1.6 : (pairHit ? 1.6 : 1.1) });
  }
  const out = [];
  const evo = pool.filter(c => c.type === 'evo'); if (evo.length) out.push(evo[0]);
  const rest = pool.filter(c => c.type !== 'evo' && !out.includes(c));
  while (out.length < 3 && rest.length){
    let tot = 0; for (const c of rest) tot += c.w;
    let r = Math.random() * tot, idx = 0;
    for (; idx < rest.length; idx++){ r -= rest[idx].w; if (r <= 0) break; }
    out.push(rest.splice(Math.min(idx, rest.length - 1), 1)[0]);
  }
  if (!out.length) out.push({ type:'snack', key:'snack' });
  return out;
}
function cardInfo(c){
  const J = S.J;
  if (c.type === 'evo'){ const D = WEAPONS[c.key]; return { ic:'🌟', nm:D.evoName, tag:'진화', tagc:'job', ds:D.name + ' + ' + PASSIVES[D.pair].name + ' → ' + D.evoDesc, evo:true }; }
  if (c.type === 'wup'){ const D = WEAPONS[c.key], w = weaponOf(c.key); return { ic:D.icon, nm:D.name + ' Lv' + (w.lv + 1), tag:D.job === J.key ? '직업 특기' : '', tagc:'job', ds:D.desc[w.lv] + (w.lv + 1 === 5 ? ' · 최대 레벨 (' + PASSIVES[D.pair].icon + PASSIVES[D.pair].name + '와 함께면 진화)' : '') }; }
  if (c.type === 'wnew'){ const D = WEAPONS[c.key]; const owner = D.job ? JOBS.find(j => j.key === D.job).name + ' 기술' : '공통'; return { ic:D.icon, nm:D.name, tag:'새 무기', tagc:'new', ds:D.desc[0] + ' (' + owner + ')' }; }
  if (c.type === 'pup'){ const P = PASSIVES[c.key], lv = S.passives[c.key] || 0; return { ic:P.icon, nm:P.name + (lv ? ' Lv' + (lv + 1) : ''), tag:lv ? '' : '새 장비', tagc:'new', ds:P.desc }; }
  return { ic:'🍗', nm:'야식', tag:'', ds:'체력 40 회복' };
}
function applyChoice(c){
  const p = S.p;
  if (c.type === 'evo'){ const w = weaponOf(c.key); w.evo = true; banner('🌟 진화! ' + WEAPONS[c.key].evoName, WEAPONS[c.key].evoDesc, '#f4c542'); beep('promo'); }
  else if (c.type === 'wup') weaponOf(c.key).lv++;
  else if (c.type === 'wnew') addWeapon(c.key);
  else if (c.type === 'pup'){ S.passives[c.key] = (S.passives[c.key] || 0) + 1; PASSIVES[c.key].apply(p); }
  else p.hp = Math.min(p.maxhp, p.hp + 40);
  renderSlots();
}
let curChoices = [], curChest = false;
function openLevelUp(chest){
  uiOpen = true; curChest = chest; stick.on = false;
  curChoices = choices();
  if (BOT){ applyChoice(curChoices[0]); finishLevelUp(); return; }
  $('lvTitle').textContent = chest ? '💰 성과급 상자!' : '레벨 업! Lv ' + (S.p.lv - S.pendingLv + 1);
  const box = $('cards'); box.innerHTML = '';
  curChoices.forEach((c, i) => {
    const info = cardInfo(c), b = document.createElement('button');
    b.className = 'card' + (info.evo ? ' evo' : '');
    b.innerHTML = '<span class="ic">' + info.ic + '</span><span><span class="nm">' + info.nm + '</span>' + (info.tag ? '<span class="tag ' + (info.tagc || '') + '">' + info.tag + '</span>' : '') + '<br><span class="ds">' + info.ds + '</span></span>';
    b.onclick = () => { applyChoice(c); finishLevelUp(); };
    box.appendChild(b);
  });
  const rb = $('rerollBtn');
  rb.textContent = '다시 뽑기 (' + S.rerolls + '번 남음)'; rb.disabled = S.rerolls <= 0; rb.style.opacity = S.rerolls > 0 ? 1 : 0.4;
  $('lvup').hidden = false; beep('lv');
}
$('rerollBtn').onclick = () => { if (S.rerolls <= 0) return; S.rerolls--; openLevelUp(curChest); };
function finishLevelUp(){
  if (curChest) S.chestLv--; else S.pendingLv--;
  $('lvup').hidden = true; uiOpen = false; last = performance.now();
}

// ================= 화면 =================
function renderSlots(){
  const el = $('slots'); el.innerHTML = '';
  for (const w of S.weapons){ const D = WEAPONS[w.key], s = document.createElement('span'); s.textContent = D.icon + (w.evo ? '★' : w.lv); if (w.evo) s.className = 'evo'; el.appendChild(s); }
  for (const k in S.passives){ const s = document.createElement('span'); s.textContent = PASSIVES[k].icon + S.passives[k]; el.appendChild(s); }
}
function buildList(){
  const parts = [];
  for (const w of S.weapons){ const D = WEAPONS[w.key]; parts.push('<span' + (w.evo ? ' class="evo"' : '') + '>' + D.icon + ' ' + (w.evo ? D.evoName : D.name + ' Lv' + w.lv) + '</span>'); }
  for (const k in S.passives) parts.push('<span>' + PASSIVES[k].icon + ' ' + PASSIVES[k].name + ' Lv' + S.passives[k] + '</span>');
  return parts.join('');
}
function clockText(t){
  const mins = 11 * 60 + Math.floor(t / RUN_SEC * 420); // 11:00 → 18:00
  let h = Math.floor(mins / 60), m = mins % 60; const ap = h < 12 ? '오전' : '오후'; if (h > 12) h -= 12;
  return ap + ' ' + h + ':' + String(m).padStart(2, '0');
}
function hudUpdate(){
  const p = S.p;
  $('xpfill').style.width = (p.xp / need(p.lv) * 100).toFixed(1) + '%';
  $('lvl').textContent = 'Lv ' + p.lv + ' · ' + S.J.ranks[p.grade];
  $('clockT').textContent = clockText(S.t);
  const left = Math.max(0, RUN_SEC - S.t);
  $('leftT').textContent = '퇴근까지 ' + Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0');
  $('killN').textContent = S.kills;
}

function draw(){
  const p = S.p;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#1d1924'; ctx.fillRect(0, 0, W, H);
  let sx = 0, sy = 0; if (S.shake > 0){ sx = rnd(-5, 5) * S.shake * 4; sy = rnd(-5, 5) * S.shake * 4; }
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(ZOOM, ZOOM); ctx.translate(-p.x, -p.y);
  const vw = W / ZOOM / 2 + 80, vh = H / ZOOM / 2 + 80;
  const inView = (x, y) => Math.abs(x - p.x) < vw && Math.abs(y - p.y) < vh;
  drawFloor(p.x - vw, p.y - vh, p.x + vw, p.y + vh);

  // 바닥 경고·폭격 표시
  for (const z of S.zones){
    const k = 1 - z.t / z.max;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
    if (z.hostile){ ctx.fillStyle = z.kind === 'nag' ? 'rgba(195,139,255,' + (0.12 + k * 0.2) + ')' : 'rgba(255,60,60,' + (0.15 + k * 0.3) + ')'; ctx.fill(); ctx.strokeStyle = z.kind === 'nag' ? '#c38bff' : '#ff4d4d'; ctx.lineWidth = 2; ctx.stroke(); }
    else { ctx.fillStyle = 'rgba(255,169,77,' + (0.08 + k * 0.18) + ')'; ctx.fill(); ctx.strokeStyle = 'rgba(255,169,77,0.8)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📐', z.x, z.y - 40 * (1 - k) + 8); }
  }
  if (EXT && EXT.drawUnder) EXT.drawUnder(ctx, X);
  // 오라
  const wf = weaponOf('wifi');
  if (wf){ const s = statsOf(wf); ctx.beginPath(); ctx.arc(p.x, p.y, s.r, 0, Math.PI * 2); ctx.fillStyle = wf.evo ? 'rgba(177,151,252,0.16)' : 'rgba(177,151,252,0.10)'; ctx.fill(); ctx.strokeStyle = 'rgba(177,151,252,0.45)'; ctx.lineWidth = 1.5; ctx.stroke(); }

  // 실적(경험치)
  for (const g of S.gems){ if (!inView(g.x, g.y)) continue; ctx.fillStyle = g.v >= 5 ? '#ff9a2e' : g.v >= 3 ? '#69db7c' : '#7fe0ff'; ctx.beginPath(); ctx.moveTo(g.x, g.y - 6); ctx.lineTo(g.x + 4.5, g.y); ctx.lineTo(g.x, g.y + 6); ctx.lineTo(g.x - 4.5, g.y); ctx.closePath(); ctx.fill(); }
  for (const it of S.items){ ctx.font = (it.kind === 'chest' ? 34 : 22) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(it.kind === 'chest' ? '💰' : it.kind === 'coffee' ? '☕' : '🪪', it.x, it.y + Math.sin(S.t * 4) * 3); }

  // 적
  const list = S.enemies.filter(e => inView(e.x, e.y)).sort((a, b) => a.y - b.y);
  for (const e of list) drawEnemy(e);

  // 플레이어
  drawPlayer();

  // 투사체
  for (const s of S.shots){
    if (!inView(s.x, s.y)) continue;
    if (s.kind === 'lawbook'){ ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.spin); ctx.fillStyle = '#c92a2a'; ctx.fillRect(-s.r * 0.7, -s.r * 0.9, s.r * 1.4, s.r * 1.8); ctx.fillStyle = '#ffe066'; ctx.fillRect(-s.r * 0.7, -s.r * 0.9, s.r * 0.3, s.r * 1.8); ctx.restore(); }
    else if (EXT && EXT.drawShot && EXT.drawShot[s.kind]) EXT.drawShot[s.kind](ctx, s, X);
    else { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.fillStyle = '#e7f5ff'; ctx.fillRect(-9, -2.5, 14, 5); ctx.fillStyle = '#7fe0ff'; ctx.fillRect(-9, -2.5, 6, 5); ctx.fillStyle = '#adb5bd'; ctx.fillRect(5, -0.8, 6, 1.6); ctx.restore(); }
  }
  // 동전
  const cw = weaponOf('coin');
  if (cw){ const s = statsOf(cw); for (let i = 0; i < s.n; i++){ const a = cw.ang + i / s.n * Math.PI * 2, x = p.x + Math.cos(a) * s.rad, y = p.y + Math.sin(a) * s.rad; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = '#f4c542'; ctx.fill(); ctx.strokeStyle = '#9a6608'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#9a6608'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('₩', x, y + 0.5); } }
  if (EXT && EXT.draw) EXT.draw(ctx, X);
  // 적 탄
  for (const b of S.ebullets){ if (!inView(b.x, b.y)) continue; ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x - 7, b.y - 9, 14, 18); ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 2; ctx.strokeRect(b.x - 7, b.y - 9, 14, 18); ctx.fillStyle = '#ff4d4d'; ctx.fillRect(b.x - 4, b.y - 5, 8, 2); }
  // 효과
  for (const f of S.fx){
    const k = f.t / f.max;
    if (f.kind === 'p'){ ctx.globalAlpha = k; ctx.fillStyle = f.col; ctx.fillRect(f.x - 2, f.y - 2, 4, 4); }
    else if (f.kind === 'ring'){ ctx.globalAlpha = k; ctx.strokeStyle = f.col; ctx.lineWidth = 4 * k + 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.05 - k * 0.25), 0, Math.PI * 2); ctx.stroke(); }
    else if (f.kind === 'bolt'){ ctx.globalAlpha = k; ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 3; ctx.beginPath(); f.pts.forEach((q, i) => i ? ctx.lineTo(q[0] + rnd(-3, 3), q[1] + rnd(-3, 3)) : ctx.moveTo(q[0], q[1])); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  // 말풍선
  ctx.font = '13px Jua, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const e of list){
    if (!(e.sayT > 0) || !e.say) continue;
    const tw = ctx.measureText(e.say).width + 14, y = e.y - e.r - (e.boss ? 34 : 22);
    ctx.fillStyle = e.boss ? 'rgba(120,20,20,0.9)' : 'rgba(255,255,255,0.92)'; roundRect(e.x - tw / 2, y - 11, tw, 22, 8); ctx.fill();
    ctx.fillStyle = e.boss ? '#fff' : '#222'; ctx.fillText(e.say, e.x, y + 1);
  }
  // 숫자
  ctx.font = '14px Jua, sans-serif';
  for (const t of S.texts){ ctx.globalAlpha = Math.min(1, t.t * 2); ctx.fillStyle = '#000'; ctx.fillText(t.s, t.x + 1, t.y + 1); ctx.fillStyle = t.col; ctx.fillText(t.s, t.x, t.y); }
  ctx.globalAlpha = 1;
  ctx.restore();

  // 화면 밖 보스 방향 표시
  if (S.bossAlive){ drawBossUI(S.bossAlive); }
  // 배너
  if (S.banner){
    const b = S.banner, a = Math.min(1, b.t * 2, (2.6 - b.t) * 4);
    ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H * 0.3 - 34, W, 70);
    ctx.font = '26px Jua, sans-serif'; ctx.fillStyle = b.col; ctx.fillText(b.title, W / 2, H * 0.3 - 8);
    ctx.font = '15px Jua, sans-serif'; ctx.fillStyle = '#eee'; ctx.fillText(b.sub, W / 2, H * 0.3 + 18);
    ctx.globalAlpha = 1;
  }
  // 조이스틱
  if (stick.on){
    ctx.globalAlpha = 0.5; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 48, 0, Math.PI * 2); ctx.stroke();
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, L = Math.hypot(dx, dy), k = L > 48 ? 48 / L : 1;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(stick.ox + dx * k, stick.oy + dy * k, 20, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  // 야근 러시 표시
  if (S.overtimeT > 0){ ctx.fillStyle = 'rgba(60,20,90,0.18)'; ctx.fillRect(0, 0, W, H); }
}
function roundRect(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function hash(a, b){ let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function drawFloor(x0, y0, x1, y1){
  const T = 96;
  const i0 = Math.floor(x0 / T), i1 = Math.floor(x1 / T), j0 = Math.floor(y0 / T), j1 = Math.floor(y1 / T);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++){
    ctx.fillStyle = (i + j) & 1 ? '#262030' : '#2a2335'; ctx.fillRect(i * T, j * T, T, T);
    const h = hash(i, j);
    if (h < 0.07){ // 책상
      ctx.fillStyle = '#4a3a2c'; ctx.fillRect(i * T + 18, j * T + 30, 60, 30); ctx.fillStyle = '#5b4a38'; ctx.fillRect(i * T + 18, j * T + 30, 60, 6);
      ctx.fillStyle = '#1b1b22'; ctx.fillRect(i * T + 36, j * T + 18, 24, 15); ctx.fillStyle = '#4aa3ff'; ctx.globalAlpha = 0.5; ctx.fillRect(i * T + 38, j * T + 20, 20, 10); ctx.globalAlpha = 1;
    } else if (h < 0.10){ ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🪴', i * T + 48, j * T + 48); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = i0; i <= i1 + 1; i++){ ctx.moveTo(i * T, j0 * T); ctx.lineTo(i * T, (j1 + 1) * T); }
  for (let j = j0; j <= j1 + 1; j++){ ctx.moveTo(i0 * T, j * T); ctx.lineTo((i1 + 1) * T, j * T); }
  ctx.stroke();
}
function drawEnemy(e){
  const sz = e.boss ? e.r * 2.6 : e.r * 2.5;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.85, e.r * 0.9, e.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  if (e.boss && e.dash && e.dash.phase === 0){ ctx.strokeStyle = 'rgba(255,60,60,0.7)'; ctx.lineWidth = e.r * 1.2; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.dash.dx * 560 * 0.55, e.y + e.dash.dy * 560 * 0.55); ctx.stroke(); }
  ctx.save(); ctx.translate(e.x, e.y + Math.sin(e.ph) * 1.5);
  if (e.face < 0) ctx.scale(-1, 1);
  if (e.hitT > 0) ctx.globalAlpha = 0.55;
  if (ok(e.img)) ctx.drawImage(e.img, -sz / 2, -sz / 2 - e.r * 0.15, sz, sz);
  else { ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  if (e.stunT > 0){ ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💫', e.x, e.y - e.r - 6); }
  if (!e.boss && e.hp < e.maxhp && e.maxhp > 25){ ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - 14, e.y - e.r - 8, 28, 4); ctx.fillStyle = '#ff6b6b'; ctx.fillRect(e.x - 14, e.y - e.r - 8, 28 * Math.max(0, e.hp / e.maxhp), 4); }
}
function drawPlayer(){
  const p = S.p, im = img('../pixel/' + S.J.key + '_' + p.grade + '.png'), sz = 58 + p.grade * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 22, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(p.x, p.y + (p.moving ? Math.abs(Math.sin(p.walk)) * -3 : 0));
  if (p.face < 0) ctx.scale(-1, 1);
  if (p.iframe > 0 && Math.floor(p.iframe * 20) % 2) ctx.globalAlpha = 0.45;
  if (ok(im)) ctx.drawImage(im, -sz / 2, -sz / 2 - 4, sz, sz); else { ctx.fillStyle = S.J.col; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  // 체력 바
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(p.x - 22, p.y + 28, 44, 6);
  ctx.fillStyle = p.hp / p.maxhp > 0.35 ? '#69db7c' : '#ff6b6b'; ctx.fillRect(p.x - 22, p.y + 28, 44 * p.hp / p.maxhp, 6);
  if (p.slowT > 0){ ctx.font = '12px Jua, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#c38bff'; ctx.fillText('느려짐', p.x, p.y + 44); }
}
function drawBossUI(e){
  const top = 86 + (parseInt(getComputedStyle($('slots')).height) || 0);
  const bw = Math.min(360, W - 40), x = (W - bw) / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, top, bw, 12);
  ctx.fillStyle = '#ff4d4d'; ctx.fillRect(x, top, bw * Math.max(0, e.hp / e.maxhp), 12);
  ctx.font = '13px Jua, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff'; ctx.fillText(e.boss.name, W / 2, top + 14);
  const dx = (e.x - S.p.x) * ZOOM, dy = (e.y - S.p.y) * ZOOM;
  if (Math.abs(dx) > W / 2 - 20 || Math.abs(dy) > H / 2 - 20){
    const a = Math.atan2(dy, dx), R = Math.min(W, H) / 2 - 36;
    const ax = W / 2 + Math.cos(a) * R, ay = H / 2 + Math.sin(a) * R;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}

// ================= 흐름 =================
let last = 0, raf = 0, hudT = 0;
function loop(now){
  raf = requestAnimationFrame(loop);
  if (!running) return;
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused && !uiOpen && !S.over) update(dt);
  if (S) draw();
  hudT -= dt; if (hudT <= 0 && S){ hudT = 0.1; hudUpdate(); }
}
function startRun(){
  audio();
  newRun(jobSel);
  $('title').hidden = true; $('result').hidden = true; $('pause').hidden = true; $('lvup').hidden = true; $('hud').hidden = false;
  running = true; paused = false; uiOpen = false; last = performance.now();
  renderSlots(); hudUpdate();
  banner('🏢 오전 11시 출근', '오후 6시까지 버티면 칼퇴!', '#f4c542');
  if (!raf) raf = requestAnimationFrame(loop);
}
function endRun(win){
  S.over = true; S.win = win;
  const best = loadBest(), k = S.J.key, prev = best[k] || 0;
  if (S.t > prev) best[k] = Math.min(RUN_SEC, S.t);
  try { localStorage.setItem('kts_best_v1', JSON.stringify(best)); } catch(e){}
  // 직원 경험치 저장 (테스트용 자동 조종 중에는 저장하지 않음)
  lastGain = null;
  if (STAFF() && !BOT){ try { lastGain = STAFF().addRun(S.J.key, { mode:'survivor', sec:Math.min(RUN_SEC, S.t), kills:S.kills, win, grade:S.p.grade }); } catch(e){} }
  setTimeout(() => {
    $('resTitle').textContent = win ? '🎉 칼퇴 성공!' : '😵 야근 확정…';
    $('resSub').textContent = win ? S.J.ranks[S.p.grade] + '(으)로 오후 6시 정각 퇴근' : clockText(S.t) + '에 쓰러짐 · ' + S.J.ranks[S.p.grade];
    const left = Math.max(0, RUN_SEC - S.t);
    $('resStats').innerHTML = '<div>버틴 시간<b>' + Math.floor(S.t / 60) + '분 ' + Math.floor(S.t % 60) + '초</b></div>' +
      '<div>처리한 진상<b>' + S.kills + '</b></div><div>레벨<b>' + S.p.lv + '</b></div>' +
      '<div>' + (win ? '최고 기록' : '퇴근까지 남은 시간') + '<b>' + (win ? '칼퇴' : Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0')) + '</b></div>';
    $('buildR').innerHTML = buildList();
    const g = lastGain, rs = $('resStaff');
    if (rs){ rs.hidden = !g; if (g) rs.innerHTML = '👔 ' + S.J.name + ' 직원 경험치 <b>+' + g.gain + '</b> · ' + (g.ups ? 'Lv ' + g.before + ' → <b>Lv ' + g.after + '</b> 🎉' : 'Lv ' + g.after) +
      (g.after < STAFF().CONF.maxLv ? ' <span>(' + g.xp + ' / ' + g.need + ')</span>' : ' <span>(최고 레벨)</span>') + (g.saved ? '' : '<br><span>저장하지 못했어요 (브라우저 저장 공간을 확인해 주세요)</span>'); }
    $('result').hidden = false; $('hud').hidden = true;
  }, win ? 300 : 700);
}
function loadBest(){ try { return JSON.parse(localStorage.getItem('kts_best_v1')) || {}; } catch(e){ return {}; } }
function togglePause(){
  if (!running || !S || S.over || uiOpen && !paused) return;
  paused = !paused; $('pause').hidden = !paused;
  if (paused){ $('buildP').innerHTML = buildList(); stick.on = false; } else last = performance.now();
}
$('pauseBtn').onclick = togglePause;
$('resumeBtn').onclick = togglePause;
$('soundBtn').onclick = () => { soundOn = !soundOn; $('soundBtn').textContent = soundOn ? '소리 켜짐' : '소리 꺼짐'; };
$('quitBtn').onclick = () => { paused = false; running = false; $('pause').hidden = true; $('hud').hidden = true; showTitle(); };
$('againBtn').onclick = startRun;
$('toTitleBtn').onclick = () => { running = false; $('result').hidden = true; showTitle(); };
$('startBtn').onclick = startRun;
document.addEventListener('visibilitychange', () => { if (document.hidden && running && S && !S.over && !paused && !uiOpen) togglePause(); });

function showTitle(){
  $('title').hidden = false;
  const box = $('jobs'); box.innerHTML = '';
  const best = loadBest();
  JOBS.forEach((J, i) => {
    const b = document.createElement('button'); b.className = 'job' + (i === jobSel ? ' on' : ''); b.style.setProperty('--c', J.col);
    const st = STAFF() && STAFF().get(J.key);
    b.innerHTML = '<img src="../pixel/' + J.key + '_4.png" alt="">' + J.name + (best[J.key] >= RUN_SEC ? ' ✅' : '') + (st ? '<small class="slv">Lv ' + st.lv + '</small>' : '');
    b.onclick = () => { jobSel = i; showTitle(); };
    box.appendChild(b);
  });
  const J = JOBS[jobSel], D = WEAPONS[J.start], bt = best[J.key];
  $('jobInfo').innerHTML = '<b>' + J.name + '</b> · ' + J.ranks[0] + ' → ' + J.ranks[4] + '<br>시작 무기: ' + D.icon + ' ' + D.name + ' — ' + D.desc[0] +
    '<br>직업 특성: ' + J.trait + '<br>최고 기록: ' + (bt ? (bt >= RUN_SEC ? '칼퇴 성공 ✅' : clockText(bt) + '까지 버팀') : '아직 없음') + staffLine(J);
}
function staffLine(J){
  const K = STAFF(); if (!K) return '';
  const st = K.get(J.key), B = K.bonus(J.key, 'survivor'); if (!st) return '';
  return '<br>직원 레벨: <b>Lv ' + st.lv + '</b> · 공격 +' + Math.round((B.might - 1) * 100) + '% · 체력 +' + B.hp +
    (B.item ? '<br>디펜스 비품: ' + B.item.icon + ' ' + B.item.name + ' +' + B.item.lv + ' (공격력 효과 절반 적용)' : '');
}
showTitle();
JOBS.forEach(J => { for (let g = 0; g < 5; g++) img('../pixel/' + J.key + '_' + g + '.png'); });
for (const k in ENEMY) img('../mob/' + ENEMY[k].img + '.png');
for (const b of BOSSES) img('../mob/' + b.img + '.png');

// 테스트용 (자동 조종·빠른 시뮬레이션). 게임 화면에서는 쓰지 않음
window.KTS = {
  get S(){ return S; }, JOBS, WEAPONS, PASSIVES,
  sim(jobIdx, seconds, step){ jobSel = jobIdx; newRun(jobIdx); running = false; BOT = autoBot; const dt = step || 1 / 30;
    const log = []; let nextLog = 30;
    while (S.t < seconds && !S.over){ update(dt); if (uiOpen) uiOpen = false; if (S.t >= nextLog){ nextLog += 30; log.push([Math.round(S.t), S.p.lv, S.kills, Math.round(S.p.hp), S.enemies.length, S.bossAlive ? 'B' + Math.round(S.bossAlive.hp) : '-']); } }
    BOT = null; return { log:log.map(a => a.join('/')).join(' '), t:Math.round(S.t), over:S.over, win:S.win, lv:S.p.lv, kills:S.kills, hp:Math.round(S.p.hp), grade:S.p.grade, build:S.weapons.map(w => w.key + (w.evo ? '*' : w.lv)).join(' ') + ' | ' + Object.entries(S.passives).map(e => e.join('')).join(' ') }; },
  start(jobIdx){ jobSel = jobIdx || 0; startRun(); },
  frame(dt){ if (!paused && !uiOpen && !S.over) update(dt); draw(); hudUpdate(); },
};
function autoBot(){
  // 사람처럼: 가까이 붙으면 피하고, 여유 있으면 실적을 주우러 가고, 아니면 크게 원을 그리며 돎
  const p = S.p; let fx = 0, fy = 0, danger = 0;
  for (const e of S.enemies){ const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy + 1, R = e.boss ? 200 : 105; if (d2 < R * R){ const w = (e.boss ? 4 : 1) / d2; fx += dx * w; fy += dy * w; danger += e.boss ? 3 : 1; } }
  for (const b of S.ebullets){ const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy + 1; if (d2 < 120 * 120){ fx += dx * 4 / d2; fy += dy * 4 / d2; danger += 2; } }
  for (const z of S.zones) if (z.hostile){ const dx = p.x - z.x, dy = p.y - z.y, d2 = dx * dx + dy * dy + 1; if (d2 < (z.r + 30) ** 2){ fx += dx * 10 / d2; fy += dy * 10 / d2; danger += 3; } }
  let tx = 0, ty = 0;
  let g = null, gd = 320 * 320;
  for (const q of S.gems){ const d = dist2(q.x, q.y, p.x, p.y); if (d < gd){ gd = d; g = q; } }
  for (const it of S.items){ const d = dist2(it.x, it.y, p.x, p.y) * 0.3; if (d < gd){ gd = d; g = it; } }
  if (g){ const gx = g.x - p.x, gy = g.y - p.y, gl = Math.hypot(gx, gy) || 1; tx = gx / gl; ty = gy / gl; }
  else { const a = S.t * 0.35; tx = Math.cos(a); ty = Math.sin(a); }
  const L = Math.hypot(fx, fy);
  let dx, dy;
  if (danger && L > 0){ const k = Math.min(1, danger / 3); dx = fx / L * k + tx * (1 - k) * 0.6; dy = fy / L * k + ty * (1 - k) * 0.6; }
  else { dx = tx; dy = ty; }
  const l2 = Math.hypot(dx, dy) || 1; return [dx / l2, dy / l2];
}
})();
