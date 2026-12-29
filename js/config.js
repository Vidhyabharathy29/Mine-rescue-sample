(function (global) {
  "use strict";

  const TILE = {
    EMPTY: 0,
    DIRT: 1,
    WALL: 2,
    BOULDER: 3,
    MINER: 4,
    GAS: 5,
    EXIT: 6,
  };

  const GRID_COLS = 20;
  const GRID_ROWS = 14;
  const TILE_SIZE = 40;

  const PHYSICS_INTERVAL = 0.2; // seconds between gravity ticks
  const MOVE_COOLDOWN = 0.11;   // seconds between held-key moves

  const LEVELS = [
    {
      name: "Upper Shaft",
      oxygen: 120,
      map: [
        "####################",
        "#P               E #",
        "#  ..          ..  #",
        "#  ..   M      ..  #",
        "#                  #",
        "#     ####  ####   #",
        "#                  #",
        "#  .O              #",
        "#  ..     ..       #",
        "#         ..   M   #",
        "#    G             #",
        "#          O.      #",
        "#                  #",
        "####################",
      ],
    },
    {
      name: "Collapse Zone",
      oxygen: 95,
      shiftInterval: 4.5,
      shiftingGates: [
        [6, 4],
        [6, 5],
        [10, 7],
        [10, 8],
        [13, 3],
        [13, 4],
      ],
      map: [
        "####################",
        "#P  O...   ..O  E  #",
        "#.   . .   . .  .  #",
        "#  M .O.   .  O .  #",
        "#### .     . .  .  #",
        "#..O   G.  . .M .  #",
        "#.   .##.  .    .  #",
        "#.    ##   #    .  #",
        "#  G         O  .  #",
        "#.   .O  . . .  .  #",
        "#.   .M  . . .  G  #",
        "#  O ######.    .  #",
        "#      G     .. M  #",
        "####################",
      ],
    },
    {
      name: "Deep Core",
      oxygen: 135,
      map: [
        "####################",
        "#P   .O.   .O.   E #",
        "#    . .   . .  O. #",
        "#  M . .   . .  .  #",
        "# ###  .   ###  M  #",
        "#   O      .    .  #",
        "#   .  O   G    O  #",
        "#  G   .   .    .  #",
        "#   . ###  .  ###  #",
        "#  O.   .  M    .  #",
        "#   .  O.  .   G.  #",
        "#  M    .  O    .  #",
        "#       .       M  #",
        "####################",
      ],
    },
    {
      name: "Fracture Drift",
      oxygen: 150,
      shiftInterval: 4.0,
      shiftingGates: [
        [5, 3],
        [9, 5],
        [14, 4],
        [7, 9],
        [12, 8],
      ],
      map: [
        "####################",
        "#P # .O. # .O. # E #",
        "#  # . . # . . #   #",
        "#  .   O   .   . M #",
        "#  ### # . # ###   #",
        "#  M   #   #   # O #",
        "#  O   . G .   .   #",
        "#  . # # . # # . G #",
        "#  . #  O  #   #   #",
        "#    #   # . M # O #",
        "#  G .   . . # .   #",
        "#  M . O . . # . M #",
        "#      .     .     #",
        "####################",
      ],
    },
    {
      name: "Abyssal Core",
      oxygen: 140,
      shiftInterval: 4.5,
      shiftingGates: [
        [6, 4],
        [13, 4],
        [10, 8],
      ],
      movers: [
        { x: 5, y: 2, minX: 4, maxX: 15, dir: 1, speed: 3.0 },
        { x: 14, y: 6, minX: 3, maxX: 16, dir: -1, speed: 3.3 },
        { x: 7, y: 10, minX: 4, maxX: 15, dir: 1, speed: 2.8 },
      ],
      map: [
        "####################",
        "#P   .O.    .O.  E #",
        "#  M            M  #",
        "#  ### .O.  ###    #",
        "#      . .      .  #",
        "#  O .   G    . O  #",
        "#                  #",
        "#  # .O.    .O. #  #",
        "#  M   .  G .   M  #",
        "#  ###        ###  #",
        "#                  #",
        "#  G .O.  M .O. G  #",
        "#  M            .  #",
        "####################",
      ],
    },
  ];

  global.MineConfig = {
    TILE,
    GRID_COLS,
    GRID_ROWS,
    TILE_SIZE,
    PHYSICS_INTERVAL,
    MOVE_COOLDOWN,
    LEVELS,
  };
})(window);
