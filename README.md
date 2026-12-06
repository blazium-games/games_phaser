# games_phaser

A Phaser 3 and 4 plugin for the Blazium web player. It wraps `window.Blazium`, which the player injects. The same calls return `NO_HOST` when you run the game outside the player, so a local preview still starts.

Phaser games play in the browser. They are not downloaded by players or by the launcher.

The example game is [demo_game_phaser_example](https://github.com/blazium-games/demo_game_phaser_example). This repository does not ship a sample game.

Peer dependency: `phaser` `>=3.60 <5`. Tested against 3.90 and 4.2.

```ts
import { attach, auth, lifecycle } from "@blazium-games/phaser";

lifecycle.ready();
attach(this.game);
const state = await auth.getState();
```

`ads`, `iap`, `ugc`, and `purchases` return `NOT_SUPPORTED`. An overlay pauses the current scene. Host mute sets `game.sound.mute`.
