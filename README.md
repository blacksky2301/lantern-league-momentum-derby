# Lantern League: Momentum Derby

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/blacksky2301/lantern-league-momentum-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/blacksky2301/lantern-league-momentum-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A six-a-side soccer game for the [make.fun bounty](https://make.fun/bounty/best-soccer-game-20261207-1600): a street-pitch derby under paper lanterns, Ember (red, you) against Tide (blue), two halves with ends swapped at 45', a running clock to 90', and a full-time statistics panel.

**The twist:** chain five completed passes to fill the Momentum meter, and your next shot becomes a Lantern Strike — a glowing, bending drive that only a perfectly placed keeper can stop. Lose the ball and the chain breaks while the meter fades, so shaping a move beats chasing the ball.

## How to play

- **WASD / arrows** move the ringed Ember player; control follows the carrier, or the Ember player nearest the ball when defending.
- **Mouse aims.** Click or **J** passes to the teammate you point at — and tackles when Tide have the ball.
- **Hold Space / right-click** to charge a shot (watch the ring: red means overcooked), release to fire. Shots rise, keepers dive, posts clang.
- **Shift** sprints on a stamina bar. **Tab** switches player. **P** pauses, **R** restarts, **M** mutes.
- Pressing, containing, support runs and keeper distribution are all simulated; throw-ins, corners, goal kicks and kick-offs restart play by the book (street rules: no offside).
- Pick a 60, 120 or 180 second match on the cover. Standing still loses: Tide will happily run up the score.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files and all art and sound are generated in code (canvas pitch, kits and crowd; synthesised WebAudio whistle, kicks and crowd bed).

## Layout

- `game/index.html` — the page, one canvas
- `game/src/config.js` — pitch geometry, kits, formation, every balance constant
- `game/src/random.js` — seeded RNG so matches and screenshots replay exactly
- `game/src/ai.js` — team shape, pressing and containing, keeper positioning, Tide carrier decisions
- `game/src/world.js` — the deterministic match simulation: dribbling, pass chains, Momentum, tackling, shooting, saves, restarts, clock, statistics, screenshot staging
- `game/src/input.js` — keyboard and mouse into the simulation's input struct
- `game/src/audio.js` — synthesised WebAudio: whistle, kicks, tackles, crowd, goal roar
- `game/src/render.js` — pitch, lanterns, crowd, kits, ball, HUD scoreboard/clock/Momentum, cover and result panels
- `game/src/selftest.js` — invariant self-tests and the reference bot the QA routes drive
- `game/src/main.js` — fixed-step loop, UI actions, staging, `__game` verification hook
- `main.ts` — the hand-in program (Node 22): copies `game/` and the screenshots named in `shots.json` to `/output` and writes `dossier.json`
- `screenshots/` — four real renders of the game (cover, Momentum 4/5 at 34', the Lantern Strike winner at 78', full time)

## License

MIT — see [LICENSE](LICENSE).
