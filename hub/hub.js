// 칼퇴 직원 로비 — 직원 목록·레벨을 보고 어느 모드로 들어갈지 고르는 화면
// 저장은 staff.js(KTStaff)가 맡음. 이 파일은 보여 주기만 함
(function(){
'use strict';
const K = window.KTStaff, $ = id => document.getElementById(id);
if (!K){ $('detail').textContent = '직원 저장 파일을 불러오지 못했어요. 새로고침해 주세요.'; return; }
let sel = 0;
try { const k = localStorage.getItem('kt_hub_sel'); const i = K.JOBS.findIndex(j => j.key === k); if (i >= 0) sel = i; } catch(e){}
const pct = (a, b) => Math.max(0, Math.min(100, Math.round(a / b * 100)));
const tm = s => s >= 420 ? '칼퇴 ✅' : s ? Math.floor(s / 60) + '분 ' + (s % 60) + '초' : '-';
function render(){
  const all = K.all(), box = $('staff'); box.innerHTML = '';
  all.forEach((a, i) => {
    const max = a.lv >= K.CONF.maxLv, g = K.rankOf(a.lv);
    const b = document.createElement('button'); b.className = 'st' + (i === sel ? ' on' : ''); b.style.setProperty('--c', a.job.col);
    b.innerHTML = '<img src="../pixel/' + a.job.key + '_' + g + '.png" alt="">' + a.job.name + '<span class="lv">Lv ' + a.lv + '</span>' +
      '<div class="bar"><i style="width:' + (max ? 100 : pct(a.xp, K.xpNeed(a.lv))) + '%"></i></div>';
    b.onclick = () => { sel = i; try { localStorage.setItem('kt_hub_sel', a.job.key); } catch(e){} render(); };
    box.appendChild(b);
  });
  const a = all[sel], J = a.job, max = a.lv >= K.CONF.maxLv, B = K.bonus(J.key, 'survivor'), sv = a.modes.survivor || {}, df = a.modes.defense || {};
  const d = $('detail'); d.style.setProperty('--c', J.col);
  d.innerHTML = '<h2>' + J.icon + ' ' + J.name + ' · Lv ' + a.lv + '</h2><div class="rank">직급: ' + J.ranks[K.rankOf(a.lv)] + (K.rankOf(a.lv) < 4 ? ' → 다음 직급 Lv ' + K.RANK_LV[K.rankOf(a.lv) + 1] : '') + '</div>' +
    '<div class="bigbar"><i style="width:' + (max ? 100 : pct(a.xp, K.xpNeed(a.lv))) + '%"></i></div><div class="xp">' + (max ? '최고 레벨' : '경험치 ' + a.xp + ' / ' + K.xpNeed(a.lv)) + ' · 누적 ' + a.total + '</div>' +
    '<div class="kv"><div>서바이버 보너스<b>공격 +' + Math.round((B.might - 1) * 100) + '% · 체력 +' + B.hp + '</b></div>' +
    '<div>서바이버 최고 기록<b>' + tm(sv.best || 0) + '</b></div>' +
    '<div>서바이버 판 / 칼퇴<b>' + (sv.runs || 0) + ' / ' + (sv.wins || 0) + '</b></div>' +
    '<div>디펜스 판 / 칼퇴<b>' + (df.runs || 0) + ' / ' + (df.wins || 0) + '</b></div></div>' +
    '<div class="item">디펜스 비품: ' + (a.item ? a.item.icon + ' ' + a.item.name + ' +' + a.item.lv + ' (' + a.item.tierName + ') · 서바이버에서는 공격력 효과 절반' : '없음 (디펜스에서 이기면 얻어요)') + '</div>';
  $('goSurv').href = '../survivor/?job=' + encodeURIComponent(J.key);
  const D = K.exportData();
  $('foot').innerHTML = '저장: 이 브라우저 (형식 v' + D.ver + ')' + (D.updated ? ' · 마지막 저장 ' + new Date(D.updated).toLocaleString('ko-KR') : ' · 아직 저장된 판 없음') + '<br>다른 폰·브라우저와는 아직 공유되지 않아요';
}
K.on(render);
window.addEventListener('pageshow', () => { K.reload(); render(); });   // 뒤로 가기로 돌아왔을 때 새 기록 반영
render();
})();
