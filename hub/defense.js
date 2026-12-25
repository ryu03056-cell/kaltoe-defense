// 칼퇴 디펜스 ↔ 공용 직원 저장(hub/staff.js) 연결 — 새 파일 (기존 디펜스 파일은 고치지 않음, index.html 에 스크립트 두 줄만 추가)
// 하는 일
//   · 판 시작(KT.start): 편성한 직원의 직원 레벨만큼 그 직업 공격력 +2%/레벨 (비품·연봉 협상은 디펜스가 원래대로 적용)
//   · 판 끝(KTLobby.onGameEnd): 편성한 직원(직원 저장 목록 12직업 모두)에게 같은 경험치
//       한 명당 = (웨이브×5 + 칼퇴 100) ÷ 2  → 기본 30웨이브 칼퇴면 한 명당 125
//       지고 → 이어하기 → 다시 끝나 두 번 불리면 늘어난 만큼만 줌 (weekly20·boxes17 과 같은 방식)
//   · 로비에 "👔 직원 로비" 버튼
// 숨은 직업(레시피로 여는 12번 이후)은 직원 저장 목록에 없어서 경험치를 받지 않음
// 반드시 게임 스크립트 · lobby10.js · items16.js 다음에 불러옴 (index.html 맨 끝)
(function(){
'use strict';
const K = window.KTStaff, KT = window.KT, L = window.KTLobby;
if (!K || !KT || window.KTStaffDef) return;
const SHARE = 0.5;
const BYDEF = {}; K.JOBS.forEach(j => { BYDEF[j.def] = j; });
const RUN = new WeakMap();   // 판(KT.S)마다: 편성, 이미 준 경험치

function isGuest(){ try { const C = window.KTCoop; return !!(C && C.role && C.role() === 'guest' && C.inGame && C.inGame()); } catch(e){ return false; } }
function deckNow(){ try { return (window.KTProg && KTProg.deck && KTProg.deck()) || []; } catch(e){ return []; } }

// ---- 판 시작: 직원 레벨 보너스 ----
if (typeof KT.start === 'function'){
  const st0 = KT.start;
  KT.start = function(opts){
    const r = st0.apply(this, arguments);
    try {
      const S = KT.S, deck = (S && Array.isArray(S.deck) && S.deck.length) ? S.deck.slice() : (opts && Array.isArray(opts.deck) && opts.deck.length) ? opts.deck.slice() : deckNow();
      if (S){
        RUN.set(S, { deck, given:0 });
        // 협동 동료 폰은 방장 폰에서 계산하므로 건드리지 않음
        if (!isGuest() && Array.isArray(S.dmgMul)){
          const m = S.dmgMul.slice();
          deck.forEach(j => { const J = BYDEF[j]; if (J && m[j] != null){ const b = K.bonus(J.key, 'defense'); m[j] = Math.round(m[j] * b.might * 100) / 100; } });
          S.dmgMul = m;
        }
      }
    } catch(e){ console.error(e); }
    return r;
  };
}

// ---- 판 끝: 직원 경험치 ----
function onEnd(r){
  const S = KT.S, st = (S && RUN.get(S)) || { deck:deckNow(), given:0 };
  if (S && !RUN.has(S)) RUN.set(S, st);
  const full = Math.round(K.xpOfRun({ mode:'defense', wave:r.wave, won:r.won }) * SHARE);
  const gain = Math.max(0, full - st.given);
  st.given = Math.max(st.given, full);
  const jobs = [...new Set(st.deck)].map(j => BYDEF[j]).filter(Boolean);
  if (!gain || !jobs.length) return null;
  const out = [];
  jobs.forEach(J => {
    // addRun 은 경험치를 xpOfRun 으로 다시 계산하므로, 나눈 값을 그대로 넣기 위해 직접 경험치를 지정하는 필드를 씀
    const g = K.addRun(J.key, { mode:'defense', wave:r.wave, won:!!r.won, xp:gain, again:st.counted });
    if (g) out.push({ J, g });
  });
  st.counted = true;
  return out;
}
function showGain(list){
  const t = document.querySelector('.kt-modal .kt-result-title'), sh = t && t.closest('.kt-sheet'); if (!sh || !list || !list.length) return;
  const d = document.createElement('div');
  d.style.cssText = 'margin:8px 0 0;padding:8px 10px;border-radius:12px;border:1px solid #4a3d22;background:#1e1a14;text-align:left;font-size:12.5px';
  d.innerHTML = '<b>👔 직원 경험치 +' + list[0].g.gain + '</b> <span class="kt-muted">(편성한 직원 모두)</span><div style="margin-top:2px">' +
    list.map(x => x.J.icon + ' ' + x.J.name + ' ' + (x.g.ups ? 'Lv ' + x.g.before + ' → <b style="color:#ffcf6a">Lv ' + x.g.after + '</b>' : 'Lv ' + x.g.after)).join(' · ') + '</div>';
  sh.appendChild(d);
}
if (L && typeof L.onGameEnd === 'function'){
  const oe = L.onGameEnd;
  L.onGameEnd = function(r){
    const out = oe.apply(this, arguments);
    try { if (r){ const got = onEnd(r); if (got) setTimeout(() => showGain(got), 800); } } catch(e){ console.error(e); }
    return out;
  };
}

// ---- 로비 버튼 ----
function lobbyBtn(){
  if (document.getElementById('kt-staff-btn')) return;
  const anchor = document.getElementById('kt-wk-btn') || document.getElementById('kt-box-btn');
  if (!anchor || !anchor.parentNode) return;
  const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:6px;margin:4px 0 2px';
  const a = document.createElement('a'); a.id = 'kt-staff-btn'; a.href = 'hub/'; a.className = 'kt-btn kt-font';
  a.style.cssText = 'flex:1;padding:9px;font-size:15px;border-color:#f4c542;color:#f4c542;background:#f4c5421a;text-align:center;text-decoration:none';
  a.textContent = '👔 직원 로비 · 🏃 칼퇴 서바이버';
  row.appendChild(a);
  (anchor.id === 'kt-wk-btn' ? anchor.parentNode : anchor.parentNode).after(row);
}
let q = 0;
new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; lobbyBtn(); }); }).observe(document.body, { childList:true });
lobbyBtn();

window.KTStaffDef = { onEnd, SHARE };
})();
