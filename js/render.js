/* Prism Rush drawing layer: particles, scenery, hazards, the cube and overlays.
   Loaded right after js/game.js. It reads live game state through window.PrismBridge,
   which exposes the values and getters from the main game closure. */
window.PrismRenderer = ((S) => {
  // Fail loudly at load if the drawing layer and the game bridge disagree,
  // instead of throwing inside the frame loop and leaving the map undrawn.
  const REQUIRED = ['ctx', 'view', 'game', 'visual', 'particles', 'groundSegs', 'reduceMotion', 'hsla', 'hsl', 'clamp', 'mod', 'hash', 'TAU', 'START', 'getPalette', 'map', 'checkpoints', 'padList', 'orbList', 'skin'];
  const missing = REQUIRED.filter((k) => !(k in S));
  if (missing.length) throw new Error('PrismRenderer: window.PrismBridge is missing: ' + missing.join(', '));
  with (S) {
    /* ================= Particles ================= */
    function addParticle(opt) {
      if (particles.length > 480) particles.shift();
      const p = Object.assign({
        x: 0, y: 0, vx: 0, vy: 0, grav: 0, drag: 0, life: 0.5, maxLife: 0, size: 0.1,
        rot: Math.random() * TAU, spin: 0, hue: 190, sat: 100, light: 68, alpha: 1, shape: 'square', grow: 0,
      }, opt);
      if (!p.maxLife) p.maxLife = p.life;
      particles.push(p);
      return p;
    }

    function emitJumpDust(p) {
      const pal = getPalette();
      for (let i = 0; i < 7; i++) {
        addParticle({
          x: p.x + 0.3 + Math.random() * 0.36, y: p.y + 0.04, vx: -1.5 + Math.random() * 1.5, vy: 0.25 + Math.random() * 1.1,
          grav: 4, drag: 0.9, life: 0.2 + Math.random() * 0.18, size: 0.045 + Math.random() * 0.055,
          hue: i % 2 ? pal.hueA : pal.hueB, light: 72, shape: 'square', spin: (Math.random() - 0.5) * 10,
        });
      }
    }

    function emitLandingDust(p) {
      const pal = getPalette();
      for (let i = 0; i < 9; i++) {
        addParticle({
          x: p.x + 0.2 + Math.random() * 0.6, y: p.y + 0.05, vx: -2.2 + Math.random() * 2.8, vy: 0.15 + Math.random() * 1.25,
          grav: 5, drag: 1.2, life: 0.22 + Math.random() * 0.22, size: 0.04 + Math.random() * 0.06,
          hue: pal.hueA, light: 74, shape: 'square', spin: (Math.random() - 0.5) * 12,
        });
      }
    }

    function emitTrail(p) {
      const pal = getPalette();
      addParticle({
        x: p.x + 0.32 + Math.random() * 0.28, y: p.y + 0.28 + Math.random() * 0.42, vx: -0.6 - Math.random() * 0.8, vy: (Math.random() - 0.5) * 0.5,
        drag: 1.2, life: 0.22 + Math.random() * 0.14, size: 0.06 + Math.random() * 0.075,
        hue: Math.random() < 0.55 ? pal.hueA : pal.hueB, light: 68, alpha: 0.8, shape: 'square', spin: (Math.random() - 0.5) * 8,
      });
    }

    function emitPadBurst(pad) {
      for (let i = 0; i < 12; i++) {
        addParticle({
          x: pad.x + 0.2 + Math.random() * 0.6, y: pad.y + 0.12, vx: (Math.random() - 0.5) * 3.2, vy: 2 + Math.random() * 4.2,
          grav: 7, drag: 0.9, life: 0.22 + Math.random() * 0.2, size: 0.05 + Math.random() * 0.05,
          hue: 46, light: 68, shape: 'square', spin: (Math.random() - 0.5) * 12,
        });
      }
      addParticle({ x: pad.x + 0.5, y: pad.y + 0.25, life: 0.3, size: 0.2, grow: 6.5, hue: 46, light: 68, shape: 'ring', alpha: 0.85 });
    }

    function emitOrbBurst(orb) {
      addParticle({ x: orb.x, y: orb.y, life: 0.34, size: 0.22, grow: 7.5, hue: 48, light: 70, shape: 'ring', alpha: 0.9 });
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * TAU;
        addParticle({
          x: orb.x, y: orb.y, vx: Math.cos(a) * (1 + Math.random() * 2.6), vy: Math.sin(a) * (1 + Math.random() * 2.6) + 1.2,
          grav: 5, drag: 1, life: 0.25 + Math.random() * 0.3, size: 0.045 + Math.random() * 0.06,
          hue: i % 2 ? 48 : 36, light: 70, shape: i % 2 ? 'square' : 'triangle', spin: (Math.random() - 0.5) * 12,
        });
      }
    }

    function emitCheckpointPing(x, y) {
      addParticle({ x, y, life: 0.55, size: 0.16, grow: 4.2, hue: 86, light: 70, shape: 'ring', alpha: 0.85 });
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * TAU;
        addParticle({
          x, y, vx: Math.cos(a) * (0.8 + Math.random() * 2.2), vy: Math.sin(a) * (0.8 + Math.random() * 2.2) + 0.8,
          grav: 3.5, drag: 1.1, life: 0.4 + Math.random() * 0.4, size: 0.045 + Math.random() * 0.06,
          hue: i % 3 === 0 ? 55 : 88, light: 72, shape: i % 2 ? 'square' : 'triangle', spin: (Math.random() - 0.5) * 12,
        });
      }
    }

    function spawnDeathBurst(pal) {
      const p = game.player, cx = p.x + 0.5, cy = p.y + 0.5;
      addParticle({ x: cx, y: cy, life: 0.38, size: 0.16, grow: 10, hue: pal.hueB, light: 70, shape: 'ring', alpha: 0.9 });
      for (let i = 0; i < 54; i++) {
        const ang = Math.random() * TAU, sp = 2 + Math.random() * 11;
        addParticle({
          x: cx + (Math.random() - 0.5) * 0.55, y: cy + (Math.random() - 0.5) * 0.55,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp + 2.2,
          grav: 16, drag: 0.8, life: 0.4 + Math.random() * 0.65, size: 0.05 + Math.random() * 0.13,
          hue: [pal.hueA, pal.hueB, 55, 0][i % 4], sat: i % 4 === 3 ? 0 : 100, light: i % 4 === 3 ? 100 : 68,
          shape: i % 2 ? 'square' : 'triangle', spin: (Math.random() - 0.5) * 16,
        });
      }
    }

    function spawnCompleteBurst(pal) {
      const p = game.player, cx = p.x + 0.5, cy = p.y + 0.5;
      addParticle({ x: cx, y: cy, life: 0.55, size: 0.2, grow: 12, hue: pal.hueA, light: 70, shape: 'ring', alpha: 0.9 });
      for (let i = 0; i < 120; i++) {
        const fromGate = i % 3 === 0;
        addParticle({
          x: fromGate ? map.finish + 0.65 + (Math.random() - 0.5) * 2 : cx + (Math.random() - 0.5) * 2.2,
          y: fromGate ? 4 + Math.random() * 1.5 : p.y + 0.5 + Math.random() * 1.2,
          vx: (Math.random() - 0.5) * 10 - 1.5, vy: 2 + Math.random() * 10,
          grav: 9, drag: 0.55, life: 0.9 + Math.random() * 1.1, size: 0.055 + Math.random() * 0.11,
          hue: [pal.hueA, pal.hueB, 55, 134, 186][i % 5], light: 68, shape: i % 3 === 0 ? 'triangle' : 'square', spin: (Math.random() - 0.5) * 14,
        });
      }
    }

    function updateParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy -= p.grav * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.shape === 'ring') p.size += p.grow * dt;
      }
    }

    /* ================= Rendering: background and ground ================= */
    const SX = (x) => (x - game.camX) * view.TILE;
    const SY = (y) => screenGy() - y * view.TILE;
    function screenGy() { return view.groundBase + game.camY * view.TILE; }

    function drawRadial(cx, cy, r, hue, alpha) {
      if (r <= 0) return;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, hsla(hue, 100, 58, alpha));
      grad.addColorStop(0.55, hsla(hue, 100, 55, alpha * 0.35));
      grad.addColorStop(1, hsla(hue, 100, 50, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    function drawBackShapes(pal) {
      const TILE = view.TILE, W = view.W, H = view.H;
      const baseY = view.groundBase + game.camY * TILE * 0.5;
      const par = 0.42;
      const firstN = Math.floor((game.camX * par - 8) / 9);
      ctx.save();
      for (let n = firstN; n < firstN + map.shapeCount; n++) {
        const cx = (n * 9 + hash(n) * 6 - game.camX * par) * TILE;
        if (cx < -220 || cx > W + 220) continue;
        const yy = baseY - (2.5 + hash(n + 11.3) * 4.6) * TILE;
        const size = (0.65 + hash(n + 23.7) * 1.15) * TILE;
        const rot = hash(n + 5.9) * TAU + visual.time * (hash(n + 7.1) - 0.5) * (reduceMotion ? 0 : 0.35);
        const hue = mod(n, 2) === 0 ? pal.hueA : pal.hueB;
        const kind = (Math.floor(hash(n + 31.4) * 3) + map.shapeBias) % 3;
        if (yy < -size * 2 || yy > H + size * 2) continue;
        ctx.save();
        ctx.translate(cx, yy);
        ctx.rotate(rot);
        ctx.beginPath();
        if (kind === 0) {
          ctx.rect(-size / 2, -size / 2, size, size);
        } else if (kind === 1) {
          ctx.moveTo(0, -size * 0.6); ctx.lineTo(size * 0.56, size * 0.45); ctx.lineTo(-size * 0.56, size * 0.45); ctx.closePath();
        } else {
          ctx.moveTo(0, -size * 0.62); ctx.lineTo(size * 0.62, 0); ctx.lineTo(0, size * 0.62); ctx.lineTo(-size * 0.62, 0); ctx.closePath();
        }
        ctx.fillStyle = hsla(hue, 90, 60, 0.045);
        ctx.fill();
        ctx.strokeStyle = hsla(hue, 100, 68, 0.2);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawBackground(pal) {
      const W = view.W, H = view.H, TILE = view.TILE, camX = game.camX, camY = game.camY;
      const gy = screenGy();
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, hsl(mod(map.sky[0] + 22 * pal.wave, 360), 62, 5));
      grad.addColorStop(0.55, hsl(mod(map.sky[1] + 20 * pal.wave, 360), 58, 8));
      grad.addColorStop(1, hsl(mod(pal.hueA + 210, 360), 55, 5));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      drawRadial(W * 0.74, view.groundBase - H * 0.17, Math.max(W, H) * 0.5, pal.hueA, 0.18);
      drawRadial(W * 0.16, view.groundBase - H * 0.43, Math.max(W, H) * 0.36, pal.hueB, 0.12);
      drawRadial(W * 0.52, gy, W * 0.42, pal.hueA, 0.08);
      drawBackShapes(pal);

      // Parallax grid: vertical and horizontal lines anchored to the ground area.
      const gp = 0.24, drift = game.phase === 'ready' ? visual.time * 0.7 : 0;
      const scroll = camX * gp + drift;
      const stepW = 2;
      const first = Math.floor((scroll - 2) / stepW) * stepW;
      ctx.lineWidth = 1;
      for (let k = first; k <= scroll + view.viewW + 3; k += stepW) {
        const x = (k - scroll) * TILE;
        const major = mod(Math.round(k), 10) === 0;
        ctx.strokeStyle = hsla(pal.hueA, 100, 70, major ? 0.14 : 0.065);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      const baseY = view.groundBase + camY * TILE * 0.55;
      const maxJ = Math.ceil(H / (stepW * TILE)) + 4;
      for (let j = -2; j <= maxJ; j++) {
        const yy = baseY - j * stepW * TILE;
        if (yy < -30 || yy > H + 30) continue;
        const major = mod(j, 5) === 0;
        ctx.strokeStyle = hsla(pal.hueA, 100, 70, major ? 0.12 : 0.055);
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      }

      // Speed streaks drifting through the background.
      if (!reduceMotion) {
        const t = visual.time;
        ctx.lineCap = 'round';
        for (let i = 0; i < 18; i++) {
          const a = hash(i * 3.31 + 1.2), b = hash(i * 7.77 + 4.4), c = hash(i * 5.13 + 9.1);
          const speedFac = 0.6 + b * 1.2;
          const span = W + 380;
          const x = W + 180 - mod(a * span + camX * TILE * 0.45 + t * 70 * speedFac, span);
          const yy = H * (0.06 + b * 0.58);
          const len = (26 + c * 115) * (TILE / 70);
          ctx.strokeStyle = hsla(i % 2 ? pal.hueB : pal.hueA, 100, 72, 0.07 + c * 0.12);
          ctx.lineWidth = 1 + c * 1.5;
          ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + len, yy); ctx.stroke();
        }
      }
    }

    function drawDust(pal) {
      if (reduceMotion) return;
      const TILE = view.TILE, W = view.W, H = view.H;
      const span = W + 80;
      for (let i = 0; i < 16; i++) {
        const a = hash(i * 2.17 + 5.5), b = hash(i * 6.31 + 2.2), c = hash(i * 9.73 + 7.7);
        const x = mod(a * span + visual.time * (8 + b * 16) - game.camX * TILE * 0.12, span) - 40;
        const y = H * (0.1 + c * 0.62) + Math.sin(visual.time * (0.5 + b) + i) * 12;
        const sz = (1.6 + a * 2.6) * (TILE / 70);
        ctx.fillStyle = hsla(i % 2 ? pal.hueA : pal.hueB, 100, 72, 0.16 + c * 0.2);
        ctx.fillRect(x, y, sz, sz);
      }
    }

    function drawGround(pal) {
      const W = view.W, H = view.H, TILE = view.TILE, gy = screenGy();
      const k0 = Math.floor(game.camX) - 1, k1 = Math.ceil(game.camX + view.viewW) + 1;
      ctx.save();
      ctx.lineCap = 'round';

      for (const seg of groundSegs) {
        const x0 = SX(seg.left), x1 = SX(seg.right);
        if (x1 < -12 || x0 > W + 12) continue;
        const w = x1 - x0;
        // Dark body with a neon sheen along the surface.
        const body = ctx.createLinearGradient(0, gy, 0, H);
        body.addColorStop(0, hsla(pal.hueA, 65, 11, 0.97));
        body.addColorStop(0.28, hsla(pal.hueB, 55, 8, 0.98));
        body.addColorStop(1, '#04030b');
        ctx.fillStyle = body;
        ctx.fillRect(x0, gy, w, H - gy + 4);

        ctx.save();
        ctx.beginPath(); ctx.rect(x0, gy, w, H - gy + 4); ctx.clip();
        const sheen = ctx.createLinearGradient(0, gy, 0, gy + TILE * 2.2);
        sheen.addColorStop(0, hsla(pal.hueA, 100, 60, 0.16));
        sheen.addColorStop(1, hsla(pal.hueA, 100, 60, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(x0, gy, w, TILE * 2.2);

        for (let k = k0; k <= k1; k++) {
          const lx = SX(k);
          if (lx < x0 - 2 || lx > x1 + 2) continue;
          const major = mod(k, 5) === 0;
          const lg = ctx.createLinearGradient(0, gy, 0, H);
          lg.addColorStop(0, hsla(pal.hueA, 100, 68, major ? 0.32 : 0.16));
          lg.addColorStop(1, hsla(pal.hueA, 100, 68, 0.015));
          ctx.strokeStyle = lg;
          ctx.lineWidth = major ? 2 : 1.2;
          ctx.beginPath(); ctx.moveTo(lx, gy); ctx.lineTo(lx, H); ctx.stroke();
        }
        for (let j = 1; j <= 6; j++) {
          const yy = gy + j * TILE * (0.55 + j * 0.22);
          if (yy > H) break;
          ctx.strokeStyle = hsla(pal.hueA, 100, 68, Math.max(0.02, 0.16 - j * 0.024));
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
        }
        ctx.restore();

        // Glowing top edge of the ground.
        ctx.save();
        ctx.shadowColor = hsla(pal.hueA, 100, 60, 0.95);
        ctx.shadowBlur = 20;
        ctx.strokeStyle = hsla(pal.hueA, 100, 68, 1);
        ctx.lineWidth = Math.max(3, TILE * 0.06);
        ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.8)';
        ctx.lineWidth = Math.max(1, TILE * 0.018);
        ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
        ctx.restore();
      }

      // Gaps: a dark pit with amber hazard stripes and glowing rims.
      for (const g of map.gaps) {
        const xa = SX(g[0]), xb = SX(g[1]);
        if (xb < -40 || xa > W + 40) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(xa, gy, xb - xa, H - gy + 4); ctx.clip();
        const pit = ctx.createLinearGradient(0, gy, 0, H);
        pit.addColorStop(0, 'rgba(3,2,9,.6)');
        pit.addColorStop(1, 'rgba(3,2,9,.96)');
        ctx.fillStyle = pit;
        ctx.fillRect(xa, gy, xb - xa, H - gy + 4);
        ctx.strokeStyle = hsla(38, 100, 60, 0.26);
        ctx.lineWidth = Math.max(1.5, TILE * 0.028);
        const band = TILE * 1.25, stepDiag = TILE * 0.34;
        const xStart = Math.floor((xa - band) / stepDiag) * stepDiag;
        for (let x = xStart; x < xb + band; x += stepDiag) {
          ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + band, gy + band); ctx.stroke();
        }
        ctx.restore();

        for (const rx of [xa, xb]) {
          ctx.save();
          const rg = ctx.createLinearGradient(0, gy, 0, gy + TILE * 2.4);
          rg.addColorStop(0, hsla(38, 100, 62, 0.95));
          rg.addColorStop(1, hsla(38, 100, 62, 0));
          ctx.strokeStyle = rg;
          ctx.lineWidth = Math.max(3, TILE * 0.055);
          ctx.shadowColor = hsla(36, 100, 58, 0.8);
          ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.moveTo(rx, gy); ctx.lineTo(rx, gy + TILE * 2.2); ctx.stroke();
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(rx, gy, Math.max(2.2, TILE * 0.035), 0, TAU); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    function drawFinish() {
      const TILE = view.TILE, W = view.W, gy = screenGy();
      const xA = SX(map.finish), xB = SX(map.finish + 1.35);
      if (xB < -100 || xA > W + 100) return;
      const top = SY(5.4), pxs = [xA, xB];
      const pw = Math.max(5, TILE * 0.14);
      ctx.save();
      // Pool of light at the base.
      const pool = ctx.createRadialGradient((xA + xB) / 2, gy, 0, (xA + xB) / 2, gy, TILE * 2.4);
      pool.addColorStop(0, 'rgba(233,255,95,.26)');
      pool.addColorStop(1, 'rgba(233,255,95,0)');
      ctx.fillStyle = pool;
      ctx.fillRect(xA - TILE * 2.4, gy - TILE * 1.3, (xB - xA) + TILE * 4.8, TILE * 2.6);

      for (const px of pxs) {
        ctx.save();
        ctx.shadowColor = 'rgba(230,255,90,.9)';
        ctx.shadowBlur = 22;
        ctx.fillStyle = '#f2ff62';
        ctx.fillRect(px - pw / 2, top, pw, gy - top);
        ctx.restore();
        const seg = Math.max(8, TILE * 0.22);
        for (let y = gy, i = 0; y > top + 0.5; y -= seg, i++) {
          const h = Math.min(seg, y - top);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(8,10,4,.86)' : 'rgba(255,255,255,.92)';
          ctx.fillRect(px - pw / 2, y - h, pw, h);
        }
        ctx.save();
        ctx.shadowColor = 'rgba(230,255,90,.75)';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = 'rgba(244,255,110,.92)';
        ctx.lineWidth = Math.max(1.5, TILE * 0.02);
        ctx.strokeRect(px - pw / 2, top, pw, gy - top);
        ctx.restore();
      }

      // Top beam and little prism finial.
      ctx.save();
      ctx.shadowColor = 'rgba(230,255,90,.9)';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#f2ff62';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(5, TILE * 0.11);
      ctx.beginPath(); ctx.moveTo(xA - pw, top); ctx.lineTo(xB + pw, top); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.88)';
      ctx.lineWidth = Math.max(1.2, TILE * 0.02);
      ctx.beginPath(); ctx.moveTo(xA - pw, top); ctx.lineTo(xB + pw, top); ctx.stroke();

      ctx.save();
      ctx.translate((xA + xB) / 2, top - TILE * 0.42);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = 'rgba(230,255,90,.9)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#f2ff62';
      ctx.fillRect(-TILE * 0.15, -TILE * 0.15, TILE * 0.3, TILE * 0.3);
      ctx.restore();

      // Checkered ribbon under the beam.
      const cell = Math.max(6, TILE * 0.14);
      for (let i = 0; i < Math.floor((xB - xA) / cell); i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,.85)' : 'rgba(242,255,98,.82)';
          ctx.fillRect(xA + pw / 2 + i * cell, top + TILE * 0.24, cell, cell * 0.5);
        }
      }

      // Label inside the arch, clear of the HUD.
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.max(13, TILE * 0.34) + 'px "Arial Black", Impact, sans-serif';
      ctx.shadowColor = 'rgba(230,255,90,.8)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#f7ffd0';
      ctx.fillText('FINISH', (xA + xB) / 2, SY(4.45));
      ctx.restore();
      ctx.restore();
    }

    function drawCheckpoints() {
      if (!game.practice) return;
      const TILE = view.TILE, W = view.W, gy = screenGy();
      for (let i = 0; i < checkpoints.length; i++) {
        const px = SX(checkpoints[i].x + 0.5);
        if (px < -TILE || px > W + TILE) continue;
        const topY = gy - 1.25 * TILE;
        const reached = i <= game.lastCp, current = i === game.lastCp;
        ctx.save();
        ctx.strokeStyle = reached ? 'rgba(214,255,75,.36)' : 'rgba(120,235,255,.3)';
        ctx.lineWidth = Math.max(1.5, TILE * 0.02);
        ctx.setLineDash([Math.max(2, TILE * 0.05), Math.max(3, TILE * 0.07)]);
        ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px, topY + TILE * 0.16); ctx.stroke();
        ctx.setLineDash([]);
        const r = Math.max(5, TILE * 0.14) * (current ? 1.16 : 1);
        ctx.translate(px, topY);
        ctx.rotate(Math.PI / 4);
        ctx.beginPath(); ctx.rect(-r, -r, r * 2, r * 2);
        if (reached) {
          ctx.fillStyle = '#d6ff4b';
          ctx.shadowColor = 'rgba(214,255,75,.85)';
          ctx.shadowBlur = current ? 22 : 12;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = 'rgba(255,255,255,.82)';
          ctx.lineWidth = Math.max(1, TILE * 0.015);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(120,235,255,.16)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(143,240,255,.9)';
          ctx.lineWidth = Math.max(1.6, TILE * 0.026);
          ctx.stroke();
        }
        ctx.restore();
        if (current) {
          const pulse = mod(visual.time * 0.9, 1);
          ctx.save();
          ctx.globalAlpha = (1 - pulse) * 0.55;
          ctx.strokeStyle = '#d6ff4b';
          ctx.lineWidth = Math.max(1.5, TILE * 0.02);
          ctx.beginPath(); ctx.arc(px, topY, Math.max(8, TILE * 0.24) + pulse * Math.max(10, TILE * 0.3), 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawBlocks(pal) {
      const TILE = view.TILE, W = view.W;
      ctx.save();
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'round';
      for (const b of map.blocks) {
        const x0 = SX(b.x), x1 = SX(b.x + b.w), yt = SY(b.top), yb = SY(0);
        if (x1 < -20 || x0 > W + 20) continue;
        const bw = x1 - x0, bh = yb - yt;

        const body = ctx.createLinearGradient(x0, yt, x1, yb);
        body.addColorStop(0, hsla(pal.hueA, 62, 16, 0.97));
        body.addColorStop(0.45, hsla(pal.hueB, 55, 10, 0.97));
        body.addColorStop(1, hsla(pal.hueA, 55, 8, 0.98));
        ctx.fillStyle = body;
        ctx.fillRect(x0, yt, bw, bh);

        ctx.save();
        ctx.beginPath(); ctx.rect(x0, yt, bw, bh); ctx.clip();
        const sheen = ctx.createLinearGradient(0, yt, 0, yt + TILE * 1.1);
        sheen.addColorStop(0, hsla(pal.hueA, 100, 70, 0.22));
        sheen.addColorStop(1, hsla(pal.hueA, 100, 70, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(x0, yt, bw, Math.min(bh, TILE * 1.1));

        ctx.strokeStyle = hsla(pal.hueA, 100, 72, 0.3);
        ctx.lineWidth = Math.max(1.4, TILE * 0.024);
        for (let k = 1; k < b.w; k++) {
          const xx = SX(b.x + k);
          ctx.beginPath(); ctx.moveTo(xx, yt); ctx.lineTo(xx, yb); ctx.stroke();
        }
        for (let j = 1; j < b.top; j++) {
          const yy = SY(j);
          ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255,255,255,.16)';
        ctx.lineWidth = Math.max(1, TILE * 0.014);
        ctx.beginPath(); ctx.moveTo(x0, yt + Math.min(bh, TILE) * 0.26); ctx.lineTo(x1, yt + Math.min(bh, TILE) * 0.26); ctx.stroke();

        ctx.fillStyle = hsla(pal.hueA, 100, 78, 0.13);
        ctx.beginPath(); ctx.moveTo(x0, yt + TILE * 0.62); ctx.lineTo(x0 + TILE * 0.62, yt); ctx.lineTo(x0, yt); ctx.closePath(); ctx.fill();
        ctx.restore();

        // Bright neon outline: left side, top, right side.
        ctx.save();
        ctx.shadowColor = hsla(pal.hueA, 100, 60, 0.9);
        ctx.shadowBlur = 16;
        ctx.strokeStyle = hsla(pal.hueA, 100, 68, 0.98);
        ctx.lineWidth = Math.max(2.6, TILE * 0.045);
        ctx.beginPath();
        ctx.moveTo(x0 + 1.5, yb + 2); ctx.lineTo(x0 + 1.5, yt); ctx.lineTo(x1 - 1.5, yt); ctx.lineTo(x1 - 1.5, yb + 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.62)';
        ctx.lineWidth = Math.max(1, TILE * 0.014);
        ctx.beginPath(); ctx.moveTo(x0 + 3.5, yt + 3.2); ctx.lineTo(x1 - 3.5, yt + 3.2); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawSpikes(pal) {
      const TILE = view.TILE, W = view.W, gy = screenGy();
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const s of map.spikes) {
        const center = SX(s + 0.5);
        if (center < -TILE || center > W + TILE) continue;
        const xL = SX(s + 0.035), xR = SX(s + 0.965), tipX = center, yB = gy, yT = SY(0.93);
        ctx.beginPath();
        ctx.moveTo(xL, yB); ctx.lineTo(tipX, yT); ctx.lineTo(xR, yB); ctx.closePath();
        const fill = ctx.createLinearGradient(0, yT, 0, yB);
        fill.addColorStop(0, hsla(pal.hueB, 100, 68, 0.56));
        fill.addColorStop(0.5, hsla(pal.hueB, 100, 55, 0.2));
        fill.addColorStop(1, hsla(pal.hueB, 100, 50, 0.07));
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.save();
        ctx.shadowColor = hsla(pal.hueB, 100, 60, 0.95);
        ctx.shadowBlur = 12 + TILE * 0.08;
        ctx.strokeStyle = hsla(pal.hueB, 100, 70, 1);
        ctx.lineWidth = Math.max(2.4, TILE * 0.048);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = Math.max(1, TILE * 0.015);
        ctx.beginPath();
        ctx.moveTo(tipX, yT + Math.max(2, TILE * 0.04));
        ctx.lineTo(xL + (tipX - xL) * 0.38, yB - Math.max(2, TILE * 0.05));
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.beginPath(); ctx.arc(tipX, yT + Math.max(1.5, TILE * 0.03), Math.max(1.2, TILE * 0.018), 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawPads() {
      const TILE = view.TILE, W = view.W, H = view.H;
      for (const pad of padList) {
        const x0 = SX(pad.x), x1 = SX(pad.x + pad.w), yb = SY(pad.y);
        if (x1 < -40 || x0 > W + 40 || yb < -40 || yb > H + 80) continue;
        const pw = x1 - x0, ph = Math.max(7, TILE * 0.16);
        const pulse = 0.5 + 0.5 * Math.sin(visual.time * 7 + pad.x);
        ctx.save();
        ctx.shadowColor = 'rgba(255,214,64,.95)';
        ctx.shadowBlur = 14 + pulse * 9;
        ctx.fillStyle = '#ffd84a';
        roundRectPath(x0 + pw * 0.06, yb - ph, pw * 0.88, ph, ph * 0.45);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,252,214,.95)';
        roundRectPath(x0 + pw * 0.16, yb - ph + 2, pw * 0.68, Math.max(2, ph * 0.34), 2);
        ctx.fill();
        // Rising chevrons above the pad.
        ctx.strokeStyle = 'rgba(255,224,110,' + (0.5 + pulse * 0.4).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.8, TILE * 0.035);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const rise = mod(visual.time * 2.2, 1);
        for (let k = 0; k < 2; k++) {
          const cy = yb - ph - (k * 0.26 + 0.1 + rise * 0.3) * TILE;
          const hw = pw * 0.2;
          ctx.beginPath();
          ctx.moveTo(x0 + pw / 2 - hw, cy + hw * 0.8); ctx.lineTo(x0 + pw / 2, cy); ctx.lineTo(x0 + pw / 2 + hw, cy + hw * 0.8);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawOrbs() {
      const TILE = view.TILE, W = view.W, gy = screenGy();
      for (const orb of orbList) {
        const cx = SX(orb.x), cy = gy - orb.y * TILE;
        if (cx < -TILE * 1.6 || cx > W + TILE * 1.6) continue;
        const r = TILE * 0.34;
        const pulse = 0.5 + 0.5 * Math.sin(visual.time * 5 + orb.x * 0.7);
        ctx.save();
        if (orb.used) ctx.globalAlpha = 0.28;
        const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
        halo.addColorStop(0, 'rgba(255,224,90,.34)');
        halo.addColorStop(1, 'rgba(255,224,90,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
        ctx.shadowColor = 'rgba(255,214,64,.95)';
        ctx.shadowBlur = 13 + pulse * 10;
        ctx.strokeStyle = '#ffd84a';
        ctx.lineWidth = Math.max(3, r * 0.24);
        ctx.beginPath(); ctx.arc(cx, cy, r * (1 + pulse * 0.06), 0, TAU); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,250,220,.9)';
        ctx.lineWidth = Math.max(1, r * 0.07);
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.96, -0.9, 0.5); ctx.stroke();
        ctx.fillStyle = '#fff6c8';
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    function drawAttemptLabel(pal) {
      if (game.practice || (game.phase !== 'playing' && game.phase !== 'dying')) return;
      const alpha = clamp(1 - (game.player.x - START.x - 1.2) / 5, 0, 1) * 0.86;
      if (alpha <= 0.01) return;
      const x = SX(START.x + 3.4), y = SY(2.55);
      if (x < -220 || x > view.W + 220) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.max(14, view.TILE * 0.5) + 'px "Arial Black", Impact, sans-serif';
      const label = 'ATTEMPT ' + game.attempts;
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, view.TILE * 0.09);
      ctx.strokeStyle = 'rgba(5,3,14,.72)';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = hsla(pal.hueA, 100, 84, 1);
      ctx.fillText(label, x, y);
      ctx.restore();
    }

    function drawParticles() {
      const TILE = view.TILE, W = view.W, H = view.H, gy = screenGy();
      ctx.save();
      for (const p of particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        const px = SX(p.x), py = gy - p.y * TILE;
        if (px < -60 || px > W + 60 || py < -60 || py > H + 60) continue;
        ctx.save();
        ctx.globalAlpha = a * p.alpha;
        ctx.translate(px, py);
        if (p.shape === 'ring') {
          ctx.strokeStyle = hsl(p.hue, p.sat, p.light);
          ctx.lineWidth = Math.max(1.5, TILE * 0.035 * (0.35 + a * 0.65));
          ctx.beginPath(); ctx.arc(0, 0, Math.max(1, p.size * TILE), 0, TAU); ctx.stroke();
        } else {
          ctx.rotate(p.rot);
          ctx.fillStyle = hsl(p.hue, p.sat, p.light);
          const size = Math.max(1.5, p.size * TILE);
          if (p.shape === 'triangle') {
            ctx.beginPath();
            ctx.moveTo(0, -size * 0.62); ctx.lineTo(size * 0.56, size * 0.45); ctx.lineTo(-size * 0.56, size * 0.45); ctx.closePath(); ctx.fill();
          } else {
            ctx.fillRect(-size / 2, -size / 2, size, size);
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function roundRectPath(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function hexToRgb(hex) {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    function mixHex(a, b, t) {
      const A = hexToRgb(a), B = hexToRgb(b);
      const r = Math.round(A[0] + (B[0] - A[0]) * t);
      const g = Math.round(A[1] + (B[1] - A[1]) * t);
      const bl = Math.round(A[2] + (B[2] - A[2]) * t);
      return 'rgb(' + r + ',' + g + ',' + bl + ')';
    }
    // Center mark of the cube for the chosen skin.
    function drawSkinGlyph(sk, s) {
      const d = s * 0.17;
      ctx.save();
      ctx.shadowColor = sk.a;
      ctx.shadowBlur = Math.max(8, s * 0.25);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.lineCap = 'round';
      if (sk.shape === 'diamond') {
        ctx.rotate(Math.PI / 4);
        const dg = ctx.createLinearGradient(-d, -d, d, d);
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.5, sk.a);
        dg.addColorStop(1, sk.b);
        ctx.fillStyle = dg;
        ctx.fillRect(-d * 0.62, -d * 0.62, d * 1.24, d * 1.24);
      } else if (sk.shape === 'square') {
        ctx.fillRect(-d * 0.62, -d * 0.62, d * 1.24, d * 1.24);
      } else if (sk.shape === 'ring') {
        ctx.lineWidth = Math.max(2.5, s * 0.075);
        ctx.beginPath(); ctx.arc(0, 0, d * 0.85, 0, TAU); ctx.stroke();
      } else if (sk.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -d); ctx.lineTo(d * 0.95, d * 0.72); ctx.lineTo(-d * 0.95, d * 0.72); ctx.closePath();
        ctx.fill();
      } else if (sk.shape === 'plus') {
        const w = d * 0.34;
        ctx.fillRect(-w, -d, w * 2, d * 2);
        ctx.fillRect(-d, -w, d * 2, w * 2);
      } else {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? d * 0.46 : d * 1.05;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPlayer(pal) {
      if (game.phase === 'dying') return;
      const TILE = view.TILE, p = game.player, gy = screenGy();
      const cx = SX(p.x + 0.5), cy = gy - (p.y + 0.5) * TILE;
      const s = TILE * 0.92;
      const r = s * 0.15;
      const sk = skin;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.rot);

      // Skin-colored halo behind the cube.
      ctx.save();
      ctx.shadowColor = sk.a;
      ctx.shadowBlur = Math.max(18, s * 0.5);
      ctx.fillStyle = sk.a;
      roundRectPath(-s / 2, -s / 2, s, s, r);
      ctx.fill();
      ctx.restore();

      // Gradient body in the skin's two colors.
      const body = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      body.addColorStop(0, sk.a);
      body.addColorStop(0.55, mixHex(sk.a, sk.b, 0.5));
      body.addColorStop(1, sk.b);
      ctx.fillStyle = body;
      roundRectPath(-s / 2, -s / 2, s, s, r);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.93)';
      ctx.lineWidth = Math.max(2.5, s * 0.065);
      roundRectPath(-s / 2, -s / 2, s, s, r);
      ctx.stroke();

      // Dark glass square inside.
      const inner = s * 0.56, ii = inner / 2, ir = s * 0.13;
      ctx.fillStyle = 'rgba(5,3,15,.93)';
      roundRectPath(-ii, -ii, inner, inner, ir);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.lineWidth = Math.max(1, s * 0.025);
      roundRectPath(-ii, -ii, inner, inner, ir);
      ctx.stroke();

      // Center mark for the chosen cube skin.
      drawSkinGlyph(sk, s);

      // Corner lights.
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      const q = s * 0.2;
      for (const c of [[-q, -q], [q, -q], [q, q], [-q, q]]) {
        ctx.beginPath(); ctx.arc(c[0], c[1], Math.max(1, s * 0.022), 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function render() {
      const W = view.W, H = view.H, DPR = view.DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const pal = getPalette();
      drawBackground(pal);
      drawDust(pal);

      let ox = 0, oy = 0;
      if (game.shake > 0.08) {
        ox = (Math.random() * 2 - 1) * game.shake;
        oy = (Math.random() * 2 - 1) * game.shake;
      }
      ctx.save();
      ctx.translate(ox, oy);
      drawGround(pal);
      drawFinish();
      drawCheckpoints();
      drawBlocks(pal);
      drawPads();
      drawSpikes(pal);
      drawOrbs();
      drawAttemptLabel(pal);
      drawParticles();
      drawPlayer(pal);
      ctx.restore();

      if (game.flash > 0.004) {
        ctx.fillStyle = hsla(game.flashHue, 100, 68, Math.min(0.22, game.flash * 0.38));
        ctx.fillRect(0, 0, W, H);
      }
    }

    // If drawing ever throws, report it once and keep the game loop and HUD alive.
    let renderErrorShown = false;
    function safeRender() {
      try { render(); } catch (err) {
        if (!renderErrorShown) {
          renderErrorShown = true;
          console.error('Prism Rush drawing error. The map may not show fully:', err);
        }
      }
    }

    return {
      render: safeRender,
      addParticle,
      emitJumpDust, emitLandingDust, emitTrail, emitPadBurst, emitOrbBurst, emitCheckpointPing,
      spawnDeathBurst, spawnCompleteBurst, updateParticles,
    };
  }
})(window.PrismBridge);
