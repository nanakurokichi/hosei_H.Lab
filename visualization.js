// Extracted from the supplied visualization code. Only background made configurable.
const GROUPS = [
  { id: "G1",  name: "法律・政治・社会のルール",         short: "法律・ルール",     color: "#B91C1C" },
  { id: "G2",  name: "経営・ビジネス・企画・組織",       short: "経営・企画",       color: "#0284C7" },
  { id: "G3",  name: "経済・お金・社会全体の仕組み",     short: "経済・仕組み",     color: "#1E3A8A" },
  { id: "G4",  name: "国際・異文化・言語・グローバル",   short: "国際・言語",       color: "#7C3AED" },
  { id: "G5",  name: "心理・人の心・行動の理解",         short: "心理・行動",       color: "#EC4899" },
  { id: "G6",  name: "歴史・文化・哲学・ことば",         short: "歴史・哲学・文化", color: "#92400E" },
  { id: "G7",  name: "メディア・情報発信・表現",         short: "メディア・表現",   color: "#F97316" },
  { id: "G8",  name: "建築・空間・まちづくり",           short: "建築・空間",       color: "#0D9488" },
  { id: "G9",  name: "環境・自然・サステナビリティ",     short: "環境・自然",       color: "#15803D" },
  { id: "G10", name: "ものづくり・アイデア創出",         short: "ものづくり・発想", color: "#FACC15" },
  { id: "G11", name: "地域社会・コミュニティ・現場探究", short: "地域・現場探究",   color: "#FB7185" },
  { id: "G12", name: "学際・幅広い教養・多角的視点",     short: "学際・教養",       color: "#A78BFA" },
  { id: "G13", name: "IT・AI・データ・デジタル技術",   short: "IT・AI・データ",   color: "#06B6D4" },
  { id: "G14", name: "自然科学・生命・物質・科学探究",   short: "自然科学・生命",   color: "#065F46" },
  { id: "G15", name: "健康・スポーツ・福祉・人間支援",   short: "健康・福祉",       color: "#F43F5E" }
];

function createSeededRandom(values, extraSalt = 0) {
  let h = (2166136261 ^ (extraSalt * 2654435761)) >>> 0;
  for (let i = 0; i < values.length; i++) {
    h ^= (values[i] + 1) * (i + 17);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;

  return function () {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

// ガウス乱数（Box-Muller法）
function nextGaussian(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// HEXカラーを {r, g, b} に変換
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

/**
 * ============================================================================
 * 7. 2Dスムーズノイズ ＆ ドメインワープ（煙・霧のような有機的揺らぎ）
 * ============================================================================
 */
function createNoise2D(rng) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a, b, t) {
    return a + t * (b - a);
  }
  function hashVal(ix, iy) {
    return perm[(perm[ix & 255] + (iy & 255)) & 255] / 255.0;
  }

  function noise(x, y) {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const xf = x - X;
    const yf = y - Y;
    const u = fade(xf);
    const v = fade(yf);

    const n00 = hashVal(X, Y);
    const n10 = hashVal(X + 1, Y);
    const n01 = hashVal(X, Y + 1);
    const n11 = hashVal(X + 1, Y + 1);

    const nx0 = lerp(n00, n10, u);
    const nx1 = lerp(n01, n11, u);
    return lerp(nx0, nx1, v) * 2 - 1; // -1..1
  }

  // 3オクターブ fBm（フラクタルブラウン運動）
  return function fbm(x, y) {
    let val = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let o = 0; o < 3; o++) {
      val += amp * noise(x * freq, y * freq);
      freq *= 2.03;
      amp *= 0.5;
    }
    return val;
  };
}

/**
 * ============================================================================
 * 8. 15次元 Catmull-Rom スプライン輪郭の高速角度ルックアップテーブル（LUT）生成
 *    各角度 theta における中心からの半径 r(theta) を事前計算し、
 *    ピクセル単位の確率的拡散（Stochastic Jitter）を O(1) で超高速判定する。
 * ============================================================================
 */
function buildRadialLUT(values, rMax, smoothAlpha = 0.10, lutSize = 720) {
  const N = 15;
  const rMin = rMax * 0.20;
  const pts = [];

  for (let i = 0; i < N; i++) {
    const prev = values[(i - 1 + N) % N];
    const curr = values[i];
    const next = values[(i + 1) % N];
    const vSmooth = (1 - 2 * smoothAlpha) * curr + smoothAlpha * prev + smoothAlpha * next;
    const clamped = Math.max(0, Math.min(4, vSmooth));
    const r = rMin + (rMax - rMin) * Math.pow(clamped / 4, 1.25);
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / N;
    pts.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
  }

  // Catmull-Rom スプラインを高密度にサンプリングし、角度バケットへ格納
  const lut = new Float32Array(lutSize);
  lut.fill(rMin);
  const samplesPerSeg = 64;

  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % N];
    const p3 = pts[(i + 2) % N];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    for (let s = 0; s <= samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const mt = 1 - t;
      const x = mt * mt * mt * p1.x + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * p2.x;
      const y = mt * mt * mt * p1.y + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * p2.y;

      let ang = Math.atan2(y, x); // -PI .. PI
      if (ang < 0) ang += Math.PI * 2;
      const idx = Math.floor((ang / (Math.PI * 2)) * lutSize) % lutSize;
      lut[idx] = Math.hypot(x, y);
    }
  }

  // 欠損バケットがあれば隣接補間
  for (let k = 0; k < lutSize; k++) {
    if (lut[k] <= 0) {
      lut[k] = lut[(k - 1 + lutSize) % lutSize];
    }
  }
  return lut;
}

/**
 * ============================================================================
 * 9. HTML5 Canvas 2D ImageData 惑星レンダラー（App White クリーン仕様）
 *    - 2Dノイズ・ドメインワープ ＋ ピクセル単位の確率的拡散（Stochastic Jitter）
 *    - App White (#F5F4F2) 背景（アナログフィルムノイズ・キズなし）
 *    - 奥から手前へ滑らかに濃淡が変化するグラデーション惑星リング
 *    - 縁白なし・縦長の4芒星
 * ============================================================================
 */
function renderAnalogFilmPlanet(canvasEl, userValues, options = {}) {
  if (!canvasEl) return null;

  const size = options.size || 520;
  const salt = options.salt || 1;
  const scale = size / 520;

  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d", { willReadFrequently: true });

  const cx = size / 2;
  const cy = size / 2;
  const rMax = size * 0.365;

  // 1) 配列決定論的RNG（リング角度と星位置は配列固有に固定）
  const shapeRng = createSeededRandom(userValues, 0);
  const sign = shapeRng() < 0.5 ? -1 : 1;
  const magnitude = 10 + shapeRng() * 35;
  const tiltDeg = sign * magnitude;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const starTheta = Math.PI * (0.15 + shapeRng() * 0.70);

  // ドメインワープ・拡散用RNG
  const organicRng = createSeededRandom(userValues, salt * 97);
  const fbm = createNoise2D(organicRng);

  // 2) 上位3ジャンル抽出（同点時はインデックス順）
  const ranked = userValues
    .map((val, idx) => ({ val, idx, color: GROUPS[idx].color }))
    .filter((item) => item.val > 0)
    .sort((a, b) => (b.val - a.val) || (a.idx - b.idx));

  const top3 = ranked.slice(0, 3);
  const primaryHex = top3[0] ? top3[0].color : "#06B6D4";
  const primaryRgb = hexToRgb(primaryHex);

  // 各TOPスポットの座標・半径・RGB設定
  const spots = top3.map((item, rank) => {
    const ratio = item.val / 4;
    const angle = -Math.PI / 2 + (2 * Math.PI * item.idx) / 15;
    const dist = rMax * (0.24 + ratio * 0.46);
    return {
      x: cx + dist * Math.cos(angle),
      y: cy + dist * Math.sin(angle),
      radius: rMax * (rank === 0 ? 0.76 : rank === 1 ? 0.66 : 0.56),
      rgb: hexToRgb(item.color),
      weight: rank === 0 ? 1.0 : rank === 1 ? 0.92 : 0.85
    };
  });

  // 3) マット背景の塗りつぶし（App White #F5F4F2）
  ctx.fillStyle = options.background || "#F5F4F2";
  ctx.fillRect(0, 0, size, size);

  // 4) 惑星リング設定（太さを半分に調整し、奥の薄い色から手前の濃い色へシームレスに繋ぐグラデーション）
  const rx = rMax * 1.22;
  const ry = rMax * 0.35;
  const ringLineWidth = Math.max(1.2, size * 0.0055);
  const clipPad = ringLineWidth * 2;

  function createRingGradient() {
    const grad = ctx.createLinearGradient(0, -ry, 0, ry);
    grad.addColorStop(0.0, `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.20)`);
    grad.addColorStop(0.5, `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.56)`);
    grad.addColorStop(1.0, `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.95)`);
    return grad;
  }

  // 奥側半分（y < 0 領域のみクリッピングして描画）
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);
  ctx.beginPath();
  ctx.rect(-rx - clipPad, -ry - clipPad, (rx + clipPad) * 2, ry + clipPad);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = createRingGradient();
  ctx.lineWidth = ringLineWidth;
  ctx.stroke();
  ctx.restore();

  // 5) 15次元シルエットの角度LUT構築
  const lutSize = 720;
  const radialLUT = buildRadialLUT(userValues, rMax, 0.10, lutSize);

  // 6) ImageData によるピクセル単位の確率的拡散 ＆ ドメインワープ合成
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;

  const warpFreq = 0.0135 / scale;
  const warpAmp = 14.0 * scale;
  const jitterBase = 5.8 * scale;
  const featherWidth = 16.0 * scale;

  for (let py = 0; py < size; py++) {
    const dy = py - cy;
    if (Math.abs(dy) > rMax * 1.48) continue;

    for (let px = 0; px < size; px++) {
      const dx = px - cx;
      if (Math.abs(dx) > rMax * 1.48) continue;

      // 2Dノイズ・ドメインワープ（煙・霧のような有機的な揺らぎ）
      const nx = px * warpFreq;
      const ny = py * warpFreq;
      const wx = fbm(nx, ny) * warpAmp;
      const wy = fbm(nx + 31.7, ny + 17.3) * warpAmp;

      // ピクセル単位の確率的拡散（Stochastic Gaussian Jitter）
      const jx = nextGaussian(organicRng) * jitterBase;
      const jy = nextGaussian(organicRng) * jitterBase;

      const evalX = dx + wx + jx;
      const evalY = dy + wy + jy;
      const dist = Math.hypot(evalX, evalY);

      let ang = Math.atan2(evalY, evalX);
      if (ang < 0) ang += Math.PI * 2;
      const lutIdx = Math.floor((ang / (Math.PI * 2)) * lutSize) % lutSize;
      const boundaryR = radialLUT[lutIdx];

      const distFromEdge = dist - boundaryR;
      if (distFromEdge > featherWidth) continue;

      // エッジ付近のフロストガラス風グラデーション減衰
      let alpha = 1.0;
      if (distFromEdge > -featherWidth * 0.45) {
        const t = Math.max(0, Math.min(1, (distFromEdge + featherWidth * 0.45) / (featherWidth * 1.45)));
        alpha = (1 - t) * (1 - t);
      }
      if (alpha <= 0.004) continue;

      // TOP3スポットの放射状カラーブレンド
      let r = primaryRgb.r;
      let g = primaryRgb.g;
      let b = primaryRgb.b;

      const samplePx = cx + evalX;
      const samplePy = cy + evalY;

      for (let s = 0; s < spots.length; s++) {
        const sp = spots[s];
        const sDist = Math.hypot(samplePx - sp.x, samplePy - sp.y);
        if (sDist < sp.radius * 1.45) {
          const norm = sDist / sp.radius;
          const w = Math.exp(-norm * norm * 1.85) * sp.weight * 0.78;
          r = r * (1 - w) + sp.rgb.r * w;
          g = g * (1 - w) + sp.rgb.g * w;
          b = b * (1 - w) + sp.rgb.b * w;
        }
      }

      // 既存ピクセル（App White背景＋後ろ側リング）へアルファ合成
      const idx = (py * size + px) * 4;
      const invA = 1 - alpha;
      data[idx]     = Math.round(data[idx] * invA + r * alpha);
      data[idx + 1] = Math.round(data[idx + 1] * invA + g * alpha);
      data[idx + 2] = Math.round(data[idx + 2] * invA + b * alpha);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // 7) 惑星リング（手前側半分：y >= 0 領域のみクリッピング）＋ 縁白なし・縦長の4芒星
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);

  ctx.save();
  ctx.beginPath();
  ctx.rect(-rx - clipPad, 0, (rx + clipPad) * 2, ry + clipPad);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = createRingGradient();
  ctx.lineWidth = ringLineWidth;
  ctx.stroke();
  ctx.restore();

  // 手前側軌道上の星（縁白なし・縦長4芒星）
  const sx = rx * Math.cos(starTheta);
  const sy = ry * Math.sin(starTheta);
  const starOuterY = size * 0.032;
  const starOuterX = size * 0.014;
  const starInnerR = size * 0.0048;

  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 4;
    let vx, vy;
    if (i % 2 === 0) {
      vx = sx + starOuterX * Math.cos(a);
      vy = sy + starOuterY * Math.sin(a);
    } else {
      vx = sx + starInnerR * Math.cos(a);
      vy = sy + starInnerR * Math.sin(a);
    }
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = primaryHex;
  ctx.globalAlpha = 0.98;
  ctx.fill();

  ctx.restore();

  // 8) 光の粒子（ホワイトボケ粒子 ＋ 4芒星スパークル）をランダム配置
  const particleCount = 38;
  for (let i = 0; i < particleCount; i++) {
    // 中心のオーラ付近にやや集まりつつ全体にも散らばる有機的な分布
    const isCoreCluster = organicRng() < 0.68;
    let px, py;
    if (isCoreCluster) {
      const spread = rMax * 0.62;
      px = cx + nextGaussian(organicRng) * spread;
      py = cy + nextGaussian(organicRng) * spread;
    } else {
      px = size * (0.08 + organicRng() * 0.84);
      py = size * (0.08 + organicRng() * 0.84);
    }

    const sizeRoll = organicRng();
    const pRadius = sizeRoll < 0.55
      ? (1.2 + organicRng() * 1.8) * scale
      : sizeRoll < 0.88
        ? (3.0 + organicRng() * 2.6) * scale
        : (5.6 + organicRng() * 2.8) * scale;

    const alpha = 0.45 + organicRng() * 0.50;

    // ソフトな光のボケ円（RadialGradient）
    const glow = ctx.createRadialGradient(px, py, 0, px, py, pRadius);
    glow.addColorStop(0.0, `rgba(255, 255, 255, ${Math.min(1, alpha + 0.15).toFixed(2)})`);
    glow.addColorStop(0.45, `rgba(255, 255, 255, ${(alpha * 0.72).toFixed(2)})`);
    glow.addColorStop(1.0, "rgba(255, 255, 255, 0)");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, pRadius, 0, Math.PI * 2);
    ctx.fill();

    // 一部の明るい粒子には繊細な白い4芒星スパークルを重ねる
    if (sizeRoll > 0.84) {
      const flareR = pRadius * 1.45;
      const flareInner = flareR * 0.22;
      ctx.save();
      ctx.translate(px, py);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 === 0 ? flareR : flareInner;
        const a = -Math.PI / 2 + (Math.PI * k) / 4;
        const fx = r * Math.cos(a);
        const fy = r * Math.sin(a);
        if (k === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha + 0.1).toFixed(2)})`;
      ctx.fill();
      ctx.restore();
    }
  }

  return { tiltDeg, primaryHex };
}
