// Game clock. Game time is kept in minutes from Day 1 0000H.
import { TIME_SCALE, DAY_MIN, CALENDAR_START } from './config.js';

export function newClock(realNowMs, startGameMin, scale = TIME_SCALE) {
  return { anchorReal: realNowMs, anchorGame: startGameMin, scale, paused: false };
}

export function gameNow(clock, realNowMs) {
  if (clock.paused) return clock.anchorGame;
  return clock.anchorGame + ((realNowMs - clock.anchorReal) / 60000) * clock.scale;
}

function reanchor(clock, realNowMs) {
  clock.anchorGame = gameNow(clock, realNowMs);
  clock.anchorReal = realNowMs;
}

export function setPaused(clock, paused, realNowMs) {
  reanchor(clock, realNowMs);
  clock.paused = paused;
}

export function setScale(clock, scale, realNowMs) {
  reanchor(clock, realNowMs);
  clock.scale = scale;
}

export function skipAhead(clock, minutes, realNowMs) {
  reanchor(clock, realNowMs);
  clock.anchorGame += minutes;
}

export function dayOf(gameMin) {
  return Math.floor(gameMin / DAY_MIN) + 1;
}

export function hhmm(gameMin) {
  const m = ((Math.floor(gameMin) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0') + 'H';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function calendar(gameMin) {
  const d = new Date(Date.UTC(2027, CALENDAR_START.month, CALENDAR_START.day));
  d.setUTCDate(d.getUTCDate() + dayOf(gameMin) - 1);
  return { day: d.getUTCDate(), month: d.getUTCMonth(), label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` };
}

// Rainy season in the North East: about June to September.
export function season(gameMin) {
  const { month } = calendar(gameMin);
  return month >= 5 && month <= 8 ? 'rainy' : 'dry';
}

export function stamp(gameMin) {
  return `D${dayOf(gameMin)} ${hhmm(gameMin)}`;
}
