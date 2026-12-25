// 칼퇴 서바이버 — 디펜스에서 온 7직업 (경찰·소방관·공무원·군인·기자·요리사·택배기사)
// 새 파일. game.js 보다 먼저 불러오면 game.js 가 직업 목록·무기 목록에 합침 (없으면 기존 5직업 그대로)
// 각 직업 무기는 디펜스 스킬을 서바이버식으로 옮긴 것
//   경찰 피해 증폭 → 단속 딱지(맞은 진상이 모든 공격에 더 아프게)   소방관 범위+밀기 → 소화기 분사(부채꼴로 밀어냄)
//   공무원 아군 지원 → 민원 창구(잠깐 같이 싸워 주는 창구 설치)       군인 강한 한 방 → 집중 포격(가장 튼튼한 진상에 큰 한 방)
//   기자 2명 동시 → 특종 플래시(가까운 2명을 동시에 찍고 잠깐 멈춤)  요리사 범위+둔화 → 끓는 국물(웅덩이에 들어오면 느려지고 데미지)
//   택배기사 초고속+밀기 → 총알 배송(가까운 진상 쪽으로 아주 빠른 상자, 관통·밀기)
// 직업 무기는 그 직업으로 시작하고, 기존 5직업 무기처럼 다른 직업도 레벨업 때 '새 무기'로 고를 수 있음
(function(){
'use strict';
const TAU = Math.PI * 2;
const vis = (X, e, pad) => Math.abs(e.x - X.S.p.x) < X.W / X.ZOOM / 2 + (pad || 0) && Math.abs(e.y - X.S.p.y) < X.H / X.ZOOM / 2 + (pad || 0);
function aimAngle(X, maxR){ const p = X.S.p, e = X.nearest(p.x, p.y, maxR || 520); return e ? Math.atan2(e.y - p.y, e.x - p.x) : Math.atan2(p.diry, p.dirx); }
// 곧게 날아가는 투사체 (맞으면 onHit)
function straight(s, dt, X, onHit){
  s.x += s.vx * dt; s.y += s.vy * dt;
  for (const e of X.enemiesIn(s.x, s.y, s.r)){
    if (s.hit.has(e.id)) continue;
    s.hit.add(e.id); onHit(e);
    if (--s.pierce <= 0){ s.life = 0; break; }
  }
}
function pushShot(X, kind, x, y, a, spd, o){
  X.S.shots.push(Object.assign({ kind, x, y, vx:Math.cos(a) * spd, vy:Math.sin(a) * spd, r:7, life:1.2, pierce:1, hit:new Set(), a }, o));
}

const JOBS = [
  { key:'police', name:'경찰', col:'#5c8dff', start:'ticket', ranks:['순경','경사','경위','총경','치안총감'],
    trait:'이동 속도 +8% · 공격 쿨타임 -5% (순찰)', apply:p => { p.speed *= 1.08; p.cd -= 0.05; } },
  { key:'fire', name:'소방관', col:'#ff6b6b', start:'extin', ranks:['소방사','소방교','소방위','소방정','소방총감'],
    trait:'최대 체력 +30 · 받는 피해 -5%', apply:p => { p.maxhp += 30; p.hp += 30; p.armor += 0.05; } },
  { key:'civil', name:'공무원', col:'#20c997', start:'desk', ranks:['9급 주무관','7급 주사보','5급 사무관','3급 국장','장관'],
    trait:'받는 피해 -12% (철밥통)', apply:p => { p.armor += 0.12; } },
  { key:'soldier', name:'군인', col:'#a9e34b', start:'shell', ranks:['이등병','병장','대위','대령','★5 원수'],
    trait:'공격력 +10%', apply:p => { p.might += 0.10; } },
  { key:'reporter', name:'기자', col:'#ffd43b', start:'flash', ranks:['수습기자','기자','차장 기자','부장 기자','언론사 사장'],
    trait:'실적 줍는 범위 +40% (발 빠른 취재)', apply:p => { p.magnet *= 1.4; } },
  { key:'chef', name:'요리사', col:'#ff922b', start:'soup', ranks:['견습 요리사','요리사','수셰프','총괄 셰프','미쉐린 셰프'],
    trait:'최대 체력 +10 · 초당 체력 0.3 회복 (밥심)', apply:p => { p.maxhp += 10; p.hp += 10; p.regen += 0.3; } },
  { key:'courier', name:'택배기사', col:'#74c0fc', start:'box', ranks:['택배 알바','택배기사','배송 팀장','물류 소장','택배 회장'],
    trait:'이동 속도 +18%', apply:p => { p.speed *= 1.18; } },
];

const WEAPONS = {
  ticket:{ name:'단속 딱지', icon:'🚨', job:'police', pair:'amount', evoName:'총력 단속',
    desc:['맞은 진상은 3초 동안 모든 공격에 +25% 더 아픔','증폭 +5%','딱지 +1','피해 +40% · 더 자주','딱지 +1 · 증폭 +5%'],
    evoDesc:'맞으면 주변까지 단속 · 증폭 +40%',
    st(l,e){ const s={dmg:9,cd:0.7,n:1,amp:0.25,dur:3,splash:0}; if(l>=2)s.amp=0.30; if(l>=3)s.n=2; if(l>=4){s.dmg=13;s.cd=0.56;} if(l>=5){s.n=3;s.amp=0.35;}
      if(e){s.dmg=18;s.cd=0.5;s.n=4;s.amp=0.4;s.dur=4;s.splash=80;} return s; } },
  extin:{ name:'소화기 분사', icon:'🧯', job:'fire', pair:'tonic', evoName:'소방 호스 진압',
    desc:['앞쪽 부채꼴로 분사, 맞으면 밀려나고 느려짐','사거리 +15%','피해 +40%','부채꼴 넓게 · 더 세게 밀기','피해 +30% · 더 자주'],
    evoDesc:'앞뒤 두 방향 · 긴 사거리 · 강하게 밀기',
    st(l,e){ const s={dmg:8,tick:0.3,r:125,ang:0.5,kb:14,slow:0.2,both:false}; if(l>=2)s.r=145; if(l>=3)s.dmg=11; if(l>=4){s.ang=0.65;s.kb=20;} if(l>=5){s.dmg=15;s.tick=0.24;}
      if(e){s.dmg=17;s.tick=0.22;s.r=200;s.ang=0.7;s.kb=30;s.slow=0.35;s.both=true;} return s; } },
  desk:{ name:'민원 창구', icon:'🏛️', job:'civil', pair:'armor', evoName:'행정복지센터',
    desc:['그 자리에 창구를 세워 5초 동안 같이 싸움 (서류를 던짐)','창구 유지 +1.5초','창구 +1','서류 피해 +45% · 더 빨리','창구 +1'],
    evoDesc:'창구가 오래 버티고 주변 진상을 느리게 함',
    st(l,e){ const s={dmg:9,cd:6,n:1,dur:5,rate:0.55,range:260,aura:0}; if(l>=2)s.dur=6.5; if(l>=3)s.n=2; if(l>=4){s.dmg=13;s.rate=0.45;} if(l>=5)s.n=3;
      if(e){s.dmg=17;s.cd=5.5;s.dur=9;s.rate=0.32;s.aura=90;} return s; } },
  shell:{ name:'집중 포격', icon:'💣', job:'soldier', pair:'might', evoName:'융단 포격',
    desc:['가장 튼튼한 진상(보스 먼저)을 겨눠 큰 한 방','피해 +30%','포탄 +1 (다음으로 튼튼한 진상)','더 자주 · 폭발 범위 +20%','피해 +35%'],
    evoDesc:'포탄 4발 · 초대형 피해',
    st(l,e){ const s={dmg:46,cd:1.55,n:1,r:46,delay:0.35}; if(l>=2)s.dmg=60; if(l>=3)s.n=2; if(l>=4){s.cd=1.4;s.r=56;} if(l>=5)s.dmg=72;
      if(e){s.dmg=100;s.cd=1.3;s.n=4;s.r=80;} return s; } },
  flash:{ name:'특종 플래시', icon:'📸', job:'reporter', pair:'haste', evoName:'단독 보도',
    desc:['가까운 진상 2명을 동시에 찍음, 30% 확률로 잠깐 멈춤','피해 +30%','한 번에 +1명','더 자주 · 멈춤 확률 40%','한 번에 +1명'],
    evoDesc:'한 번에 7명 · 무조건 멈춤',
    st(l,e){ const s={dmg:14,cd:1.1,n:2,range:270,stun:0.3}; if(l>=2)s.dmg=18; if(l>=3)s.n=3; if(l>=4){s.cd=0.85;s.stun=0.4;} if(l>=5)s.n=4;
      if(e){s.dmg=26;s.cd=0.7;s.n=7;s.range=330;s.stun=1;} return s; } },
  soup:{ name:'끓는 국물', icon:'🍲', job:'chef', pair:'area', evoName:'불맛 대폭발',
    desc:['진상 쪽에 냄비를 던져 웅덩이를 만듦 (안에 들면 느려지고 데미지)','웅덩이 크기 +20%','냄비 +1','피해 +50% · 웅덩이 더 오래','냄비 +1'],
    evoDesc:'큰 웅덩이 4개 · 강한 둔화',
    st(l,e){ const s={dmg:6,cd:2.4,n:1,r:52,dur:3,tick:0.4,slow:0.35}; if(l>=2)s.r=62; if(l>=3)s.n=2; if(l>=4){s.dmg=9;s.dur=4;} if(l>=5)s.n=3;
      if(e){s.dmg=14;s.cd=2.1;s.n=4;s.r=85;s.dur=5;s.slow=0.5;} return s; } },
  box:{ name:'총알 배송', icon:'📦', job:'courier', pair:'shoes', evoName:'당일 특급 배송',
    desc:['가까운 진상 쪽으로 아주 빠른 상자 (관통 3 · 세게 밀기)','피해 +25%','상자 +1','관통 +2 · 더 자주','상자 +1'],
    evoDesc:'사방 8방향 배송 · 관통 8',
    st(l,e){ const s={dmg:14,cd:0.8,n:1,pierce:3,kb:16,spd:760}; if(l>=2)s.dmg=18; if(l>=3)s.n=2; if(l>=4){s.pierce=5;s.cd=0.75;} if(l>=5)s.n=3;
      if(e){s.dmg=22;s.cd=0.65;s.n=3;s.pierce=8;s.all=true;} return s; } },
};

// ---- 무기 동작 (game.js 가 매 프레임 부름) ----
const fire = {
  ticket(w, s, dt, X){
    if (w.t > 0) return; w.t = s.cd;
    const p = X.S.p, used = new Set();
    for (let i = 0; i < s.n; i++){
      const e = X.nearest(p.x, p.y, 520, used) || X.nearest(p.x, p.y, 520);
      if (e) used.add(e.id);
      const a = e ? Math.atan2(e.y - p.y, e.x - p.x) : Math.atan2(p.diry, p.dirx) + X.rnd(-0.3, 0.3);
      pushShot(X, 'ticket', p.x, p.y, a, 600, { dmg:s.dmg, amp:s.amp, dur:s.dur, splash:s.splash, life:1.1 });
    }
  },
  extin(w, s, dt, X){
    w.sprayT = (w.sprayT || 0) + dt;
    if (w.t > 0) return; w.t = s.tick;
    const p = X.S.p, a = aimAngle(X, s.r + 60); w.dirA = a; w.cone = { r:s.r, ang:s.ang, both:s.both };
    const dirs = s.both ? [a, a + Math.PI] : [a];
    for (const e of X.enemiesIn(p.x, p.y, s.r)){
      const ea = Math.atan2(e.y - p.y, e.x - p.x);
      if (dirs.some(d => Math.abs(Math.atan2(Math.sin(ea - d), Math.cos(ea - d))) <= s.ang)) X.damage(e, s.dmg, { kb:s.kb, slow:s.slow, kx:p.x, ky:p.y });
    }
  },
  desk(w, s, dt, X){
    const S = X.S, p = S.p; w.desks = w.desks || [];
    if (w.t <= 0){
      w.t = s.cd;
      for (let i = 0; i < s.n; i++){ const a = i / s.n * TAU + X.rnd(0, 1), d = s.n > 1 ? 46 : 0; w.desks.push({ x:p.x + Math.cos(a) * d, y:p.y + Math.sin(a) * d, t:s.dur, max:s.dur, acc:0.2 }); }
      X.beep('boom');
    }
    for (let i = w.desks.length - 1; i >= 0; i--){
      const k = w.desks[i]; k.t -= dt; k.acc -= dt;
      if (k.t <= 0){ w.desks.splice(i, 1); continue; }
      if (s.aura){ for (const e of X.enemiesIn(k.x, k.y, s.aura)){ if (e.slowT <= 0) e.slowV = 0; e.slowT = 0.4; e.slowV = Math.max(e.slowV, 0.35); } }
      if (k.acc > 0) continue; k.acc = s.rate;
      let best = null, bd = s.range * s.range;
      for (const e of S.enemies){ if (e.hp <= 0) continue; const d = X.dist2(e.x, e.y, k.x, k.y); if (d < bd){ bd = d; best = e; } }
      if (best) pushShot(X, 'memo', k.x, k.y - 10, Math.atan2(best.y - k.y + 10, best.x - k.x), 480, { dmg:s.dmg, r:7, life:0.9 });
    }
  },
  shell(w, s, dt, X){
    const S = X.S; w.marks = w.marks || [];
    for (let i = w.marks.length - 1; i >= 0; i--){
      const m = w.marks[i]; m.t -= dt;
      if (m.tg && m.tg.hp > 0){ m.x = m.tg.x; m.y = m.tg.y; }
      if (m.t > 0) continue;
      // 단속 딱지 증폭은 포탄에 절반만 (경찰+군인 조합이 너무 세지 않게)
      for (const e of X.enemiesIn(m.x, m.y, m.r)){ const mk = e.markT > S.t ? 1 + (e.markAmp || 0) : 1; X.damage(e, m.dmg * (e === m.tg ? 1 : 0.5) * (1 + (mk - 1) / 2) / mk, { kb:10, kx:m.x, ky:m.y }); }
      S.fx.push({ kind:'ring', x:m.x, y:m.y, r:m.r, t:0.3, max:0.3, col:'#a9e34b' }); X.burst(m.x, m.y, '#d8f5a2', 10); X.beep('boom'); S.shake = Math.max(S.shake, 0.12);
      w.marks.splice(i, 1);
    }
    if (w.t > 0) return; w.t = s.cd;
    const list = S.enemies.filter(e => e.hp > 0 && vis(X, e)).sort((a, b) => (b.boss ? 1e9 : b.hp) - (a.boss ? 1e9 : a.hp));
    for (let i = 0; i < s.n; i++){
      const e = list[i] || null, p = S.p;
      w.marks.push({ tg:e, x:e ? e.x : p.x + X.rnd(-140, 140), y:e ? e.y : p.y + X.rnd(-140, 140), t:s.delay + i * 0.08, max:s.delay + i * 0.08, r:s.r, dmg:s.dmg });
    }
  },
  flash(w, s, dt, X){
    if (w.t > 0) return; w.t = s.cd;
    const S = X.S, p = S.p, used = new Set();
    for (let i = 0; i < s.n; i++){
      const e = X.nearest(p.x, p.y, s.range, used); if (!e) break;
      used.add(e.id); X.damage(e, s.dmg, { stun:s.stun });
      S.fx.push({ kind:'ring', x:e.x, y:e.y, r:e.r + 10, t:0.18, max:0.18, col:'#fffbe0' });
    }
    if (used.size){ w.flashT = 0.12; }
  },
  soup(w, s, dt, X){
    const S = X.S, p = S.p; w.pools = w.pools || []; w.pots = w.pots || [];
    for (let i = w.pots.length - 1; i >= 0; i--){
      const q = w.pots[i]; q.t -= dt;
      if (q.t <= 0){ w.pools.push({ x:q.x, y:q.y, r:s.r, t:s.dur, max:s.dur, acc:0 }); w.pots.splice(i, 1); }
    }
    for (let i = w.pools.length - 1; i >= 0; i--){
      const o = w.pools[i]; o.t -= dt; o.acc -= dt; o.r = s.r;
      if (o.t <= 0){ w.pools.splice(i, 1); continue; }
      if (o.acc > 0) continue; o.acc = s.tick;
      for (const e of X.enemiesIn(o.x, o.y, o.r)) X.damage(e, s.dmg, { slow:s.slow });
    }
    if (w.t > 0) return; w.t = s.cd;
    const cand = S.enemies.filter(e => e.hp > 0 && vis(X, e));
    for (let i = 0; i < s.n; i++){
      const e = cand.length ? X.pick(cand) : null;
      const x = e ? e.x : p.x + X.rnd(-150, 150), y = e ? e.y : p.y + X.rnd(-150, 150);
      w.pots.push({ sx:p.x, sy:p.y, x, y, t:0.45, max:0.45 });
    }
  },
  box(w, s, dt, X){
    if (w.t > 0) return; w.t = s.cd;
    const p = X.S.p, base = aimAngle(X, 420);
    const dirs = s.all ? [0,1,2,3,4,5,6,7].map(i => base + i * TAU / 8) : [base];
    const per = s.all ? Math.max(1, s.n - 2) : s.n;   // 8방향일 땐 방향마다 상자 수를 줄여 과하지 않게
    for (const d of dirs) for (let i = 0; i < per; i++){
      const a = d + (i - (per - 1) / 2) * 0.16;
      pushShot(X, 'box', p.x, p.y, a, s.spd, { dmg:s.dmg, pierce:s.pierce, kb:s.kb, r:9, life:0.9, spin:0 });
    }
  },
};

// ---- 투사체 움직임 ----
const shot = {
  ticket(s, dt, X){
    straight(s, dt, X, e => {
      const mark = t => { t.markT = X.S.t + s.dur; t.markAmp = Math.max(t.markT > X.S.t && t.markAmp ? t.markAmp : 0, s.amp); };
      X.damage(e, s.dmg, { kb:3, kx:s.x - s.vx, ky:s.y - s.vy }); mark(e);
      if (s.splash){ for (const o of X.enemiesIn(e.x, e.y, s.splash)) mark(o); X.S.fx.push({ kind:'ring', x:e.x, y:e.y, r:s.splash, t:0.25, max:0.25, col:'#5c8dff' }); }
    });
  },
  memo(s, dt, X){ straight(s, dt, X, e => X.damage(e, s.dmg, { stun:0.12, kb:4, kx:s.x - s.vx, ky:s.y - s.vy })); },
  box(s, dt, X){ s.spin += dt * 10; straight(s, dt, X, e => X.damage(e, s.dmg, { kb:s.kb, kx:s.x - s.vx * 0.05, ky:s.y - s.vy * 0.05 })); },
};

// 단속 딱지가 붙은 진상은 모든 공격에 더 아픔
function dmgMul(e, X){ return e.markT > X.S.t ? 1 + (e.markAmp || 0) : 1; }

// ---- 그리기 ----
function drawUnder(ctx, X){
  const S = X.S;
  for (const w of S.weapons){
    if (w.key === 'soup' && w.pools){
      for (const o of w.pools){
        const k = Math.min(1, o.t / 0.4);
        ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#b5541c'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.8 * k; ctx.strokeStyle = '#ff922b'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#ffd8a8';
        for (let i = 0; i < 4; i++){ const a = i * 1.7 + o.x, b = (S.t * 1.5 + i * 0.37) % 1; ctx.globalAlpha = (1 - b) * k * 0.9; ctx.beginPath(); ctx.arc(o.x + Math.cos(a) * o.r * 0.5, o.y + Math.sin(a) * o.r * 0.4 - b * 8, 2 + b * 3, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
    if (w.key === 'desk' && w.desks){
      const s = X.statsOf(w);
      for (const k of w.desks){
        if (s.aura){ ctx.globalAlpha = 0.12; ctx.fillStyle = '#20c997'; ctx.beginPath(); ctx.arc(k.x, k.y, s.aura, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(k.x, k.y + 14, 18, 5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5b4a38'; ctx.fillRect(k.x - 18, k.y - 4, 36, 16); ctx.fillStyle = '#7a6448'; ctx.fillRect(k.x - 18, k.y - 4, 36, 4);
        ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🏛️', k.x, k.y - 16);
        ctx.strokeStyle = '#20c997'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(k.x, k.y - 16, 15, -Math.PI / 2, -Math.PI / 2 + TAU * (k.t / k.max)); ctx.stroke();
      }
    }
  }
}
function draw(ctx, X){
  const S = X.S, p = S.p;
  for (const w of S.weapons){
    if (w.key === 'extin' && w.cone){
      const c = w.cone, dirs = c.both ? [w.dirA, w.dirA + Math.PI] : [w.dirA];
      for (const d of dirs){
        ctx.globalAlpha = 0.16; ctx.fillStyle = '#e7f5ff'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, c.r, d - c.ang, d + c.ang); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.7; ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 9; i++){ const f = ((w.sprayT * 2.2 + i / 9) % 1), aa = d + Math.sin(i * 12.9) * c.ang * 0.85, rr = c.r * f; ctx.beginPath(); ctx.arc(p.x + Math.cos(aa) * rr, p.y + Math.sin(aa) * rr, 2 + f * 5, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
    if (w.key === 'shell' && w.marks){
      for (const m of w.marks){ const k = 1 - m.t / m.max; ctx.strokeStyle = 'rgba(169,227,75,' + (0.4 + k * 0.6) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * (1.4 - k * 0.4), 0, TAU); ctx.moveTo(m.x - m.r, m.y); ctx.lineTo(m.x + m.r, m.y); ctx.moveTo(m.x, m.y - m.r); ctx.lineTo(m.x, m.y + m.r); ctx.stroke(); }
    }
    if (w.key === 'soup' && w.pots){
      for (const q of w.pots){ const k = 1 - q.t / q.max, x = q.sx + (q.x - q.sx) * k, y = q.sy + (q.y - q.sy) * k - Math.sin(k * Math.PI) * 60; ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🍲', x, y); }
    }
    if (w.key === 'flash' && w.flashT > 0){ w.flashT -= 1 / 60; ctx.globalAlpha = Math.max(0, w.flashT) * 2.5; ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(p.x, p.y - 10, 26, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  }
  // 단속 표시
  ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const e of S.enemies){ if (e.markT > S.t && vis(X, e, 40)) ctx.fillText('🚨', e.x + e.r * 0.7, e.y - e.r - 4); }
}
const drawShot = {
  ticket(ctx, s){ ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.fillStyle = '#ffffff'; ctx.fillRect(-7, -5, 14, 10); ctx.fillStyle = '#ff4d4d'; ctx.fillRect(-7, -5, 7, 3); ctx.fillStyle = '#4c6ef5'; ctx.fillRect(0, -5, 7, 3); ctx.restore(); },
  memo(ctx, s){ ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.fillStyle = '#f8f9fa'; ctx.fillRect(-6, -4, 12, 8); ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(2, 0, 2.5, 0, TAU); ctx.fill(); ctx.restore(); },
  box(ctx, s){ ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.spin); ctx.fillStyle = '#c08a4b'; ctx.fillRect(-9, -9, 18, 18); ctx.fillStyle = '#e9c27a'; ctx.fillRect(-2, -9, 4, 18); ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 1.5; ctx.strokeRect(-9, -9, 18, 18); ctx.restore(); },
};

window.KTSurvExt = { jobs:JOBS, weapons:WEAPONS, fire, shot, dmgMul, drawUnder, draw, drawShot };
})();
