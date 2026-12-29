(function () {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const levelLabel = document.getElementById("level-label");
  const hudMiners = document.getElementById("hud-miners");
  const hudHealth = document.getElementById("hud-health");
  const hudTime = document.getElementById("hud-time");
  const hudOxygen = document.getElementById("hud-oxygen");
  const oxygenFill = document.getElementById("oxygen-fill");
  const hudScore = document.getElementById("hud-score");
  const rescueToast = document.getElementById("rescue-toast");
  let toastTimer = null;

  const overlayStart = document.getElementById("overlay-start");
  const overlayLevels = document.getElementById("overlay-levels");
  const levelsGrid = document.getElementById("levels-grid");
  const overlayInstructions = document.getElementById("overlay-instructions");
  const overlayAbout = document.getElementById("overlay-about");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayWin = document.getElementById("overlay-win");
  const overlayGameOver = document.getElementById("overlay-gameover");

  const winTitle = document.getElementById("win-title");
  const winMessage = document.getElementById("win-message");
  const winRescued = document.getElementById("win-rescued");
  const winScore = document.getElementById("win-score");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnWinRestart = document.getElementById("btn-win-restart");
  const btnWinMenu = document.getElementById("btn-win-menu");

  const gameoverReason = document.getElementById("gameover-reason");
  const gameoverRescued = document.getElementById("gameover-rescued");
  const gameoverScore = document.getElementById("gameover-score");
  const btnGameoverMenu = document.getElementById("btn-gameover-menu");

  const btnMute = document.getElementById("btn-mute");
  const btnRestart = document.getElementById("btn-restart");
  const btnPause = document.getElementById("btn-pause");
  const btnStart = document.getElementById("btn-start");
  const btnLevels = document.getElementById("btn-levels");
  const btnLevelsBack = document.getElementById("btn-levels-back");
  const btnInstructions = document.getElementById("btn-instructions");
  const btnInstructionsBack = document.getElementById("btn-instructions-back");
  const btnAbout = document.getElementById("btn-about");
  const btnAboutBack = document.getElementById("btn-about-back");
  const btnResume = document.getElementById("btn-resume");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnRetry = document.getElementById("btn-retry");

  const sound = new window.SoundFX();
  const { LEVELS } = window.MineConfig;
  const STORAGE_KEY = "mine_rescue_progress_v1";

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlocked: Math.max(0, Math.min(LEVELS.length - 1, Number(parsed.unlocked) || 0)),
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        };
      }
    } catch (_) {}
    return { unlocked: 0, completed: [] };
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  const progress = loadProgress();
  let lastScore = 0;
  let lastHealth = 3;

  function renderLevelsGrid() {
    levelsGrid.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const isCompleted = progress.completed.includes(idx);
      const isAvailable = idx <= progress.unlocked;
      const status = isCompleted ? "completed" : isAvailable ? "available" : "locked";
      const badge = isCompleted ? "Completed" : isAvailable ? "Available" : "Locked";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `level-tile ${status}`;
      btn.disabled = !isAvailable;
      btn.innerHTML = `
        <div class="level-num">Level ${idx + 1}</div>
        <div class="level-name">${lvl.name}</div>
        <span class="level-badge">${badge}</span>
      `;
      if (isAvailable) {
        btn.addEventListener("click", () => {
          game.loadLevel(idx, false);
          game.startGame();
        });
      }
      levelsGrid.appendChild(btn);
    });
  }

  function showOnlyOverlay(activeOverlay) {
    [
      overlayStart,
      overlayLevels,
      overlayInstructions,
      overlayAbout,
      overlayPause,
      overlayWin,
      overlayGameOver,
    ].forEach((el) => {
      el.classList.toggle("hidden", el !== activeOverlay);
    });
  }

  const game = new window.MineRescueGame(canvas, sound, {
    onHudUpdate({ levelIndex, levelName, rescued, total, oxygenPct, timeLeft, health, maxHealth, score }) {
      levelLabel.textContent = `Level ${levelIndex + 1} — ${levelName}`;
      hudHealth.textContent = "♥".repeat(health) + "♡".repeat(Math.max(0, maxHealth - health));
      if (health < lastHealth) {
        hudHealth.classList.remove("hurt");
        void hudHealth.offsetWidth;
        hudHealth.classList.add("hurt");
      }
      lastHealth = health;
      hudMiners.textContent = `${rescued} / ${total}`;
      const mins = Math.floor(timeLeft / 60);
      const secs = timeLeft % 60;
      hudTime.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      hudTime.classList.toggle("time-low", timeLeft <= 15);
      hudOxygen.textContent = `${oxygenPct}%`;
      oxygenFill.style.width = `${oxygenPct}%`;
      oxygenFill.classList.toggle("low", oxygenPct <= 25);
      hudScore.textContent = String(score);
      if (score !== lastScore) {
        lastScore = score;
        hudScore.classList.remove("score-bump");
        void hudScore.offsetWidth;
        hudScore.classList.add("score-bump");
      }
    },
    onStateChange(phase) {
      if (phase === "playing") {
        showOnlyOverlay(null);
        btnPause.textContent = "⏸";
        btnPause.setAttribute("aria-label", "Pause");
      } else if (phase === "paused") {
        showOnlyOverlay(overlayPause);
        btnPause.textContent = "▶";
        btnPause.setAttribute("aria-label", "Resume");
      } else if (phase === "start") {
        showOnlyOverlay(overlayStart);
        btnPause.textContent = "⏸";
      }
    },
    onWin({ levelIndex, rescued, total, score, missionBonus, oxygenBonus, isFinal }) {
      if (!progress.completed.includes(levelIndex)) {
        progress.completed.push(levelIndex);
      }
      if (levelIndex + 1 < LEVELS.length && levelIndex + 1 > progress.unlocked) {
        progress.unlocked = levelIndex + 1;
      }
      saveProgress(progress);

      winTitle.textContent = isFinal ? "All Shafts Cleared!" : "Shaft Cleared!";
      winMessage.textContent = isFinal
        ? `Every trapped miner is safe! (+${missionBonus} mission bonus, +${oxygenBonus} O₂ bonus)`
        : `Mission complete! +${missionBonus} bonus & +${oxygenBonus} O₂ bonus awarded.`;
      winRescued.textContent = `${rescued} / ${total}`;
      winScore.textContent = String(score);
      btnNextLevel.textContent = isFinal ? "Play Again" : "Next Shaft";
      showOnlyOverlay(overlayWin);
    },
    onGameOver({ reason, rescued, total, score }) {
      gameoverReason.textContent = reason;
      gameoverRescued.textContent = `${rescued} / ${total}`;
      gameoverScore.textContent = String(score);
      showOnlyOverlay(overlayGameOver);
    },
    onRescue({ rescued, total, unlocked }) {
      rescueToast.textContent = unlocked
        ? `Worker rescued! (${rescued}/${total}) +250 pts — Extraction Lift Unlocked!`
        : `Worker rescued! (${rescued}/${total}) +250 pts, +8s O₂`;
      rescueToast.classList.remove("hidden");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        rescueToast.classList.add("hidden");
      }, 2400);
    },
  });

  // Buttons
  btnStart.addEventListener("click", () => game.startGame());
  btnLevels.addEventListener("click", () => {
    renderLevelsGrid();
    showOnlyOverlay(overlayLevels);
  });
  btnLevelsBack.addEventListener("click", () => showOnlyOverlay(overlayStart));
  btnInstructions.addEventListener("click", () => showOnlyOverlay(overlayInstructions));
  btnInstructionsBack.addEventListener("click", () => showOnlyOverlay(overlayStart));
  btnAbout.addEventListener("click", () => showOnlyOverlay(overlayAbout));
  btnAboutBack.addEventListener("click", () => showOnlyOverlay(overlayStart));
  btnResume.addEventListener("click", () => game.togglePause());
  btnPause.addEventListener("click", () => game.togglePause());
  btnRestart.addEventListener("click", () => game.restartLevel());
  btnPauseRestart.addEventListener("click", () => game.restartLevel());
  btnRetry.addEventListener("click", () => game.restartLevel());
  btnWinRestart.addEventListener("click", () => game.restartLevel());
  btnWinMenu.addEventListener("click", () => {
    game.phase = "start";
    showOnlyOverlay(overlayStart);
  });
  btnGameoverMenu.addEventListener("click", () => {
    game.phase = "start";
    showOnlyOverlay(overlayStart);
  });
  btnNextLevel.addEventListener("click", () => game.nextLevel());

  btnMute.addEventListener("click", () => {
    const muted = sound.toggleMute();
    btnMute.textContent = muted ? "🔇" : "🔊";
  });

  // Keyboard controls
  const KEY_TO_DIR = {
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
  };

  const activeDirs = [];

  window.addEventListener("keydown", (e) => {
    if (e.code in KEY_TO_DIR) {
      e.preventDefault();
      if (!e.repeat) {
        const dir = KEY_TO_DIR[e.code];
        const idx = activeDirs.indexOf(dir);
        if (idx !== -1) activeDirs.splice(idx, 1);
        activeDirs.push(dir);
        game.setHeldDirection(dir);
      }
      return;
    }

    if (e.code === "KeyE" || e.code === "Space") {
      e.preventDefault();
      if (!e.repeat && game.phase === "playing") {
        game.interact();
      }
      return;
    }

    if (e.code === "KeyR" && game.phase !== "start") {
      game.restartLevel();
    } else if (e.code === "KeyP" && (game.phase === "playing" || game.phase === "paused")) {
      game.togglePause();
    } else if (e.code === "KeyM") {
      const muted = sound.toggleMute();
      btnMute.textContent = muted ? "🔇" : "🔊";
    } else if (e.code === "Enter" && game.phase === "start") {
      game.startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code in KEY_TO_DIR) {
      const dir = KEY_TO_DIR[e.code];
      const idx = activeDirs.indexOf(dir);
      if (idx !== -1) activeDirs.splice(idx, 1);
      if (activeDirs.length > 0) {
        game.setHeldDirection(activeDirs[activeDirs.length - 1]);
      } else {
        game.clearHeldDirection(dir);
      }
    }
  });

  // On-screen touch / pointer D-pad
  document.querySelectorAll(".dpad-btn[data-dir]").forEach((btn) => {
    const dir = btn.dataset.dir;
    const press = (e) => {
      e.preventDefault();
      game.setHeldDirection(dir);
    };
    const release = () => game.clearHeldDirection(dir);

    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  const btnTouchRescue = document.getElementById("btn-touch-rescue");
  if (btnTouchRescue) {
    btnTouchRescue.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (game.phase === "playing") {
        game.interact();
      }
    });
  }
})();
