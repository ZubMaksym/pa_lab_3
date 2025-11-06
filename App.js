const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const radius = 22;
const nodes = [];
const n = 6; // 6 vertices -> 15 edges
const edges = []; // {a,b}
const edgeIndex = {}; // map 'a-b' -> idx
let redMask = 0, blueMask = 0; // bitmasks for edges
let turn = 'human'; // 'human' or 'computer'
let humanColor = 'red'; // human plays red, computer blue
let levelSelect = document.getElementById('level');
let starterSelect = document.getElementById('starter');
const restartBtn = document.getElementById('restart');
const log = document.getElementById('log');

// precompute node positions (circle)
(function initNodes() {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 80;
    for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + i * (2 * Math.PI / n);
        nodes.push({ x: cx + R * Math.cos(ang), y: cy + R * Math.sin(ang) });
    }
    // edges
    let idx = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        edges.push({ a: i, b: j });
        edgeIndex[`${i}-${j}`] = idx;
        edgeIndex[`${j}-${i}`] = idx;
        idx++;
    }
})();

const triangles = []; // list of triples of edge indices that form triangles
(function buildTriangles() {
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
        const e1 = edgeIndex[`${a}-${b}`];
        const e2 = edgeIndex[`${a}-${c}`];
        const e3 = edgeIndex[`${b}-${c}`];
        triangles.push([e1, e2, e3]);
    }
})();

function draw() {
    ctx.clearRect(0, 0, W, H);
    // background
    ctx.fillStyle = '#e4e4e4ff';
    ctx.fillRect(0, 0, W, H);
    // edges
    for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const a = nodes[e.a], b = nodes[e.b];
        const owned = ((redMask >> i) & 1) ? 'red' : ((blueMask >> i) & 1 ? 'blue' : null);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineWidth = 6;
        if (owned === 'red') {
            ctx.strokeStyle = '#ef4444';
        } else if (owned === 'blue') {
            ctx.strokeStyle = '#60a5fa';
        } else {
            ctx.strokeStyle = '#213547';

        }
        ctx.stroke();
        ctx.setLineDash([]);
    }
    // nodes
    for (let i = 0; i < n; i++) {
        const p = nodes[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#334155';
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), p.x, p.y);
    }
}

draw();

function getEdgeAt(x, y) {
    // find nearest line within tolerance
    const tol = 10;
    for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const A = nodes[e.a], B = nodes[e.b];
        const d = pointLineDistance(x, y, A.x, A.y, B.x, B.y);
        // also check projection within segment
        const proj = projectionFactor(x, y, A.x, A.y, B.x, B.y);
        if (d < tol && proj > 0 && proj < 1) return i;
    }
    return null;
}

canvas.addEventListener('click', (ev) => {
    if (turn !== 'human') return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left, y = ev.clientY - rect.top;
    const idx = getEdgeAt(x, y);
    if (idx === null) return;
    if (((redMask >> idx) & 1) || ((blueMask >> idx) & 1)) { return; }
    // make human move
    if (humanColor === 'red') redMask |= (1 << idx); else blueMask |= (1 << idx);
    draw();
    if (checkTriangle(humanColor)) {
        log.innerText = 'Ви створили трикутник. Ви програли.'; return;
    }
    if (isFull()) { log.innerText = 'Нічия (всі ребра зайняті).'; return; }
    turn = 'computer';
    setTimeout(computerMove, 60);
});

restartBtn.addEventListener('click', () => { reset(); });

function reset() {
    redMask = 0; blueMask = 0; turn = starterSelect.value;
    log.innerText = 'Гра почалася. Рівень: ' + levelSelect.value;
    draw();
    if (turn === 'computer') setTimeout(computerMove, 120);
}

// geometry helpers
function pointLineDistance(px, py, x1, y1, x2, y2) {
    const A = px - x1, B = py - y1, C = x2 - x1, D = y2 - y1;
    const dot = A * C + B * D;
    const len2 = C * C + D * D;
    const proj = dot / len2;
    const qx = x1 + proj * C, qy = y1 + proj * D;
    const dx = px - qx, dy = py - qy;
    return Math.sqrt(dx * dx + dy * dy);
}
function projectionFactor(px, py, x1, y1, x2, y2) {
    const A = px - x1, B = py - y1, C = x2 - x1, D = y2 - y1;
    const dot = A * C + B * D; const len2 = C * C + D * D; return dot / len2;
}

// game logic helpers
function checkTriangle(color) {
    const mask = (color === 'red') ? redMask : blueMask;
    for (const tri of triangles) {
        if (((mask >> tri[0]) & 1) && ((mask >> tri[1]) & 1) && ((mask >> tri[2]) & 1)) return true;
    }
    return false;
}
function isFull() { return ((redMask | blueMask) === ((1 << edges.length) - 1)); }

// Computer move
const memo = new Map();
function computerMove() {
    const level = levelSelect.value;
    // easy: random available edge
    const avail = availableEdges();
    if (avail.length === 0) { log.innerText = 'Нічия.'; return; }
    if (level === 'easy') {
        const pick = avail[Math.floor(Math.random() * avail.length)];
        blueMask |= (1 << pick);
        draw();
        if (checkTriangle('blue')) { log.innerText = 'Комп\'ютер створив трикутник. Ви виграли!'; return; }
        turn = 'human'; log.innerText = 'Ваш хід.'; return;
    }
    // medium/hard: alpha-beta
    // medium: limited depth and small randomness
    const humanIsRed = (humanColor === 'red');
    const maxDepth = (level === 'medium') ? 5 : 20; // 20 ~ effectively unlimited for 15 edges
    const start = performance.now();
    const stateKey = stateHash(redMask, blueMask, 'blue');
    const best = alphaBetaRoot(redMask, blueMask, maxDepth);
    const elapsed = Math.round(performance.now() - start);
    const chosen = best.move;
    if (chosen == null) { // fallback
        const pick = avail[Math.floor(Math.random() * avail.length)];
        blueMask |= (1 << pick);
    } else {
        blueMask |= (1 << chosen);
    }
    draw();
    if (checkTriangle('blue')) { log.innerText = `Комп'ютер створив трикутник. Ви виграли! (обчисл. ${elapsed}ms)`; return; }
    turn = 'human'; log.innerText = `Ваш хід. (комп обрав ребро ${(chosen != null) ? chosen + 1 : 'рандом'}, time: ${elapsed}ms)`;
}

function availableEdges() {
    const arr = [];
    const used = redMask | blueMask;
    for (let i = 0; i < edges.length; i++) if (((used >> i) & 1) === 0) arr.push(i);
    return arr;
}

// Minimax with alpha-beta where computer is MAX
// Utility: +1000 computer win, -1000 computer loss. Nonterminal -> heuristic.

function stateHash(r, b, turnP) { return `${r}_${b}_${turnP}`; }

function alphaBetaRoot(rMask, bMask, maxDepth) {
    const player = 'blue';
    let bestVal = -Infinity; let bestMove = null;
    const moves = availableEdgesFromMasks(rMask, bMask);
    // move ordering: prefer moves that avoid making triangle
    for (const m of moves) {
        const newB = bMask | (1 << m);
        if (checkTriangleMask(newB, 'blue')) {
            // this move loses immediately -> skip in ordering but may be only move
        }
    }
    for (const m of moves) {
        const newB = bMask | (1 << m);
        const terminal = checkTriangleMask(newB, 'blue') || ((rMask | newB) === ((1 << edges.length) - 1));
        let val;
        if (terminal) {
            if (checkTriangleMask(newB, 'blue')) val = -1000; else val = 0;
        } else {
            val = alphaBeta(rMask, newB, 1, maxDepth, -Infinity, Infinity, 'human');
        }
        if (val > bestVal) { bestVal = val; bestMove = m; }
    }
    return { move: bestMove, value: bestVal };
}

function alphaBeta(rMask, bMask, depth, maxDepth, alpha, beta, turnPlayer) {
    // turnPlayer: 'human' (red) or 'computer' (blue) thinking
    const key = stateHash(rMask, bMask, turnPlayer) + '_' + depth;
    if (memo.has(key)) return memo.get(key);
    // terminal checks
    if (checkTriangleMask(bMask, 'blue')) { memo.set(key, -1000); return -1000; }
    if (checkTriangleMask(rMask, 'red')) { memo.set(key, 1000); return 1000; }
    const used = rMask | bMask;
    if (used === ((1 << edges.length) - 1)) { memo.set(key, 0); return 0; }
    if (depth >= maxDepth) { const h = heuristic(rMask, bMask); memo.set(key, h); return h; }

    if (turnPlayer === 'computer') {
        let value = -Infinity;
        const moves = availableEdgesFromMasks(rMask, bMask);
        for (const m of moves) {
            const nb = bMask | (1 << m);
            // if creating triangle for computer -> losing immediate
            if (checkTriangleMask(nb, 'blue')) { value = Math.max(value, -1000); alpha = Math.max(alpha, value); if (alpha >= beta) break; continue; }
            const v = alphaBeta(rMask, nb, depth + 1, maxDepth, alpha, beta, 'human');
            value = Math.max(value, v);
            alpha = Math.max(alpha, value);
            if (alpha >= beta) break;
        }
        memo.set(key, value); return value;
    } else {
        // human (red) tries to maximize their utility -> which is negative for computer
        let value = Infinity;
        const moves = availableEdgesFromMasks(rMask, bMask);
        for (const m of moves) {
            const nr = rMask | (1 << m);
            if (checkTriangleMask(nr, 'red')) { value = Math.min(value, 1000); beta = Math.min(beta, value); if (alpha >= beta) break; continue; }
            const v = alphaBeta(nr, bMask, depth + 1, maxDepth, alpha, beta, 'computer');
            value = Math.min(value, v);
            beta = Math.min(beta, value);
            if (alpha >= beta) break;
        }
        memo.set(key, value); return value;
    }
}

function availableEdgesFromMasks(rMask, bMask) {
    const arr = []; const used = rMask | bMask; for (let i = 0; i < edges.length; i++) if (((used >> i) & 1) === 0) arr.push(i); return arr;
}

function checkTriangleMask(mask, color) {
    for (const tri of triangles) {
        if (((mask >> tri[0]) & 1) && ((mask >> tri[1]) & 1) && ((mask >> tri[2]) & 1)) return true;
    }
    return false;
}

function heuristic(rMask, bMask) {
    // prefer states where computer has fewer '2-of-3' nearly-complete triangles and opponent has more dangerous ones for opponent
    let score = 0;
    for (const tri of triangles) {
        const rCount = (((rMask >> tri[0]) & 1) + ((rMask >> tri[1]) & 1) + ((rMask >> tri[2]) & 1));
        const bCount = (((bMask >> tri[0]) & 1) + ((bMask >> tri[1]) & 1) + ((bMask >> tri[2]) & 1));
        if (bCount === 2 && rCount === 0) score += 30; // computer close to losing (has 2 edges) => bad
        if (rCount === 2 && bCount === 0) score -= 40; // human close to losing => good for computer
        // also small contributions from single edges
        score += (bCount - rCount) * 3;
    }
    return score;
}

// small UI: when starter/level change
levelSelect.addEventListener('change', () => { memo.clear(); log.innerText = 'Level: ' + levelSelect.value; });
starterSelect.addEventListener('change', () => { });

// init
reset();