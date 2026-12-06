# BombSquad MM 3D (`bombsquad.myatdigital.site`)

BombSquad 1.8.11 gameplay logic ported to 3D WebGL (Three.js + TypeScript + Vite), localized in Myanmar (`မြန်မာ`) with an English toggle, connected to **Myat Digital Supabase** Auth & global Leaderboards, and configured for **Cloudflare Workers Static Assets**.

## Features
- **3 Authentic Modes** ported from BombSquad 1.8.11 MIT-licensed Python scripts:
  - **Onslaught** (`Doom Shroom` & `Courtyard`) — Training, Rookie, Pro, Uber, and Endless waves
  - **The Last Stand** (`Rampage`) — Epic Slow-Motion survival with escalating bot spawn table
  - **Meteor Shower** (`Rampage`) — Dodge accelerating waves of sky bombs
- **6 Bomb Types**: Normal, Ice (freeze), Sticky, Impact, Land Mine, TNT Crate (chain explosions & camera shake)
- **9 Powerup Boxes**: Triple Bombs, Ice, Sticky, Impact, Land Mines, Boxing Gloves, Shield, Health, Curse (with authentic `curse -> health` next-drop guarantee)
- **15 Bot Archetypes**: Lite, Standard, Pro, Shielded variants of Bomber, Brawler, Charger, Trigger, Sticky, and Explodey bots
- **PC & Mobile Controls**: Keyboard (`WASD` + `Shift` + `Space`/`F`/`E`/`G`) and responsive Mobile Virtual Joystick + BombSquad 4-button Diamond Pad
- **Supabase Integration**: Myat Digital Auth (Sign In / Sign Up / Profile Display Name) + `public.bombsquad_scores` leaderboard + `public.game_scores` sync

## Local Development
```bash
npm install
npm run dev
```

## Build & Deploy (Cloudflare Workers)
```bash
npm run build
npx wrangler deploy
```
