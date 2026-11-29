// Topple Yard's tuning: the field, the step, gravity, the tools on the
// toolbar and the challenge's numbers. One place for every magic number so
// the engine and the world agree.
export const FIELD = { width: 1280, height: 800, groundY: 728 };
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const SUBSTEPS = 2;
export const SOLVER_PASSES = 10;

export const TOOLBAR_Y = 8;
export const TOOLBAR_HEIGHT = 56;
export const TOOLBAR_X = 16;

export const TOOL_BLOCK = 0;
export const TOOL_PLANK = 1;
export const TOOL_BALL = 2;
export const TOOL_WHEEL = 3;
export const TOOL_BOMB = 4;
export const TOOL_ERASE = 5;
export const TOOL_COUNT = 6;

export const TOOL_NAMES = ['Block', 'Plank', 'Ball', 'Wheel', 'Bomb', 'Erase'];
export const TOOL_KEYS = ['1', '2', '3', '4', '5', '6'];

export const CHALLENGE_BALLS = 5;
export const TARGET_SCORE = 100;
export const BALL_BONUS = 50;
export const BUILD_SCORE = 10;
export const MAX_PARTS = 90;
export const BEST_KEY = 'topple-yard-best';

// The cannon sits on the left, the platform with its crate tower on the right.
export const CANNON = { x: 92, y: 668, angle: -0.62, power: 1500, radius: 16 };
export const PLATFORM = { x: 880, y: 640, width: 330, height: 24 };
export const TOWER = { x: 1000, y: 640, rows: 4, cols: 3, crate: 52 };
