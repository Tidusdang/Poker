// Khớp trọng số "dấu vết xào bài" cho xito-predict.js, rồi đo dự đoán trúng bao nhiêu ở bàn thật (máy như trong game).
//   node sim/run-predict.js [số ván khớp mỗi kiểu xào = 60000] [giây đo = 40]   → ghi xito-predict-data.js
// Khớp: softmax trên các lá chưa thấy, mỗi trạng thái (xem stateOf) một trọng số, tối đa hóa khả năng xảy ra.
// Đo trên ván khác hẳn ván đã khớp, ở ghế "Bạn" chơi theo gợi ý.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path');
const X = require('../xito-engine.js'), S = require('../xito-sim.js'), P = require('../xito-predict.js');
const NST = P.NP * P.NS, KINDS = ['hole', 'next0', 'next1', 'next2', 'next3'];
const MODES = Object.keys(X.SHUFFLES).filter((k) => !X.SHUFFLES[k].perfect);

// Ván nhanh để lấy mẫu thứ tự lá: ai cũng cược ngẫu nhiên, tỉ lệ bỏ bài gần với ván thật
function samples(mode, hands, seed) {
  const rng = S.mulberry32(seed), out = Object.fromEntries(KINDS.map((k) => [k, []]));
  const g = new X.Game({ players: [0, 1, 2, 3].map((i) => ({ name: 'P' + i, stack: 1000, style: 'sly' })), ante: 10, rng, shuffleMode: mode, reads: false });
  const add = (kind, V, q, truth) => { const st = [], u = P.unseen(V); let t = -1; u.forEach((c, j) => { st.push(P.stateOf(V, c, q)); if (c === truth) t = j; }); if (t >= 0) out[kind].push([t, st]); };
  for (let h = 0; h < hands; h++) {
    for (const p of g.players) p.stack = 1000;
    g.startHand();
    while (g.phase !== 'done') {
      if (g.phase === 'between') {
        if (g.trace && g.street < 5 && !g.players[0].folded) {
          const V = P.seenBy(g, 0), ord = P.nextOrder(g);
          ord.forEach((id, k) => add('next' + k, V, V.drawn + k, g.deck[k]));
          for (const p of g.live()) if (p.id) add('hole', V, g.dealLog.findIndex((d) => d.id === p.id && d.k === 0), p.cards[0]);
        }
        g.proceed(); continue;
      }
      const L = g.legal(g.toAct), r = rng();
      g.act(g.toAct, L.toCall ? (r < 0.4 ? 'fold' : r < 0.95 ? 'call' : 'raise') : r < 0.35 ? 'raise' : 'check', L.minRaiseTo);
    }
  }
  return out;
}
function fit(data) {
  const th = new Float64Array(NST), m = new Float64Array(NST), v = new Float64Array(NST), cnt = new Float64Array(NST);
  for (const [, st] of data) for (const s of st) cnt[s]++;
  for (let ep = 1; ep <= 160; ep++) {
    const gr = new Float64Array(NST);
    for (const [t, st] of data) { let z = 0; const e = st.map((s) => { const x = Math.exp(th[s]); z += x; return x; }); st.forEach((s, j) => (gr[s] -= e[j] / z)); gr[st[t]] += 1; }
    for (let s = 0; s < NST; s++) { const g = gr[s] / data.length - 1e-4 * th[s]; m[s] = 0.9 * m[s] + 0.1 * g; v[s] = 0.99 * v[s] + 0.01 * g * g; th[s] += 0.12 * (m[s] / (1 - 0.9 ** ep)) / (Math.sqrt(v[s] / (1 - 0.99 ** ep)) + 1e-8); th[s] = Math.max(-7, Math.min(5, th[s])); }
  }
  return [...th].map((x, s) => (cnt[s] < 50 ? 0 : Math.round(x * 1000) / 1000));
}
// So đoán của mô hình với đếm lá, trên mẫu chưa dùng để khớp: [số mẫu, tổng −log mô hình, tổng −log đếm lá]
function score(th, data) { let a = 0, b = 0; for (const [t, st] of data) { let z = 0; for (const s of st) z += Math.exp(th[s]); a -= th[st[t]] - Math.log(z); b += Math.log(st.length); } return [data.length, a / data.length, b / data.length]; }

/* Đo ở bàn thật (ghế "Bạn" theo gợi ý, ba máy như trong game), ngay trước khi rút lá mới và trước khi lật bài.
 * hole[lá 3..5] / next[lá 4..5]: [lượt, đúng số, đúng số nếu chỉ đếm lá, Σ phần trăm đã nói cho số đứng đầu, đúng nằm trong 2 số đầu]
 * cal: [nấc 10%][lượt, trúng] cho MỌI số đã nói, tẩy và lá sắp rút. */
function measure({ n, mode, seconds, seed }) {
  const rng = S.mulberry32(seed), out = { hands: 0, hole: [0, 1, 2].map(() => [0, 0, 0, 0, 0]), next: [0, 1].map(() => [0, 0, 0, 0, 0]), turn: [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]), calH: Array.from({ length: 10 }, () => [0, 0]), calN: Array.from({ length: 10 }, () => [0, 0]) };
  const BOTS = [{ name: 'Anh Ba', style: 'pro' }, { name: 'Chị Tư', style: 'loose' }, { name: 'Bác Sáu', style: 'sly' }].slice(4 - n);
  const g = new X.Game({ players: [{ name: 'Bạn', human: true, style: 'coach', stack: 1000 }, ...BOTS.map((b) => ({ ...b, stack: 1000 }))], ante: 10, rng, shuffleMode: mode, reads: true }); g.readAll = true;
  const note = (row, cal, top, truth, cntPick) => { row[0]++; if (top[0].rank === truth) row[1]++; if (cntPick === truth) row[2]++; row[3] += top[0].p; if (top.slice(0, 2).some((x) => x.rank === truth)) row[4]++; for (const x of top) { const b = cal[Math.min(9, Math.floor(x.p * 10))]; b[0]++; if (x.rank === truth) b[1]++; } };
  const t0 = Date.now();
  while (Date.now() - t0 < seconds * 1000) {
    for (const p of g.players) p.stack = 1000;
    g.startHand(); out.hands++;
    while (g.phase !== 'done') {
      if (g.phase === 'between') {
        if (!g.players[0].folded && g.trace) {
          const r = P.predict(g, 0), V = P.seenBy(g, 0), cnt = [0, 0, 0, 0, 0, 0]; P.unseen(V).forEach((c) => cnt[c >> 2]++);
          const mx = Math.max(...cnt), best = cnt.map((c, i) => (c === mx ? i : -1)).filter((i) => i >= 0), pick = best[(rng() * best.length) | 0];
          for (const p of g.live()) {
            const o = r.seats[p.id];
            if (o.hole) note(out.hole[g.street - 3], out.calH, o.hole.top, X.rankOf(p.cards[0]), pick);
            if (o.next) { const tr = X.rankOf(g.deck[o.next.turn - 1]); note(out.next[g.street - 3], out.calN, o.next.top, tr, pick); const t = out.turn[o.next.turn - 1]; t[0]++; if (o.next.top[0].rank === tr) t[1]++; if (pick === tr) t[2]++; t[3] += o.next.top[0].p; }
          }
        }
        g.proceed(); continue;
      }
      const d = X.botDecide(g, g.toAct, rng); g.act(g.toAct, d.type, d.raiseTo);
      if (g.readError) throw g.readError;
    }
  }
  return out;
}
const add = (a, b) => { for (const k in b) { if (Array.isArray(b[k])) { a[k] = a[k] || []; add(a[k], b[k]); } else a[k] = (a[k] || 0) + b[k]; } return a; };

if (!isMainThread && workerData.measure) parentPort.postMessage(measure(workerData.measure));
else if (!isMainThread) {
  const { mode, hands, seed } = workerData, tr = samples(mode, hands, seed), te = samples(mode, Math.ceil(hands / 4), seed + 500), out = { mode, tables: {}, check: {} };
  for (const k of KINDS) { out.tables[k] = tr[k].length > 200 ? fit(tr[k]) : new Array(NST).fill(0); out.check[k] = te[k].length ? score(out.tables[k], te[k]) : null; }
  parentPort.postMessage(out);
} else if (require.main !== module) module.exports = { samples, fit, score, measure, KINDS, MODES };
else (async () => {
  const H = +(process.argv[2] || 60000), t0 = Date.now();
  const res = await Promise.all(MODES.map((mode, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { mode, hands: H, seed: 4100 + i * 7 } }); w.once('message', ok); w.once('error', no); })));
  const out = { generated: new Date().toISOString().slice(0, 10), hands: H, modes: {} };
  for (const r of res) { out.modes[r.mode] = r.tables; console.log(r.mode.padEnd(9), KINDS.map((k) => (r.check[k] ? `${k}: ${r.check[k][0]} mẫu, −log ${r.check[k][1].toFixed(3)} (đếm lá ${r.check[k][2].toFixed(3)})` : '')).join(' · ')); }
  const file = path.join(__dirname, '..', 'xito-predict-data.js');
  const write = () => fs.writeFileSync(file, '/* Sinh tự động bởi sim/run-predict.js — trọng số dấu vết xào bài và độ chính xác đo được. */\n(function (r) { r.XitoPredictData = ' + JSON.stringify(out) + '; })(typeof window !== "undefined" ? window : globalThis);\nif (typeof module !== "undefined") module.exports = (typeof window !== "undefined" ? window : globalThis).XitoPredictData;\n');
  write();                                   // các luồng đo bên dưới đọc trọng số vừa khớp từ file này
  const SEC = +(process.argv[3] || 40), pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
  const parts = await Promise.all([1, 2, 3, 4].map((k) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { measure: { n: 4, mode: 'real3', seconds: SEC, seed: 8800 + k } } }); w.once('message', ok); w.once('error', no); })));
  const m = parts.reduce((a, b) => add(a, b), {});
  const r3 = (x) => Math.round(x * 1000) / 1000, row = (r) => [r[0], ...r.slice(1).map((x) => r3(x / Math.max(1, r[0])))];
  out.measured = { players: 4, mode: 'real3', hands: m.hands, hole: m.hole.map(row), next: m.next.map(row), turn: m.turn.map(row), calH: m.calH, calN: m.calN };
  console.log(`Đo ${m.hands} ván ở bàn 4 người (xào 3 lần + kinh):`);
  m.hole.forEach((r, i) => console.log(`  tẩy, lá ${i + 3}: đúng số ${pc(r[1], r[0])} (đếm lá ${pc(r[2], r[0])}) · máy tự nói ${pc(r[3], r[0])} · trúng 1 trong 2 số đầu ${pc(r[4], r[0])} · ${r[0]} lượt`));
  m.next.forEach((r, i) => console.log(`  lá sắp rút, lá ${i + 4}: đúng số ${pc(r[1], r[0])} (đếm lá ${pc(r[2], r[0])}) · tự nói ${pc(r[3], r[0])} · 1 trong 2 số đầu ${pc(r[4], r[0])} · ${r[0]} lượt`));
  m.turn.forEach((r, i) => console.log(`  người rút thứ ${i + 1}: ${pc(r[1], r[0])} (đếm lá ${pc(r[2], r[0])}) · tự nói ${pc(r[3], r[0])}`));
  console.log('  nói bao nhiêu thì đúng bấy nhiêu? tẩy:', m.calH.map((b, i) => (b[0] > 60 ? `${i * 10}–${i * 10 + 10}%→${pc(b[1], b[0])}` : '')).filter(Boolean).join(' '), '| lá sắp rút:', m.calN.map((b, i) => (b[0] > 60 ? `${i * 10}–${i * 10 + 10}%→${pc(b[1], b[0])}` : '')).filter(Boolean).join(' '));
  write();
  console.log('Đã ghi', file, (fs.statSync(file).size / 1024).toFixed(1) + ' KB ·', ((Date.now() - t0) / 1000).toFixed(0) + 's');
})();
