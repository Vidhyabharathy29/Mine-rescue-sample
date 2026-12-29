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

      // Deep underground cavern backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, "#10141a");
      bgGrad.addColorStop(0.5, "#0c0f14");
      bgGrad.addColorStop(1, "#090b0f");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle background rock strata & timber supports inside open tunnels
      this.drawCavernBackdrop(ctx, state.grid, w, h, time);

      // Highlight unstable tunnel zones beneath boulders so players can spot danger early
      this.drawUnstableZones(ctx, state.grid, time);

      // Highlight shifting tunnel gates (Level 2+ Collapse Zone)
      if (state.shiftingGates && state.shiftingGates.length > 0) {
        const warning = state.shiftTimer <= 1.2;
        const alpha = warning ? 0.55 + 0.35 * Math.sin(time * 16) : 0.35;
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = warning ? 2.5 : 1.5;
        ctx.strokeStyle = warning
          ? `rgba(255, 110, 75, ${alpha.toFixed(2)})`
          : `rgba(245, 176, 39, ${alpha.toFixed(2)})`;
        for (const g of state.shiftingGates) {
          ctx.strokeRect(
            g.x * TILE_SIZE + 3,
            g.y * TILE_SIZE + 3,
            TILE_SIZE - 6,
            TILE_SIZE - 6
          );
        }
        ctx.restore();
      }

      // Subtle grid lines for spatial clarity
      ctx.strokeStyle = "rgba(255, 255, 255, 0.025)";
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
              this.drawDirt(ctx, px, py, x, y, state.grid);
              break;
            case TILE.WALL:
              this.drawWall(ctx, px, py, x, y);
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

      // Draw moving hazard obstacles (Level 5+)
      if (state.movers && state.movers.length > 0) {
        for (const m of state.movers) {
          const mx = m.x * TILE_SIZE + TILE_SIZE / 2;
          const my = m.y * TILE_SIZE + TILE_SIZE / 2;

          // Subtle track rail spanning the patrol range
          ctx.strokeStyle = "rgba(255, 95, 86, 0.22)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(m.minX * TILE_SIZE + 8, my + 8);
          ctx.lineTo((m.maxX + 1) * TILE_SIZE - 8, my + 8);
          ctx.stroke();

          // Red hazard glow
          const glow = ctx.createRadialGradient(mx, my, 2, mx, my, 20);
          glow.addColorStop(0, "rgba(255, 80, 70, 0.45)");
          glow.addColorStop(1, "rgba(255, 80, 70, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(mx, my, 20, 0, Math.PI * 2);
          ctx.fill();

          // Armored hazard cart body
          ctx.fillStyle = "#3a4250";
          ctx.strokeStyle = "#ff5f56";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(mx - 13, my - 9, 26, 16, 4);
          ctx.fill();
          ctx.stroke();

          // Blinking warning beacon
          const blink = Math.sin(time * 12) > 0;
          ctx.fillStyle = blink ? "#ff7b72" : "#a8322d";
          ctx.beginPath();
          ctx.arc(mx, my - 1, 4, 0, Math.PI * 2);
          ctx.fill();

          // Wheels
          ctx.fillStyle = "#1b2028";
          ctx.beginPath();
          ctx.arc(mx - 8, my + 8, 3.5, 0, Math.PI * 2);
          ctx.arc(mx + 8, my + 8, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw player rescuer at smoothly interpolated position (blinks briefly after taking damage)
      const drawX = (state.player.renderX ?? state.player.x) * TILE_SIZE;
      const drawY = (state.player.renderY ?? state.player.y) * TILE_SIZE;
      if (!state.invulnTimer || Math.floor(time * 16) % 2 === 0) {
        this.drawPlayer(ctx, drawX, drawY, state.player.facing, time);
      }

      // Draw [E] Rescue interaction prompt when near a trapped miner
      if (state.nearbyMiner && state.phase === "playing") {
        const mx = state.nearbyMiner.x * TILE_SIZE + TILE_SIZE / 2;
        const my = state.nearbyMiner.y * TILE_SIZE - 8 + Math.sin(time * 6) * 2;
        ctx.save();
        ctx.fillStyle = "rgba(18, 22, 28, 0.92)";
        ctx.strokeStyle = "#ffca2c";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mx - 38, my - 13, 76, 20, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffdf6b";
        ctx.font = "bold 11px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("[E] RESCUE", mx, my - 3);
        ctx.restore();
      }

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

    drawCavernBackdrop(ctx, grid, w, h, time) {
      // Distant horizontal rock strata across the whole mine
      ctx.fillStyle = "rgba(40, 48, 60, 0.16)";
      for (let y = 0; y < GRID_ROWS; y++) {
        if (y % 2 === 0) {
          ctx.fillRect(0, y * TILE_SIZE + 8, w, 12);
        }
      }

      // Draw tunnel timber supports, cables, and occasional warm wall lanterns in open tunnels
      for (let y = 1; y < GRID_ROWS - 1; y++) {
        for (let x = 1; x < GRID_COLS - 1; x++) {
          const tile = grid[y][x];
          if (tile === TILE.DIRT || tile === TILE.WALL) continue;

          const px = x * TILE_SIZE;
          const py = y * TILE_SIZE;

          // Subtle recessed stone wall texture behind tunnels
          ctx.fillStyle = (x + y) % 2 === 0 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.06)";
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

          // Timber support beam directly underneath a solid ceiling
          if (grid[y - 1][x] === TILE.WALL) {
            ctx.fillStyle = "#3a2818";
            ctx.fillRect(px, py, TILE_SIZE, 5);
            ctx.fillStyle = "#4f3722";
            ctx.fillRect(px, py, TILE_SIZE, 2);

            // Side vertical timber posts at repeating intervals
            if (x % 3 === 0) {
              ctx.fillStyle = "#2d1f13";
              ctx.fillRect(px + 2, py, 4, TILE_SIZE);
              ctx.fillRect(px + TILE_SIZE - 6, py, 4, TILE_SIZE);
            }
          }

          // Hanging mine cable along wide horizontal corridors
          if (x % 2 === 0 && grid[y - 1][x] === TILE.EMPTY && grid[y][x - 1] !== TILE.WALL) {
            ctx.strokeStyle = "rgba(95, 108, 128, 0.22)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px, py + 4);
            ctx.quadraticCurveTo(px + TILE_SIZE / 2, py + 11, px + TILE_SIZE, py + 4);
            ctx.stroke();
          }

          // Warm hanging lantern at select intersections for atmosphere and tunnel readability
          if ((x * 7 + y * 13) % 19 === 0 && grid[y - 1][x] !== TILE.EMPTY && tile === TILE.EMPTY) {
            const lx = px + TILE_SIZE / 2;
            const ly = py + 10;
            const flicker = 0.85 + 0.15 * Math.sin(time * 6 + x * 2 + y);
            const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
            halo.addColorStop(0, `rgba(255, 198, 92, ${(0.22 * flicker).toFixed(3)})`);
            halo.addColorStop(1, "rgba(255, 160, 40, 0)");
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(lx, ly, 46, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#ffd980";
            ctx.beginPath();
            ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    drawUnstableZones(ctx, grid, time) {
      for (let y = 1; y < GRID_ROWS - 1; y++) {
        for (let x = 1; x < GRID_COLS - 1; x++) {
          if (grid[y][x] !== TILE.BOULDER) continue;
          // If the space directly below a boulder is open or soft dirt, mark the shaft as unstable
          const below = grid[y + 1][x];
          if (below !== TILE.EMPTY && below !== TILE.DIRT) continue;

          const px = x * TILE_SIZE;
          const py = (y + 1) * TILE_SIZE;
          const pulse = 0.25 + 0.2 * Math.sin(time * 5 + x * 1.3 + y);

          // Faint amber hazard tint at the ceiling of the unstable zone
          if (below === TILE.EMPTY) {
            ctx.fillStyle = `rgba(245, 176, 39, ${(pulse * 0.35).toFixed(3)})`;
            ctx.fillRect(px + 2, py + 1, TILE_SIZE - 4, 8);

            // Falling dust specks warning that the rock above is loose
            const dropY = ((time * 38 + x * 17) % (TILE_SIZE - 6)) + 3;
            ctx.fillStyle = `rgba(210, 190, 155, ${pulse.toFixed(2)})`;
            ctx.fillRect(px + 10, py + dropY, 2, 2);
            ctx.fillRect(px + 26, py + ((dropY + 14) % (TILE_SIZE - 6)) + 3, 2, 2);
          }

          // Small hazard crack marks underneath the boulder edge
          ctx.strokeStyle = `rgba(255, 190, 80, ${(pulse * 0.9).toFixed(2)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px + 12, py + 1);
          ctx.lineTo(px + 16, py + 6);
          ctx.lineTo(px + 14, py + 10);
          ctx.moveTo(px + 28, py + 1);
          ctx.lineTo(px + 24, py + 6);
          ctx.stroke();
        }
      }
    }

    drawDirt(ctx, px, py, gx, gy, grid) {
      // Base packed underground earth
      ctx.fillStyle = (gx + gy) % 2 === 0 ? "#4f3523" : "#49301f";
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      // Subtle horizontal sediment streak
      ctx.fillStyle = "rgba(32, 19, 11, 0.35)";
      ctx.fillRect(px, py + 16 + ((gx * 7) % 8), TILE_SIZE, 4);

      // Pebbles and tiny mineral flecks
      const s = (gx * 31 + gy * 17) % 11;
      ctx.fillStyle = "#694830";
      ctx.fillRect(px + 6 + s, py + 7, 5, 4);
      ctx.fillRect(px + 22 - (s % 6), py + 24, 6, 4);
      ctx.fillStyle = "#362215";
      ctx.fillRect(px + 13, py + 14 + (s % 6), 4, 4);

      // Occasional tiny glint of ore so dirt feels rich
      if ((gx * 13 + gy * 29) % 7 === 0) {
        ctx.fillStyle = "rgba(245, 196, 81, 0.55)";
        ctx.fillRect(px + 10 + (s % 16), py + 20, 3, 3);
      }

      // Crisp edge rim wherever dirt meets an open tunnel
      ctx.fillStyle = "rgba(255, 224, 185, 0.08)";
      if (gy > 0 && grid[gy - 1][gx] !== TILE.DIRT && grid[gy - 1][gx] !== TILE.WALL) {
        ctx.fillRect(px, py, TILE_SIZE, 3);
      }
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      if (gy < GRID_ROWS - 1 && grid[gy + 1][gx] !== TILE.DIRT && grid[gy + 1][gx] !== TILE.WALL) {
        ctx.fillRect(px, py + TILE_SIZE - 3, TILE_SIZE, 3);
      }

      ctx.strokeStyle = "rgba(0, 0, 0, 0.2)";
      ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }

    drawWall(ctx, px, py, gx, gy) {
      // Heavy reinforced bedrock/steel shaft wall
      ctx.fillStyle = (gx + gy) % 2 === 0 ? "#2a313d" : "#262c37";
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      // Subtle diagonal brace
      ctx.strokeStyle = "rgba(18, 22, 28, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px + 4, py + TILE_SIZE - 4);
      ctx.lineTo(px + TILE_SIZE - 4, py + 4);
      ctx.stroke();

      // Top & bottom metallic bevel
      ctx.fillStyle = "#3c4657";
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 4);
      ctx.fillStyle = "#1a1f27";
      ctx.fillRect(px + 2, py + TILE_SIZE - 6, TILE_SIZE - 4, 4);

      ctx.strokeStyle = "#151920";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      // Corner rivets
      ctx.fillStyle = "#5c6a80";
      for (const [rx, ry] of [
        [6, 6],
        [TILE_SIZE - 6, 6],
        [6, TILE_SIZE - 6],
        [TILE_SIZE - 6, TILE_SIZE - 6],
      ]) {
        ctx.beginPath();
        ctx.arc(px + rx, py + ry, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBoulder(ctx, px, py, falling) {
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2;
      const r = TILE_SIZE * 0.43;

      ctx.save();
      if (falling) {
        ctx.shadowColor = "rgba(255, 160, 60, 0.55)";
        ctx.shadowBlur = 12;
      }

      const grad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, r);
      grad.addColorStop(0, "#c8d0dc");
      grad.addColorStop(0.6, "#757e8c");
      grad.addColorStop(1, "#383e47");

      // Slightly faceted rocky silhouette
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.85, cy - r * 0.25);
      ctx.lineTo(cx - r * 0.35, cy - r * 0.92);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.85);
      ctx.lineTo(cx + r * 0.95, cy - r * 0.15);
      ctx.lineTo(cx + r * 0.72, cy + r * 0.72);
      ctx.lineTo(cx - r * 0.12, cy + r * 0.96);
      ctx.lineTo(cx - r * 0.86, cy + r * 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#1f2329";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Highlight facet
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.32, cy - r * 0.78);
      ctx.lineTo(cx + r * 0.25, cy - r * 0.72);
      ctx.lineTo(cx - r * 0.1, cy - r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawMiner(ctx, px, py, t) {
      const bob = Math.sin(t * 4) * 1.8;
      const wave = Math.sin(t * 7) * 4;
      const cx = px + TILE_SIZE / 2;
      const cy = py + TILE_SIZE / 2 + bob;

      // Ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      ctx.ellipse(cx, py + TILE_SIZE - 5, 10, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing amber rescue beacon ring
      ctx.strokeStyle = `rgba(255, 206, 68, ${(0.3 + 0.25 * Math.sin(t * 5)).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 15 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();

      // Soft warm glow behind worker
      const glow = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 2, 20);
      glow.addColorStop(0, "rgba(255, 212, 70, 0.28)");
      glow.addColorStop(1, "rgba(255, 180, 30, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 20, 0, Math.PI * 2);
      ctx.fill();

      // Waving arms signaling for help
      ctx.strokeStyle = "#f2b705";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + 2);
      ctx.lineTo(cx - 12, cy - 4 + wave);
      ctx.moveTo(cx + 6, cy + 2);
      ctx.lineTo(cx + 12, cy - 4 - wave);
      ctx.stroke();

      // Work overalls body
      ctx.fillStyle = "#e09f1f";
      ctx.strokeStyle = "#241908";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - 7, cy - 1, 14, 13, 4);
      ctx.fill();
      ctx.stroke();

      // Reflective vest stripe
      ctx.fillStyle = "#fff1a8";
      ctx.fillRect(cx - 6, cy + 5, 12, 2.5);

      // Face
      ctx.fillStyle = "#f4cfa0";
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 6.2, 0, Math.PI * 2);
      ctx.fill();

      // Yellow hardhat + brim
      ctx.fillStyle = "#ffca2c";
      ctx.beginPath();
      ctx.arc(cx, cy - 8, 7.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#d99b00";
      ctx.fillRect(cx - 8, cy - 8.5, 16, 2.2);

      // Glowing headlamp
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + 3, cy - 10, 2, 0, Math.PI * 2);
      ctx.fill();

      // Small floating SOS dot/tag above hardhat for quick scanning
      if (Math.sin(t * 4) > -0.3) {
        ctx.fillStyle = "#ffe47a";
        ctx.font = "bold 9px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("HELP", cx, cy - 17);
      }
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
      const dir = facing < 0 ? -1 : 1;
      const bob = Math.sin(t * 7) * 1.1;

      // Subtle visibility ring + ground shadow so the rescuer pops in dark tunnels
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, 11, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(46, 196, 182, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 17, 0, Math.PI * 2);
      ctx.stroke();

      // Directional headlamp cone
      const cone = ctx.createRadialGradient(
        cx + dir * 10,
        cy - 8 + bob,
        4,
        cx + dir * 66,
        cy - 6 + bob,
        90
      );
      cone.addColorStop(0, "rgba(255, 244, 180, 0.28)");
      cone.addColorStop(1, "rgba(255, 220, 120, 0)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 6, cy - 10 + bob);
      ctx.lineTo(cx + dir * 112, cy - 44 + bob);
      ctx.lineTo(cx + dir * 112, cy + 28 + bob);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.scale(dir, 1);

      // Oxygen tank backpack (behind torso)
      ctx.fillStyle = "#5c7080";
      ctx.beginPath();
      ctx.roundRect(-11, -3, 6, 12, 2);
      ctx.fill();
      ctx.fillStyle = "#38d399";
      ctx.fillRect(-10, -1, 4, 2);

      // Boots
      ctx.fillStyle = "#222730";
      ctx.beginPath();
      ctx.roundRect(-6, 11, 5, 4, 1.5);
      ctx.roundRect(1, 11, 5, 4, 1.5);
      ctx.fill();

      // High-visibility orange rescue suit torso
      ctx.fillStyle = "#ff6b35";
      ctx.strokeStyle = "#241610";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-7, -2, 14, 14, 4);
      ctx.fill();
      ctx.stroke();

      // Reflective safety vest stripes
      ctx.fillStyle = "#f4f775";
      ctx.fillRect(-6, 5, 12, 2.5);
      ctx.fillRect(-2, -1, 4, 6);

      // Small pickaxe held in front hand
      ctx.strokeStyle = "#8a5d3b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(5, 5);
      ctx.lineTo(13, -3);
      ctx.stroke();
      ctx.strokeStyle = "#cfd8e3";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(12, -2, 4.5, -Math.PI * 0.85, Math.PI * 0.25);
      ctx.stroke();

      // Head
      ctx.fillStyle = "#ffd7b5";
      ctx.strokeStyle = "#241610";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, -7, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Eye facing forward
      ctx.fillStyle = "#1b2028";
      ctx.beginPath();
      ctx.arc(3, -6.5, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Teal rescue helmet + brim
      ctx.fillStyle = "#2ec4b6";
      ctx.beginPath();
      ctx.arc(0, -9, 7.8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1fa396";
      ctx.fillRect(-8, -9.5, 17, 2.5);

      // Headlamp housing & glowing lens
      ctx.fillStyle = "#2b3340";
      ctx.fillRect(2, -13, 5, 4);
      ctx.fillStyle = "#fff8c9";
      ctx.beginPath();
      ctx.arc(6.8, -11, 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  global.MineRenderer = MineRenderer;
})(window);
