# 🏸 Shuttle Arena — Stadium Night Live

A neon **night-stadium badminton game** that runs in any browser. Pure vanilla
HTML/CSS/JS + Canvas — no build, no dependencies, no assets.

Built as a fun project by
[mdshahinbabu299](https://github.com/mdshahinbabu299) (badminton player,
Rajshahi 🇧🇩) and Vibe Code.

## 🎮 Play

Open `index.html` — or play the hosted version.

### Modes
- **Player vs AI** — Easy / Medium / Hard
- **2 Players** — same keyboard duel

### Controls

| Action | Player 1 | Player 2 |
|---|---|---|
| Move | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Hit / Serve | `S` | `↓` |

On touch devices, on-screen buttons appear automatically.

### Rules
- Rally scoring, first to **11** (win by 2, cap at 15)
- Hit a high shuttle **while airborne** for a **SMASH** 🔥
- Shuttle into the net or out = point to your opponent

## 🏟️ Stadium Night features

- Twinkling crowd and floodlight cones
- LED broadcast scoreboard with service indicator
- Smash screenshake, speed-lines and spark particles
- Procedural sound (hits, smashes, point horns, crowd cheers) — no audio files
- Announcer: POINT, DEUCE, GAME POINT, MATCH

## Tech

Single page, one canvas, ~zero dependencies. Serve the folder with any static
host (GitHub Pages, Sevalla static sites, nginx, `python -m http.server`).
