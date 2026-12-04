// Game settings. Change these values to tune the game.

// Time compression. Game time runs this many times faster than real time.
// 10 means a game period takes 10% of the same period in real time:
// 1 real hour = 10 game hours, 1 game day = 2.4 real hours.
export const TIME_SCALE = 10;

// Minutes in a game day.
export const DAY_MIN = 1440;

// The game day starts at 0600H. The INTSUM and the AAR come out at this time.
export const DAY_START_MIN = 6 * 60;

// Delay between "Issue orders" and the moment the orders take effect (game minutes).
export const ORDER_DELAY_MIN = 90;

// Daily convoy run time (game minutes after 0000H).
export const CONVOY_TIME_MIN = 11 * 60;

// Calendar date of Day 1 (the year is not shown in the game).
export const CALENDAR_START = { month: 0, day: 15 }; // 15 January: dry season

// Storage key for the save game in the browser.
export const SAVE_KEY = 'battalion-command-save-v1';
