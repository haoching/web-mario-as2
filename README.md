# Assignment 02 - Web Mario

## Environment

- Engine: Cocos Creator 2.4.8
- Project folder: `assignment2`
- Source assets: `assets/resources/source`
- Start scene: `assets/scenes/StartMenu.fire`

## Controls

- Move: `Left` / `Right` or `A` / `D`
- Jump: `Space`, `W`, or `Up`
- Pause / Resume: `P`

## Scoring Checklist

### Complete Game Process (5%)

- Start menu scene is implemented.
- Level select scene is implemented.
- Game scene includes playing, pause, level clear, game over, respawn, and scene transitions.

### Basic Rules (50%)

- Physics manager is enabled with gravity.
- Static walls, platforms, pipes, and ground blocks use physics colliders.
- Dynamic player, enemies, and mushroom power-up use rigid bodies and collision callbacks.
- The world has one complete level with pits, platforms, question blocks, enemies, and goal flag.
- The camera effect follows the player by shifting the world node inside the viewport.
- Player can move, jump, get hurt, lose lives, fall out of bounds, and respawn.
- Enemies patrol and can only be killed by stomping from above.
- Question blocks can be hit from below and spawn a super mushroom.
- Super mushroom makes Mario bigger and adds score.

### Animations (10%)

- Mario has idle, walk, jump, and hurt animations for small and big states.
- Goomba, Turtle, and Flower use enemy animation clips.

### Sound Effects (10%)

- BGM loops during gameplay.
- Jump, lose life, game over, stomp, power-up appear, power-up, power-down, and level clear sound effects are loaded.
- Sound effects use `playEffect`, so they do not stop BGM.

### UI (10%)

- Life counter is shown.
- Score counter is shown.
- Timer is shown and reaches game over through life loss when time runs out.

### Appearance (10%)

- Uses the provided Mario, enemy, item, tile, menu, flag, and audio assets.
- Fallback graphics are used only when a resource is missing before Cocos imports metadata.

### Git (5%)

- Use Git for version control and commit regularly during development.
- If Git reports `safe.directory`, run:

```powershell
git config --global --add safe.directory "C:/Users/User/Nextcloud/Note/軟實"
```

### Git History Proof

The repository was developed with multiple checkpoint commits, not only a final-day commit.

![Git history proof](docs/git-history-proof.svg)

## Build and Deploy

1. Open `assignment2` with Cocos Creator 2.4.8.
2. Wait for Cocos to import the files under `assets/resources/source`.
3. Preview from `StartMenu`.
4. Build for Web Mobile or Web Desktop and make sure the output contains `index.html`.
5. Deploy the built web folder to Firebase Hosting.
6. Fill in the deployed Firebase URL here before submission:

```text
Firebase URL: https://web-mario-as2-3849.web.app
Git URL: https://github.com/haoching/web-mario-as2
```

## Submission Notes

- Required root files include `README.md` and `AI_reference.pdf`.
- Do not include `node_modules`, `library`, `temp`, `local`, or generated build cache folders in the source zip.
- Zip filename format: `Assignment02_<student_id>.zip`
- Generate MD5 checksum for the final zip and submit it according to the course SOP.

## Bonus - Firebase Auth + Save/Restore + Leaderboard

### Features

- **Email/Password Auth**: Sign up, log in, log out via HTML overlay on StartMenu.
- **Save/Restore Progress**: Auto-saves checkpoint every 15s, on pause, and on level clear. Continue from checkpoint via CONTINUE button on LevelSelect.
- **Leaderboard**: Top 10 players shown on LevelSelect. Only best score per player is kept.
- **Firebase Hosting**: Deployed at the URL below.

### Firebase Project

- Project ID: `web-mario-as2-3849`
- SDK: Firebase compat CDN v10.12.2 (dynamically loaded, no bundler).
- Firestore collections: `users/{uid}`, `leaderboard/{uid}`.
- Security rules: users can only read/write their own doc; leaderboard is public-read.

### Deploy

```bash
firebase deploy --only hosting,firestore
```

### URLs

```text
Firebase URL: https://web-mario-as2-3849.web.app
Git URL: https://github.com/haoching/web-mario-as2
```
