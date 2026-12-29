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
      oxygen: 110,
      map: [
        "####################",
        "#P  O...   ..O  E  #",
        "#.   . .   . .  .  #",
        "#  M .O.   . .O .  #",
        "#### .     . .  .  #",
        "#..O   G.  . .M .  #",
        "#.   .##.  .    .  #",
        "#.    ##   ##   .  #",
        "#  G       ..O  .  #",
        "#.   .O  . . .  .  #",
        "#.   .M  . . .  G  #",
        "#  O ######.    .  #",
        "#            .. M  #",
        "####################",
      ],
    },
    {
      name: "Deep Core",
      oxygen: 125,
      map: [
        "####################",
        "#P   .O.   .O.   E #",
        "#    . .G. . .  O. #",
        "#  M . .   . .  .. #",
        "# ###  .   ###  M  #",
        "#   O  .   .    .  #",
        "#   .  O   G    O  #",
        "#  G   .   .    .  #",
        "#   . ###  .  ###  #",
        "#  O.   .  M    .  #",
        "#   .  O.  .   G.  #",
        "#  M.   .  O    .  #",
        "#       .       M  #",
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
