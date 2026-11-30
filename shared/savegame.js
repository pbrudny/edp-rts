// Single-player saves reuse the replay recording: a save is the game setup (seed, map, players, ...) plus every command
// with its tick, up to the tick it was saved at. Loading rebuilds the game from the setup and re-applies the commands
// tick by tick (fast-forward, no snapshots), so a loaded game is exactly the game that was saved.
// Used by server.js and test-replay.mjs.
import { createGame, step, command } from "./sim.js";

// what is needed to rebuild the game from scratch (players: name, ai difficulty, team; colour follows the seat)
export function setupOf(room) {
  const s = room.sim, ais = s.players.filter((p) => p.ai);
  return { seed: s.seed, map: s.map, peaceful: s.peaceful, diff: ais[0]?.ai.diff ?? null, ais: ais.length, teams: room.teams ?? "ffa",
    name: s.players[0].name, color: s.players[0].color, autoId: room.autoId ?? null,
    players: s.players.map((p) => ({ name: p.name, ai: p.ai?.diff ?? null, team: p.team })) };
}
export function makeSave({ id, version, room, savedAt }) {
  const s = room.sim;
  return { v: 1, id, version, setup: setupOf(room), tick: s.tick, cmds: room.rec, savedAt,
    summary: { map: s.map, minutes: +(s.time / 60).toFixed(1), diff: setupOf(room).diff, peaceful: s.peaceful, players: s.players.map((p) => ({ name: p.name, color: p.color, team: p.team, ai: p.ai?.diff ?? null })) } };
}
export function newGame(setup) {
  return createGame({ seed: setup.seed, map: setup.map, peaceful: !!setup.peaceful, players: setup.players.map((p, i) => ({ name: p.name, ai: p.ai ?? undefined, team: p.team ?? i })) });
}
// re-apply the recorded commands up to `until` (at most maxSteps ticks per call, so the server can yield in between).
// Commands are applied the same way the live server applies them: every command of a tick before that tick's step.
// Returns the index of the next command to apply.
export function fastForward(s, cmds, i, until, maxSteps = Infinity) {
  for (let n = 0; n < maxSteps && s.tick < until && !s.over; n++) {
    while (i < cmds.length && cmds[i][0] <= s.tick) { const [, pid, c] = cmds[i++]; try { command(s, pid, c); } catch {} }
    step(s); s.events = [];
  }
  return i;
}
