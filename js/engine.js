(function (global) {
  "use strict";

  const { TILE, GRID_COLS, GRID_ROWS, TILE_SIZE, PHYSICS_INTERVAL, MOVE_COOLDOWN, LEVELS } =
    global.MineConfig;

  class MineRescueGame {
    constructor(canvas, sound, callbacks) {
      this.renderer = new global.MineRenderer(canvas);
      this.sound = sound;
      this.callbacks = callbacks;

      this.levelIndex = 0;
      this.score = 0;
      this.phase = "start"; // start | playing | paused | win | gameover

      this.grid = [];
      this.fallingSet = new Set();
      this.player = { x: 1, y: 1, renderX: 1, renderY: 1, facing: 1 };
      this.maxHealth = 3;
      this.health = 3;
      this.invulnTimer = 0;
      this.totalMiners = 0;
      this.rescuedMiners = 0;
      this.nearbyMiner = null;
      this.exitUnlocked = false;
      this.oxygen = 90;
      this.maxOxygen = 90;

      this.particles = [];
      this.floatingTexts = [];
      this.shake = 0;

      this.heldDir = null;
      this.moveTimer = 0;
      this.physicsTimer = 0;
      this.elapsedTime = 0;
      this.lastFrameTime = 0;
      this.rafId = null;

      this.loadLevel(0, false);
      this.startLoop();
    }

    loadLevel(index, keepScore = true) {
      this.levelIndex = index;
      const lvl = LEVELS[index];

      if (!keepScore) {
        this.score = 0;
      }

      this.grid = [];
      this.fallingSet.clear();
      this.particles = [];
      this.floatingTexts = [];
      this.shake = 0;
      this.totalMiners = 0;
      this.rescuedMiners = 0;
      this.nearbyMiner = null;
      this.exitUnlocked = false;
      this.maxHealth = 3;
      this.health = 3;
      this.invulnTimer = 0;
      this.oxygen = lvl.oxygen;
      this.maxOxygen = lvl.oxygen;
      this.shiftingGates = (lvl.shiftingGates || []).map(([x, y]) => ({ x, y }));
      this.shiftInterval = lvl.shiftInterval || 0;
      this.shiftTimer = this.shiftInterval;
      this.shiftPhaseOpen = true;
      this.movers = (lvl.movers || []).map((m) => ({ ...m }));
      this.physicsTimer = 0;
      this.moveTimer = 0;

      for (let y = 0; y < GRID_ROWS; y++) {
        const rowStr = lvl.map[y] || "";
        const row = [];
        for (let x = 0; x < GRID_COLS; x++) {
          const ch = rowStr[x] || "#";
          switch (ch) {
            case "#":
              row.push(TILE.WALL);
              break;
            case ".":
              row.push(TILE.DIRT);
              break;
            case "O":
              row.push(TILE.BOULDER);
              break;
            case "M":
              row.push(TILE.MINER);
              this.totalMiners++;
              break;
            case "G":
              row.push(TILE.GAS);
              break;
            case "E":
              row.push(TILE.EXIT);
              break;
            case "P":
              this.player = { x, y, renderX: x, renderY: y, facing: 1 };
              row.push(TILE.EMPTY);
              break;
            default:
              row.push(TILE.EMPTY);
              break;
          }
        }
        this.grid.push(row);
      }

      this.emitHud();
    }

    startGame() {
      this.sound.ensureContext();
      this.phase = "playing";
      this.emitHud();
      this.callbacks.onStateChange(this.phase);
    }

    restartLevel() {
      this.sound.ensureContext();
      this.heldDir = null;
      this.moveTimer = 0;
      this.loadLevel(this.levelIndex, false);
      this.phase = "playing";
      this.emitHud();
      this.callbacks.onStateChange(this.phase);
    }

    nextLevel() {
      this.sound.ensureContext();
      if (this.levelIndex + 1 < LEVELS.length) {
        this.loadLevel(this.levelIndex + 1, true);
      } else {
        this.loadLevel(0, false);
      }
      this.phase = "playing";
      this.emitHud();
      this.callbacks.onStateChange(this.phase);
    }

    togglePause() {
      if (this.phase === "playing") {
        this.heldDir = null;
        this.phase = "paused";
        this.callbacks.onStateChange(this.phase);
      } else if (this.phase === "paused") {
        this.heldDir = null;
        this.lastFrameTime = performance.now();
        this.phase = "playing";
        this.callbacks.onStateChange(this.phase);
      }
    }

    setHeldDirection(dir) {
      this.heldDir = dir;
      if (dir && this.phase === "playing") {
        this.tryMove(dir);
        this.moveTimer = MOVE_COOLDOWN * 1.4;
      }
    }

    clearHeldDirection(dir) {
      if (!dir || this.heldDir === dir) {
        this.heldDir = null;
      }
    }

    tryMove(dir) {
      if (this.phase !== "playing") return;

      const delta = {
        up: [0, -1],
        down: [0, 1],
        left: [-1, 0],
        right: [1, 0],
      }[dir];
      if (!delta) return;

      const [dx, dy] = delta;
      if (dx !== 0) this.player.facing = dx;

      const nx = this.player.x + dx;
      const ny = this.player.y + dy;

      if (nx < 0 || ny < 0 || nx >= GRID_COLS || ny >= GRID_ROWS) return;

      const target = this.grid[ny][nx];
      if (target === TILE.WALL) return;

      // Allow pushing a boulder sideways into an empty cell
      if (target === TILE.BOULDER) {
        if (dy === 0 && dx !== 0) {
          const bx = nx + dx;
          if (bx >= 0 && bx < GRID_COLS && this.grid[ny][bx] === TILE.EMPTY) {
            this.grid[ny][bx] = TILE.BOULDER;
            this.grid[ny][nx] = TILE.EMPTY;
            this.player.x = nx;
            this.player.y = ny;
            this.sound.boulderThud();
            this.spawnParticles(nx, ny, "#9aa3b0", 5);
          }
        }
        return;
      }

      if (target === TILE.GAS) {
        this.player.x = nx;
        this.player.y = ny;
        this.damagePlayer(1, "Overcome by a toxic gas pocket.");
        return;
      }

      if (target === TILE.EXIT) {
        if (this.exitUnlocked) {
          this.player.x = nx;
          this.player.y = ny;
          const missionBonus = 500;
          const oxygenBonus = Math.round(this.oxygen * 5);
          this.score += missionBonus + oxygenBonus;
          this.sound.win();
          this.phase = "win";
          this.emitHud();
          this.callbacks.onWin({
            levelIndex: this.levelIndex,
            rescued: this.rescuedMiners,
            total: this.totalMiners,
            score: this.score,
            missionBonus,
            oxygenBonus,
            oxygenPct: Math.round((this.oxygen / this.maxOxygen) * 100),
            isFinal: this.levelIndex + 1 >= LEVELS.length,
          });
        } else {
          this.spawnText(nx, ny, "Rescue all miners!", "#ffca4b");
        }
        return;
      }

      if (target === TILE.MINER) {
        // Stop next to the miner and let the player press E / Space to rescue
        this.nearbyMiner = { x: nx, y: ny };
        return;
      }

      // Move into empty or dirt
      this.player.x = nx;
      this.player.y = ny;

      if (target === TILE.DIRT) {
        this.grid[ny][nx] = TILE.EMPTY;
        this.score += 10;
        this.sound.dig();
        this.spawnParticles(nx, ny, "#8c5f3d", 7);
      } else {
        this.sound.step();
      }

      this.updateNearbyMiner();
      this.emitHud();
    }

    updateNearbyMiner() {
      const dirs = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
      ];
      for (const [dx, dy] of dirs) {
        const mx = this.player.x + dx;
        const my = this.player.y + dy;
        if (mx >= 0 && my >= 0 && mx < GRID_COLS && my < GRID_ROWS) {
          if (this.grid[my][mx] === TILE.MINER) {
            this.nearbyMiner = { x: mx, y: my };
            return;
          }
        }
      }
      this.nearbyMiner = null;
    }

    interact() {
      if (this.phase !== "playing") return;
      this.updateNearbyMiner();
      if (!this.nearbyMiner) return;

      const { x, y } = this.nearbyMiner;
      this.grid[y][x] = TILE.EMPTY;
      this.rescuedMiners++;
      this.score += 250;
      this.oxygen = Math.min(this.maxOxygen, this.oxygen + 8);
      this.sound.rescue();
      this.spawnParticles(x, y, "#ffca2c", 16);
      this.spawnText(x, y, "RESCUED! +250", "#ffdf6b");

      let unlockedNow = false;
      if (this.rescuedMiners >= this.totalMiners && !this.exitUnlocked) {
        this.exitUnlocked = true;
        unlockedNow = true;
        this.sound.unlock();
        this.spawnText(this.player.x, this.player.y - 0.5, "LIFT UNLOCKED!", "#55f0b5");
      }

      this.updateNearbyMiner();
      this.emitHud();
      if (this.callbacks.onRescue) {
        this.callbacks.onRescue({
          rescued: this.rescuedMiners,
          total: this.totalMiners,
          unlocked: unlockedNow,
        });
      }
    }

    stepPhysics() {
      const nextFalling = new Set();

      // Iterate bottom-to-top so boulders stack cleanly
      for (let y = GRID_ROWS - 2; y >= 1; y--) {
        for (let x = 1; x < GRID_COLS - 1; x++) {
          if (this.grid[y][x] !== TILE.BOULDER) continue;

          const key = `${x},${y}`;
          const wasFalling = this.fallingSet.has(key);
          const below = this.grid[y + 1][x];
          const playerBelow = this.player.x === x && this.player.y === y + 1;

          // Straight fall
          if (below === TILE.EMPTY && !playerBelow) {
            this.grid[y][x] = TILE.EMPTY;
            this.grid[y + 1][x] = TILE.BOULDER;
            nextFalling.add(`${x},${y + 1}`);
            continue;
          }

          // Falling boulder damages player below
          if (wasFalling && playerBelow) {
            this.grid[y][x] = TILE.EMPTY;
            this.grid[y + 1][x] = TILE.BOULDER;
            this.shake = 10;
            this.spawnParticles(x, y + 1, "#d9dee6", 16);
            this.damagePlayer(1, "Crushed by a falling boulder.");
            return;
          }

          // Landed boulder impact juice
          if (wasFalling && !playerBelow) {
            this.shake = Math.max(this.shake, 4);
            this.sound.boulderThud();
            this.spawnParticles(x, y + 1, "#7d8694", 6);
          }

          // Roll off another boulder
          if (below === TILE.BOULDER) {
            const trySides = [
              [x - 1, y],
              [x + 1, y],
            ];
            for (const [sx, sy] of trySides) {
              const sideClear =
                this.grid[sy][sx] === TILE.EMPTY &&
                this.grid[sy + 1][sx] === TILE.EMPTY &&
                !(this.player.x === sx && this.player.y === sy);
              if (sideClear) {
                this.grid[y][x] = TILE.EMPTY;
                this.grid[sy][sx] = TILE.BOULDER;
                nextFalling.add(`${sx},${sy}`);
                break;
              }
            }
          }
        }
      }

      this.fallingSet = nextFalling;
    }

    damagePlayer(amount, reason) {
      if (this.phase !== "playing" || this.invulnTimer > 0) return;

      this.health = Math.max(0, this.health - amount);
      this.invulnTimer = 1.2;
      this.shake = Math.max(this.shake, 8);
      this.spawnParticles(this.player.x, this.player.y, "#f05a5b", 12);
      this.spawnText(this.player.x, this.player.y - 0.3, `-${amount} HP`, "#ff7b72");

      if (this.health <= 0) {
        this.triggerGameOver(reason);
      } else {
        this.sound.hurt();
        this.emitHud();
      }
    }

    triggerGameOver(reason) {
      this.sound.fail();
      this.phase = "gameover";
      this.shake = 9;
      this.emitHud();
      this.callbacks.onGameOver({
        reason,
        rescued: this.rescuedMiners,
        total: this.totalMiners,
        score: this.score,
        level: this.levelIndex + 1,
      });
    }

    spawnParticles(gx, gy, color, count) {
      const cx = gx * TILE_SIZE + TILE_SIZE / 2;
      const cy = gy * TILE_SIZE + TILE_SIZE / 2;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 90;
        const life = 0.25 + Math.random() * 0.25;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 20,
          size: 2 + Math.random() * 3,
          color,
          life,
          maxLife: life,
        });
      }
    }

    spawnText(gx, gy, text, color) {
      this.floatingTexts.push({
        x: gx * TILE_SIZE + TILE_SIZE / 2,
        y: gy * TILE_SIZE + 8,
        text,
        color,
        life: 0.9,
        maxLife: 0.9,
      });
    }

    update(dt) {
      this.elapsedTime += dt;

      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 26);
      }

      // Particles & floating texts keep animating even on win/gameover
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 32 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      // Smooth visual interpolation toward logical grid position
      const lerp = 1 - Math.exp(-22 * dt);
      this.player.renderX += (this.player.x - this.player.renderX) * lerp;
      this.player.renderY += (this.player.y - this.player.renderY) * lerp;

      if (this.phase !== "playing") return;

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }

      // Held movement repeat
      if (this.heldDir) {
        this.moveTimer -= dt;
        if (this.moveTimer <= 0) {
          this.tryMove(this.heldDir);
          this.moveTimer = MOVE_COOLDOWN;
        }
      }

      // Oxygen drain (acts as countdown timer)
      this.oxygen -= dt;
      if (this.oxygen <= 0) {
        this.oxygen = 0;
        this.triggerGameOver("Time ran out! Oxygen reserves depleted.");
        return;
      }

      // Shifting tunnel geometry for levels that define shifting gates
      if (this.shiftingGates.length > 0 && this.shiftInterval > 0) {
        this.shiftTimer -= dt;
        if (this.shiftTimer <= 0) {
          this.shiftTimer = this.shiftInterval;
          this.shiftPhaseOpen = !this.shiftPhaseOpen;
          let changed = false;
          for (const g of this.shiftingGates) {
            if (this.player.x === g.x && this.player.y === g.y) continue;
            this.grid[g.y][g.x] = this.shiftPhaseOpen ? TILE.EMPTY : TILE.WALL;
            this.spawnParticles(g.x, g.y, "#8b95a5", 5);
            changed = true;
          }
          if (changed) {
            this.shake = Math.max(this.shake, 3);
            this.sound.boulderThud();
          }
        }
      }

      // Moving obstacles (patrolling hazard carts)
      if (this.movers && this.movers.length > 0) {
        for (const m of this.movers) {
          m.x += m.dir * m.speed * dt;
          if (m.x <= m.minX) {
            m.x = m.minX;
            m.dir = 1;
          } else if (m.x >= m.maxX) {
            m.x = m.maxX;
            m.dir = -1;
          }
          if (Math.abs(m.x - this.player.x) < 0.55 && Math.abs(m.y - this.player.y) < 0.55) {
            this.damagePlayer(1, "Hit by a runaway mine hazard.");
            return;
          }
        }
      }

      // Gravity tick
      this.physicsTimer += dt;
      if (this.physicsTimer >= PHYSICS_INTERVAL) {
        this.physicsTimer -= PHYSICS_INTERVAL;
        this.stepPhysics();
      }

      this.emitHud();
    }

    emitHud() {
      this.callbacks.onHudUpdate({
        levelIndex: this.levelIndex,
        levelName: LEVELS[this.levelIndex].name,
        rescued: this.rescuedMiners,
        total: this.totalMiners,
        oxygenPct: Math.max(0, Math.round((this.oxygen / this.maxOxygen) * 100)),
        timeLeft: Math.ceil(Math.max(0, this.oxygen)),
        health: this.health,
        maxHealth: this.maxHealth,
        score: this.score,
      });
    }

    startLoop() {
      this.lastFrameTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
        this.lastFrameTime = now;
        this.update(dt);
        this.renderer.render(this, this.elapsedTime);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  global.MineRescueGame = MineRescueGame;
})(window);
