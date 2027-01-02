/* Xì tố 24 — dự đoán lá tẩy và lá sắp rút, CHỈ từ những gì một người ngồi ở bàn nhìn thấy:
 *  1. Đếm lá: lá đã lộ thì không thể là tẩy hay lá sắp rút.
 *  2. Dấu vết xào bài: bài ván trước gom lại theo từng nhà rồi xào; xào không kỹ thì hai lá nằm liền nhau vẫn hay đi
 *     liền nhau. So thứ tự lá đã rút ván này với xấp bài ván trước (chỉ các lá người đó đã thấy).
 *  3. Cách cược (chỉ cho lá tẩy): độ tin game.reads của engine.
 * Trọng số của mục 2 (xito-predict-data.js) được khớp bằng mô phỏng: node sim/run-predict.js
 * Chạy được trong trình duyệt (window.XitoPredict) lẫn Node.
 */
(function (root) {
  'use strict';
  const X = root.Xito || (typeof require !== 'undefined' ? require('./xito-engine.js') : null);
  let MODEL = root.XitoPredictData || null;
  if (!MODEL && typeof require !== 'undefined') { try { MODEL = require('./xito-predict-data.js'); } catch (e) { MODEL = null; } }

  const NP = 7, NS = 5;          // số trạng thái của lá đứng trước / đứng sau trong xấp bài ván trước
  const GAPS = 4;                // lá sắp rút của người thứ 1, 2, 3, 4 trong vòng tới

  // Những gì ghế viewer thấy: vị trí từng lá trong xấp ván trước (prev) và trong lượt rút ván này (at); -1 = không biết
  function seenBy(game, viewer) {
    const prev = new Int8Array(24).fill(-1), card = new Int8Array(24).fill(-1), at = new Int8Array(24).fill(-1);
    const T = game.trace;
    if (T) T.order.forEach((c, i) => { if ((T.pub >> c) & 1 || T.holes[viewer] === c) { prev[c] = i; card[i] = c; } });
    const log = game.dealLog;
    log.forEach((d, q) => { if (d.k > 0 || d.id === viewer || game.players[d.id].revealed) at[d.card] = q; });
    return { prev, card, at, drawn: log.length };
  }
  /* Trạng thái của lá c nếu nó nằm ở vị trí q trong cỗ bài ván này.
   * Lá đứng trước nó ở xấp cũ: 0 không biết · 1 chưa ra · 2 ra ngay trước q · 3 ra trước đó 2–3 lá · 4 ra trước lâu hơn
   *   · 5 ra sau q · 6 chưa ra nhưng lá trước nữa đã ra trước q.
   * Lá đứng sau nó: 0 không biết · 1 chưa ra · 2 ra ngay sau q · 3 ra sau q · 4 ra trước q. */
  function stateOf(V, c, q) {
    const i = V.prev[c];
    if (i < 0) return 0;
    const a = V.card[(i + 23) % 24], b = V.card[(i + 1) % 24];
    let sp = 0, ss = 0;
    if (a >= 0) {
      const t = V.at[a];
      if (t < 0) { const a2 = V.card[(i + 22) % 24]; sp = a2 >= 0 && V.at[a2] >= 0 && V.at[a2] < q ? 6 : 1; }
      else if (t > q) sp = 5;
      else { const d = Math.min(q, V.drawn) - t; sp = d <= 1 ? 2 : d <= 3 ? 3 : 4; }
    }
    if (b >= 0) { const t = V.at[b]; ss = t < 0 ? 1 : t < q ? 4 : t === q + 1 ? 2 : 3; }
    return sp * NS + ss;
  }
  const tableFor = (game, kind) => (game.trace && MODEL && MODEL.modes[game.trace.mode] ? MODEL.modes[game.trace.mode][kind] : null);

  // Các lá ghế viewer chưa thấy ở ván này
  function unseen(V) { const u = []; for (let c = 0; c < 24; c++) if (V.at[c] < 0) u.push(c); return u; }

  // Độ tin (cộng lại bằng 1) rằng mỗi lá là tẩy của ghế id
  function holeDist(game, viewer, id, V) {
    const q = game.dealLog.findIndex((d) => d.id === id && d.k === 0), tb = tableFor(game, 'hole'), w = game.reads ? game.reads.w[id] : null;
    const p = new Float64Array(24); let s = 0;
    for (const c of unseen(V)) { p[c] = (tb ? Math.exp(tb[stateOf(V, c, q)]) : 1) * (w ? w[c] : 1); s += p[c]; }
    if (s > 0) for (let c = 0; c < 24; c++) p[c] /= s;
    return p;
  }
  // Ai rút thứ mấy ở vòng tới, tính theo những nhà còn bài lúc này
  function nextOrder(game) {
    if (game.street < 3 || game.street >= 5 || !game.lastRound.length) return [];
    let top = game.lastRound[0];
    for (const x of game.lastRound) if (X.rankOf(x.card) > X.rankOf(top.card)) top = x;
    return game.orderFrom(top.id);
  }
  // Độ tin rằng mỗi lá là lá mà người rút thứ g (0 = đầu tiên) sẽ nhận; holes: phân phối tẩy của các đối thủ
  function nextDist(game, g, V, holes) {
    const q = V.drawn + g, tb = tableFor(game, 'next' + Math.min(g, GAPS - 1));
    const p = new Float64Array(24); let s = 0;
    for (const c of unseen(V)) {
      let free = 1; for (const h of holes) free -= h[c];
      p[c] = Math.max(0, free) * (tb ? Math.exp(tb[stateOf(V, c, q)]) : 1); s += p[c];
    }
    if (s > 0) for (let c = 0; c < 24; c++) p[c] /= s;
    return p;
  }
  const byRank = (p) => { const r = [0, 0, 0, 0, 0, 0]; for (let c = 0; c < 24; c++) r[c >> 2] += p[c]; return r; };
  const ranked = (r) => r.map((p, rank) => ({ rank, p })).filter((x) => x.p > 0.0005).sort((a, b) => b.p - a.p || b.rank - a.rank);

  /* Dự đoán cho cả bàn theo mắt ghế viewer. Mỗi nhà còn trong ván:
   *  hole: { top: [{rank, p}], helps } — null với chính mình
   *  next: { top, turn (rút thứ mấy, từ 1), pair: khả năng trùng số với bài nhìn thấy của nhà đó, better: (mình) khả năng lên hạng bài } */
  function predict(game, viewer = 0) {
    if (!game || game.street < 3 || game.phase === 'done' || game.phase === 'idle') return null;
    const V = seenBy(game, viewer);
    const holes = {};
    for (const p of game.players) if (!p.out && p.id !== viewer && p.cards.length) holes[p.id] = holeDist(game, viewer, p.id, V);
    const order = nextOrder(game), all = Object.values(holes), out = {};
    for (const p of game.live()) {
      const o = { id: p.id, hole: null, next: null }, ups = game.ups(p);
      if (p.id !== viewer) {
        const h = holes[p.id]; let help = 0;
        for (let c = 0; c < 24; c++) if (h[c] > 0 && X.holeHelps([c, ...ups])) help += h[c];
        o.hole = { top: ranked(byRank(h)), helps: help };
      }
      const g = order.indexOf(p.id);
      if (g >= 0) {
        const d = nextDist(game, g, V, all), known = p.id === viewer ? p.cards : ups, rk = new Set(known.map(X.rankOf));
        let pair = 0, better = 0; const cat = X.classify(known).cat;
        for (let c = 0; c < 24; c++) { if (!d[c]) continue; if (rk.has(c >> 2)) pair += d[c]; if (X.classify([...known, c]).cat > cat) better += d[c]; }
        o.next = { top: ranked(byRank(d)), turn: g + 1, pair, better };
      }
      out[p.id] = o;
    }
    return { seats: out, order, street: game.street, traced: !!tableFor(game, 'hole') };
  }

  const api = { predict, seenBy, stateOf, unseen, holeDist, nextDist, nextOrder, NP, NS, GAPS, setModel: (m) => { MODEL = m; }, get model() { return MODEL; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XitoPredict = api;
})(typeof window !== 'undefined' ? window : globalThis);
