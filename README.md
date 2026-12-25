# Top Pen's

A mobile-friendly 3D football penalty game. This is the source snapshot of the
deployed version 21, with the original animated player models, penalty
techniques, power and timing controls, keeper play, score attack, replays,
fire streaks, weather, venues and adaptive graphics.

## Run locally

1. Download the free **3D Soccer Kit** sample from its creator:
   https://coyotelikes.itch.io/3d-soccer-kit
2. Unzip it locally. Pass the folder containing
   `3DSoccerKit_Striker_Panic_Coral_Standard.glb` and the `Parts` and `Pitch`
   subfolders to the asset builder:

   ```sh
   node scripts/build-assets.mjs /path/to/3DSoccerKit_FreeSample
   python3 -m http.server 8000 --directory dist
   ```

3. Open http://localhost:8000 in a browser. No backend or build step is
   required. Three.js is vendored in `dist/vendor`.

## Test

```sh
node tests/graphics-config.mjs
node tests/keeper-play.mjs
node tests/special-pressure.mjs
```

## Assets and licensing

The 3D Soccer Kit's licence allows its assets in packaged games but prohibits
redistributing them in source-available projects. The licensed footballer,
glove, goal and ball models are therefore not committed to this public source
repository. The builder uses your own legally downloaded copy of the free
sample. Keep the generated `dist/game-assets/football-world.pack` out of
version control.

The separately licensed CC0 Innerscene stadium is included in
`assets/stadium.glb.gz` (texture-optimized for the game). Game artwork, sound
effects, animations and third-party library notices are included. See
`dist/game-assets/credits.txt`, `dist/game-assets/soccer-kit-license.txt`,
`dist/audio/CREDITS.txt` and `dist/vendor/THREE-LICENSE.txt` for asset credits
and terms. Third-party assets retain their own licences. No new open-source
licence is granted by this export.

The existing hosted game is unmodified by this source export.
