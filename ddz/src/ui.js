/* 渲染层。只认一个 view 对象，不碰规则、不碰网络 —— 单机和联机共用同一套画面。
   视图里的座位号已经是"以我为准"的 0/1/2（见 main.js 的 viewFor）。 */
import { cardCanvas } from './pixelart.js?v=ddzlobby9';
import { comboLabel, sortHand } from './cards.js?v=ddzlobby9';

const $ = (id) => document.getElementById(id);
const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const RANK_TXT = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小', 17: '大' };
const TOTAL = {};
for (const r of RANKS) TOTAL[r] = r >= 16 ? 1 : 4;
const rname = (r) => RANK_TXT[r] || String(r);

export function createUI(h) {
  let sel = new Set();
  let handKey = '';
  let hintIdx = 0;
  let lastView = null;

  /* 30 秒回合钟：视图里带的是房主的 deadline，本地只负责走秒 */
  function tickClocks() {
    const v = lastView;
    for (let s = 0; s < 3; s++) {
      const el = s === 0 ? $('clock0') : $('clock' + s);
      if (!el) continue;
      const on = v && v.phase !== 'over' && v.seat === s && v.deadline;
      if (!on) { el.textContent = ''; el.classList.remove('on', 'low'); continue; }
      const left = Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000));
      el.textContent = left + 's';
      el.classList.add('on');
      el.classList.toggle('low', left <= 10);
    }
  }
  setInterval(tickClocks, 250);

  function choiceText(v, s) {
    if (v.phase === 'play' || v.phase === 'over') return (v.dblChoice && v.dblChoice[s]) || '';
    if (v.phase === 'bid') return (v.bidChoice && v.bidChoice[s]) || '';
    if (v.phase === 'dbl') {
      const b = (v.bidChoice && v.bidChoice[s]) || '';
      const d = (v.dblChoice && v.dblChoice[s]) || '';
      return b && d ? b + ' · ' + d : (b || d);
    }
    return '';
  }

  function renderNear(v, s, boxId) {
    const box = $(boxId);
    if (!box) return;
    box.innerHTML = '';
    const info = v.lastPlays && v.lastPlays[s];
    if (!info) return;
    if (info.pass) {
      const sp = document.createElement('span');
      sp.className = 'pass'; sp.textContent = '过';
      box.appendChild(sp);
      return;
    }
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = comboLabel(info.cards) || '出牌';
    box.appendChild(tag);
    sortHand(info.cards).forEach((c) => box.appendChild(cardEl(c, 'play')));
  }

  const cardEl = (c, cls = '') => {
    const d = document.createElement('div');
    d.className = 'card ' + cls;
    d.dataset.id = c.id;
    d.style.backgroundImage = `url(${cardCanvas(c)})`;
    return d;
  };

  $('hand').addEventListener('click', (e) => {
    const el = e.target.closest('.card');
    if (!el || !el.classList.contains('clickable')) return;
    const id = +el.dataset.id;
    if (sel.has(id)) sel.delete(id); else sel.add(id);
    hintIdx = 0;
    el.classList.toggle('sel', sel.has(id));
    h.onSelection?.([...sel]);
  });

  const setButtons = (v) => {
    const bidding = v.phase === 'bid' && v.canAct;
    const dbl = v.phase === 'dbl' && v.canAct;
    const playing = v.phase === 'play' && v.canAct;
    const b1 = $('btnBid'), b2 = $('btnNoBid');
    b1.disabled = !(bidding || dbl);
    b2.disabled = !(bidding || dbl);
    if (bidding) {
      const rob = v.bidder >= 0;
      b1.textContent = rob ? '抢地主' : '叫地主';
      b2.textContent = rob ? '不抢' : '不叫';
    } else if (dbl) {
      b1.textContent = '加倍';
      b2.textContent = '不加倍';
    } else {
      b1.textContent = '叫地主';
      b2.textContent = '不叫';
    }
    $('btnPass').disabled = !playing || v.leading;
    $('btnHint').disabled = !playing;
    $('btnPlay').disabled = !playing;
  };

  $('btnBid').onclick = () => (h.onBid?.(true));
  $('btnNoBid').onclick = () => (h.onBid?.(false));
  $('btnPass').onclick = () => h.onPass?.();
  $('btnPlay').onclick = () => h.onPlay?.(sel);
  $('btnHint').onclick = () => {
    const cands = h.onHint?.() || [];
    if (!cands.length) return;
    const pick = cands[Math.min(hintIdx, cands.length - 1)];
    hintIdx = (hintIdx + 1) % cands.length;
    sel = new Set(pick.map((c) => c.id));
    document.querySelectorAll('#hand .card').forEach((el) =>
      el.classList.toggle('sel', sel.has(+el.dataset.id)));
    h.onSelection?.([...sel]);
  };

  /* 记牌器：每个点数还剩几张没见（没在我手里、没打出去、底牌没公开的也算没见） */
  function renderCounter(v) {
    const box = $('counter');
    if (!box || !v || !v.hand) return;
    const seen = {};
    for (const c of v.hand) seen[c.v] = (seen[c.v] || 0) + 1;
    for (const c of (v.played || [])) seen[c.v] = (seen[c.v] || 0) + 1;
    // 底牌一旦公开，那 3 张就算"见过了"（它们在地主手里）；我自己是地主时手牌里已经算过
    if (v.bottom && v.landlord !== 0) for (const c of v.bottom) seen[c.v] = (seen[c.v] || 0) + 1;
    box.innerHTML = '';
    for (const r of RANKS) {
      const left = Math.max(0, TOTAL[r] - (seen[r] || 0));
      const d = document.createElement('div');
      d.className = 'k' + (left === 0 ? ' zero' : '') + (r >= 16 ? ' joker' : '');
      d.innerHTML = `<b>${rname(r)}</b><i>${left}</i>`;
      box.appendChild(d);
    }
  }

  function render(v) {
    $('hudRoom').textContent = v.room || (v.mode === 'net' ? '联机' : '单机');
    $('hudMult').textContent = '倍数 ×' + (v.mult || 1);

    [1, 2].forEach((s) => {
      const el = $('seat' + s);
      el.querySelector('.nm').textContent = v.names[s] + (v.seat === s && v.phase !== 'over' ? ' ←' : '');
      const r = el.querySelector('.role');
      const isLl = v.landlord === s;
      r.textContent = v.landlord < 0 ? '?' : (isLl ? '地主' : '农民');
      r.className = 'role' + (isLl ? ' landlord' : '');
      const backs = el.querySelector('.backs');
      backs.innerHTML = '';
      for (let i = 0; i < v.counts[s]; i++) backs.appendChild(document.createElement('i'));
      el.querySelector('.mood').textContent = v.landlord < 0 ? '' : (v.counts[s] <= 2 ? '只剩 ' + v.counts[s] + ' 张！' : '');
      el.querySelector('.tot').textContent = v.totals ? '总分 ' + v.totals[s] : '';
      const ch = $('choice' + s);
      if (ch) ch.textContent = choiceText(v, s);
      renderNear(v, s, 'play' + s);
    });

    const bd = $('bottom');
    bd.innerHTML = '';
    (v.bottom || []).forEach((c) => bd.appendChild(cardEl(c, 'play')));
    if (!v.bottom) bd.innerHTML = '<span style="color:#e9e5d8;font-size:12px">未定</span>';
    if ($('bottomNote')) $('bottomNote').textContent = v.landlord >= 0 ? '已加入地主手牌' : '';

    renderCounter(v);

    /* 中央只写“谁出了什么”，牌本身放到各座位旁边 */
    const ta = $('tableArea');
    ta.innerHTML = '';
    if (v.table && v.table.cards.length) {
      const who = document.createElement('div');
      who.className = 'ph';
      who.textContent = v.names[v.table.seat] + ' 出 ' + (comboLabel(v.table.cards) || '');
      ta.appendChild(who);
    } else {
      ta.innerHTML = '<span class="ph">' +
        (v.phase === 'bid' ? '等叫地主' : v.phase === 'dbl' ? '等加倍' : '等出牌') + '</span>';
    }

    const lg = $('actionLog');
    if (lg) {
      lg.innerHTML = '';
      (v.log || []).forEach((line) => {
        const d = document.createElement('div');
        d.textContent = line;
        lg.appendChild(d);
      });
    }

    const hk = (v.hand || []).map((c) => c.id).join(',');
    if (hk !== handKey) { handKey = hk; sel = new Set(); hintIdx = 0; }
    const hand = $('hand');
    hand.innerHTML = '';
    sortHand(v.hand || []).forEach((c) => {
      const el = cardEl(c, 'clickable' + (sel.has(c.id) ? ' sel' : ''));
      if (v.phase !== 'play') el.classList.remove('clickable');
      hand.appendChild(el);
    });

    $('myName').textContent = v.names[0];
    const mr = $('myRole');
    const meLl = v.landlord === 0;
    mr.textContent = v.landlord < 0 ? '—' : (meLl ? '地主' : '农民');
    mr.className = 'role' + (meLl ? ' landlord' : '');
    $('myCount').textContent = (v.hand || []).length + ' 张';
    $('myTot').textContent = v.totals ? '总分 ' + v.totals[0] : '';
    if ($('choice0')) $('choice0').textContent = choiceText(v, 0);
    renderNear(v, 0, 'play0');
    lastView = v;
    tickClocks();

    const tip = $('tip');
    tip.textContent = v.tip || '';
    tip.className = 'tip' + (v.tipBad ? ' bad' : '');
    setButtons(v);
  }

  return { render, get selection() { return [...sel]; } };
}
