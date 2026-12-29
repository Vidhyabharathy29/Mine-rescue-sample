(function (global) {
  "use strict";

  const { TILE, TILE_SIZE, GRID_COLS, GRID_ROWS } = global.MineConfig;

  class MineRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.canvas.width = GRID_COLS * TILE_SIZE;
      this.canvas.height = GRID_ROWS * TILE_SIZE;
    }

    render(state, time) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.save();

      // Screen shake on boulder impact or defeat
      if (state.shake > 0.1) {
        const dx = (Math.random() - 0.5) * state.shake * 2;
        const dy = (Math.random() - 0.5) * state.shake * 2;
        ctx.translate(dx, dy);
      }

      // Dark excavated shaft background
      ctx.fillStyle = "#12151a";
      ctx.fillRect(0, 0, w, h);

      // Subtle background grid
      ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= GRID_COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * TILE_SIZE, 0);
        ctx.lineTo(x * TILE_SIZE, h);
        ctx.stroke();
      }
      for (let y = 0; y <= GRID_ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * TILE_SIZE);
        ctx.lineTo(w, y * TILE_SIZE);
        ctx.stroke();
      }

      // Draw tiles
      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          const tile = state.grid[y][x];
          const px = x * TILE_SIZE;
          const py = y * TILE_SIZE;

          switch (tile) {
            case TILE.DIRT:
              this.drawDirt(ctx, px, py, x, y);
              break;
            case TILE.WALL:
              this.drawWall(ctx, px, py);
              break;
            case TILE.BOULDER:
              this.drawBoulder(ctx, px, py, state.fallingSet.has(`${x},${y}`));
              break;
            case TILE.MINER:
              this.drawMiner(ctx, px, py, time + x * 0.7 + y * 0.3);
              break;
            case TILE.GAS:
              this.drawGas(ctx, px, py, time + x + y);
              break;
            case TILE.EXIT:
              this.drawExit(ctx, px, py, state.exitUnlocked, time);
              break;
            default:
              break;
          }
        }
      }

      // Draw player rescuer
      this.drawPlayer(ctx, state.player.x * TILE_SIZE, state.player.y * TILE_SIZE, state.player.facing, time);

      // Draw particles
      for (const p of state.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score popups
      ctx.font = "bold 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      for (const ft of state.floatingTexts) {
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      // Subtle headlamp radial glow around player
      const cx = state.player.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = state.player.y * TILE_SIZE + TILE_SIZE / 2;
      const glow = ctx.createRadialGradient(cx, cy, 18, cx, cy, 170);
      glow.addColorStop(0, "rgba(255, 224, 140, 0.14)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Low-oxygen pulsing red vignette
      const oxyRatio = state.oxygen / state.maxOxygen;
      if (oxyRatio < 0.25 && state.phase === "playing") {
        const pulse = 0.22 + 0.16 * Math.sin(time * 8);
        const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.65);
        vig.addColorStop(0, "rgba(240, 70, 70, 0)");
        vig.addColorStop(1, `rgba(240, 70, 70, ${pulse.toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    drawDirt(ctx, px, py, gx, gy) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? "#5a3d28" : "#533824";
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      // Subtle pebble speckles (deterministic from coordinates)
      ctx.fillStyle = "#6e4c32";
      const s = (gx * 31 + gy * 17) % 11;
      ctx.fillRect(px + 6 + s, py + 8, 5, 4);
      ctx.fillRect(px + 22 - (s % 6), py + 24, 6, 4);
      ctx.fillStyle = "#3f2a1a";
      ctx.fillRect(px + 14, py + 15 + (s % 5), 4, 4);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
      ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }

    drawWall(ctx, px, py) {
      ctx.fillStyle = "#303846";
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      // Bevel & rivets
      ctx.fillStyle = "#3e495a";
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 5);
      ctx.fillStyle = "#202630";
      ctx.fillRect(px + 2, py + TILE_SIZE - 7, TILE_SIZE - 4, 5);

      ctx.strokeStyle = "#1b2028";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      ctx.fillStyle = "#59667a";
      for (const [rx, ry] of [
        [6, 6],
        [TILE_SIZE - 6, 6],
        [6, TILE_SIZE - 6],
        [TILE_SIZE - 6, TILE_SIZE - 6],
      ]) {
        ctx.beginPath();
        ctx.arc(px + rx, py + ry, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBoulder(ctx, px, py, falling) {
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2;
      const r = TILE_SIZE * 0.43;

      ctx.save();
      if (falling) {
        ctx.shadowColor = "rgba(255, 160, 60, 0.45)";
        ctx.shadowBlur = 10;
      }

      const grad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, r);
      grad.addColorStop(0, "#b8c0cc");
      grad.addColorStop(0.65, "#6b7380");
      grad.addColorStop(1, "#3d434d");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#272b33";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Highlight chip
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 6, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawMiner(ctx, px, py, t) {
      const bob = Math.sin(t * 4) * 2;
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2 + bob;

      // Soft pulsing beacon ring
      ctx.strokeStyle = `rgba(255, 206, 68, ${(0.25 + 0.2 * Math.sin(t * 5)).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 15 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();

      // Body
      ctx.fillStyle = "#e09f1f";
      ctx.beginPath();
      ctx.roundRect(cx - 7, cy - 1, 14, 13, 4);
      ctx.fill();

      // Face
      ctx.fillStyle = "#f4cfa0";
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Hardhat
      ctx.fillStyle = "#ffca2c";
      ctx.beginPath();
      ctx.arc(cx, cy - 8, 7.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // Headlamp
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + 3, cy - 10, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawGas(ctx, px, py, t) {
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2;

      for (let i = 0; i < 3; i++) {
        const ox = Math.sin(t * 1.8 + i * 2.1) * 5;
        const oy = Math.cos(t * 1.5 + i * 2.4) * 5;
        const r = 10 + Math.sin(t * 2.5 + i) * 2;
        const grad = ctx.createRadialGradient(cx + ox, cy + oy, 1, cx + ox, cy + oy, r);
        grad.addColorStop(0, "rgba(154, 240, 92, 0.72)");
        grad.addColorStop(1, "rgba(62, 168, 52, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawExit(ctx, px, py, unlocked, t) {
      ctx.fillStyle = unlocked ? "#12382b" : "#1f242c";
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);

      ctx.strokeStyle = unlocked ? "#38d399" : "#647082";
      ctx.lineWidth = unlocked ? 3 : 2;
      ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);

      // Lift doors
      ctx.fillStyle = unlocked
        ? `rgba(56, 211, 153, ${(0.35 + 0.2 * Math.sin(t * 5)).toFixed(2)})`
        : "rgba(120, 134, 156, 0.2)";
      ctx.fillRect(px + 7, py + 7, TILE_SIZE - 14, TILE_SIZE - 14);

      // Label arrow
      ctx.fillStyle = unlocked ? "#8ef7cd" : "#8b98ab";
      ctx.font = "bold 14px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(unlocked ? "▲" : "✕", px + TILE_SIZE / 2, py + TILE_SIZE / 2 + 1);
    }

    drawPlayer(ctx, px, py, facing, t) {
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2;
      const step = Math.sin(t * 8) * 0.8;

      // Suit body (high-contrast rescue orange/cyan)
      ctx.fillStyle = "#ff6b35";
      ctx.beginPath();
      ctx.roundRect(cx - 8, cy - 2, 16, 15, 5);
      ctx.fill();

      // Reflective vest stripe
      ctx.fillStyle = "#e8f7ee";
      ctx.fillRect(cx - 7, cy + 4, 14, 3);

      // Head
      ctx.fillStyle = "#ffd7b5";
      ctx.beginPath();
      ctx.arc(cx, cy - 6 + step, 7, 0, Math.PI * 2);
      ctx.fill();

      // Helmet
      ctx.fillStyle = "#2ec4b6";
      ctx.beginPath();
      ctx.arc(cx, cy - 8 + step, 8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // Headlamp pointing in facing direction
      const lx = cx + (facing < 0 ? -5 : 5);
      ctx.fillStyle = "#fff4b8";
      ctx.beginPath();
      ctx.arc(lx, cy - 10 + step, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  global.MineRenderer = MineRenderer;
})(window);
