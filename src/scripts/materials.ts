/* ================= Материалы: процедурные текстуры гранул =================
     pal — цвета гранул и их доля, r — радиус гранулы в px (для текстуры 1024 px),
     asp — вытянутость, bind — цвет связующего в зазорах, cov — плотность укладки (меньше 1 — видны поры),
     rough и bump — шероховатость и высота рельефа для 3D-сцены */
export interface Material {
  bind: string;
  pal: [string, number][];
  r: [number, number];
  asp: number;
  jit: number;
  rough: number;
  bump: number;
  cov?: number;
  noise?: number;
}

export const materials: Record<string, Material> = {
    epdmBlue:  { bind: '#132A6B', pal: [['#2F5FD6', 46], ['#3B6CE2', 20], ['#2551C2', 16], ['#5C86EF', 9], ['#1B3B98', 5], ['#86A3F2', 3]], r: [9.5, 18], asp: 1.55, jit: .16, rough: .74, bump: 2.4 },
    epdmRed:   { bind: '#5A1C11', pal: [['#C8432B', 46], ['#D5523A', 20], ['#B03823', 16], ['#E0755B', 9], ['#8E2B1B', 5], ['#E89580', 3]], r: [9.5, 18], asp: 1.55, jit: .16, rough: .74, bump: 2.4 },
    epdmGrey:  { bind: '#6C7380', pal: [['#BFC4CC', 40], ['#CCD0D7', 22], ['#AEB4BE', 18], ['#E3E6EA', 12], ['#8D94A0', 8]], r: [9.5, 18], asp: 1.55, jit: .1, rough: .76, bump: 2.4 },
    epdmGreen: { bind: '#163D26', pal: [['#3A9960', 46], ['#46A86C', 20], ['#2E8351', 16], ['#6DC08C', 9], ['#235F3B', 5], ['#8FD1A8', 3]], r: [9.5, 18], asp: 1.55, jit: .16, rough: .74, bump: 2.4 },
    crumb:     { bind: '#07080A', pal: [['#26282D', 34], ['#1E2024', 28], ['#2F3238', 20], ['#3B3E45', 12], ['#4E525A', 6]], r: [13, 26], asp: 2.1, jit: .2, rough: .92, bump: 3.2, cov: .9 },
    poly:      { bind: '#4D5467', pal: [['#7A8296', 40], ['#868EA1', 26], ['#6E768A', 22], ['#9AA2B4', 12]], r: [5, 10], asp: 1.4, jit: .1, rough: .82, bump: 1.6 },
    terra:     { bind: '#56472F', pal: [['#C8B68E', 26], ['#D8C9A6', 20], ['#B5A175', 18], ['#E7DDC3', 12], ['#A08A5F', 12], ['#8A7550', 7], ['#F3EEE0', 5]], r: [11, 21], asp: 1.5, jit: .12, rough: .9, bump: 3, cov: .84 },
    base:      { bind: '#7A808A', pal: [['#A7ADB5', 28], ['#979DA7', 24], ['#B9BDC4', 18], ['#848A94', 16], ['#CBCED3', 9], ['#666C76', 5]], r: [4.5, 11], asp: 1.5, jit: .1, rough: .96, bump: 1.6, noise: 20 },
    // для макетов этапов: газон и асфальт дорожек
    grass:     { bind: '#2F5A2E', pal: [['#5E9A4E', 34], ['#6FAA58', 24], ['#4F8A43', 20], ['#86B96A', 12], ['#3F7238', 10]], r: [3, 7], asp: 2.6, jit: .14, rough: .95, bump: 1.4 },
    asphalt:   { bind: '#2E3136', pal: [['#4A4E55', 34], ['#555A61', 26], ['#3F4349', 22], ['#666B72', 12], ['#7C8188', 6]], r: [2.2, 5], asp: 1.4, jit: .1, rough: .92, bump: 1.2, noise: 22 }
};
export function rng(seed: number) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shade(hex: string, f: number) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.round((n >> 16) * f)), g = Math.min(255, Math.round((n >> 8 & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
}
  // Рисует гранулы: цветную текстуру и карту рельефа (светлое — выпуклое, тёмное — зазоры)
export function paint(key: string, w: number, h: number, seed: number, scale = 1) {
    var m = materials[key], s = scale || 1, rand = rng(seed);
    var col = document.createElement('canvas'), bmp = document.createElement('canvas');
    col.width = bmp.width = w; col.height = bmp.height = h;
    var c = col.getContext('2d')!, b = bmp.getContext('2d')!;
    c.fillStyle = m.bind; c.fillRect(0, 0, w, h);
    b.fillStyle = '#000'; b.fillRect(0, 0, w, h);
    var total = 0; m.pal.forEach(function (p) { total += p[1]; });
    var r0 = m.r[0] * s, r1 = m.r[1] * s, cell = (r0 + r1) * .86;
    const list: number[][] = [];
    for (var y = -cell; y < h + cell; y += cell) for (var x = -cell; x < w + cell; x += cell) {
      if (rand() < (m.cov || 1)) list.push([x + rand() * cell, y + rand() * cell]);
      if (rand() < .22) list.push([x + rand() * cell, y + rand() * cell]);
    }
    // случайный порядок — гранулы перекрывают друг друга, как в настоящей смеси
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), tmp = list[i]; list[i] = list[j]; list[j] = tmp; }
    var lw = Math.max(.6, s);
    list.forEach(function (p) {
      var x = p[0], y = p[1], r = r0 + rand() * (r1 - r0), a = 1 + rand() * (m.asp - 1), rot = rand() * Math.PI, n = 6 + Math.floor(rand() * 4);
      var path = new Path2D(), cr = Math.cos(rot), sr = Math.sin(rot), V = [];
      for (var k = 0; k < n; k++) {
        var ang = k / n * Math.PI * 2 + (rand() - .5) * .8, rr = r * (.62 + rand() * .45);
        var px = Math.cos(ang) * rr * a, py = Math.sin(ang) * rr;
        V.push([x + px * cr - py * sr, y + px * sr + py * cr]);
      }
      // углы гранулы слегка скруглены: резаная резина, а не идеальный многоугольник
      var rc = .22 + rand() * .2;
      for (var k2 = 0; k2 < n; k2++) {
        var P0 = V[(k2 + n - 1) % n], P1 = V[k2], P2 = V[(k2 + 1) % n];
        var ax = P1[0] + (P0[0] - P1[0]) * rc, ay = P1[1] + (P0[1] - P1[1]) * rc;
        if (k2) path.lineTo(ax, ay); else path.moveTo(ax, ay);
        path.quadraticCurveTo(P1[0], P1[1], P1[0] + (P2[0] - P1[0]) * rc, P1[1] + (P2[1] - P1[1]) * rc);
      }
      path.closePath();
      var q = rand() * total, hex = m.pal[0][0];
      for (var z = 0; z < m.pal.length; z++) { q -= m.pal[z][1]; if (q <= 0) { hex = m.pal[z][0]; break; } }
      c.fillStyle = shade(hex, 1 + (rand() - .5) * m.jit * 2); c.fill(path);
      // объём гранулы: свет сверху слева
      var g = c.createLinearGradient(x - r, y - r, x + r, y + r);
      g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
      c.fillStyle = g; c.fill(path);
      c.lineWidth = lw; c.strokeStyle = 'rgba(0,0,0,.2)'; c.stroke(path);
      var v = 120 + Math.floor(rand() * 110), v2 = Math.floor(v * .4);
      var bg = b.createRadialGradient(x - r * .2, y - r * .25, r * .1, x, y, r * 1.1);
      bg.addColorStop(0, 'rgb(' + v + ',' + v + ',' + v + ')'); bg.addColorStop(1, 'rgb(' + v2 + ',' + v2 + ',' + v2 + ')');
      b.fillStyle = bg; b.fill(path);
    });
    // мелкое зерно поверх
    var amp = m.noise || 12, id = c.getImageData(0, 0, w, h), d = id.data;
    for (var e = 0; e < d.length; e += 4) { var nn = (Math.random() - .5) * amp; d[e] += nn; d[e + 1] += nn; d[e + 2] += nn; }
    c.putImageData(id, 0, 0);
    return { col: col, bmp: bmp };
}
