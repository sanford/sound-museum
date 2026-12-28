# Digital Sound Museum

**[Visit the museum](https://sanford.github.io/sound-museum/)**

Sound algorithms from games and devices, rebuilt as readable code you can tweak, play and save as `.wav`.

    npm install
    npm run dev     # open the museum
    npm test        # check the engines against the original hardware's output

- `src/engines/`: synthesis routines, with no browser code
- `src/recipes/`: the small sound language behind the editable recipes
- `src/exhibits/`: the settings and notes for each game
- `src/analysis/`: the steps that explain how each sound is made
- `src/home.ts`, `src/game.ts`, `src/workshop.ts`: the home page, a game's page and its sound design workshop
- `blip/`, `src/blip.ts`: write your own sounds in BLIP-64, the Beginner’s Language for Inventing Pings: JavaScript with a few words for sound. `src/recipes/simple.ts` has the beginner’s words, and `src/basic.ts` understands `beep 440` and `LOAD "WARP"`. A link holds a whole program (`src/lib/link.ts`), so programs run sealed off from the network and the page (`src/recipes/walled.ts`)
- `synth/`, `src/synth.ts`: build a sound with sliders and keys. `src/lib/patch.ts` holds the sound and writes its code, as BLIP-64 and as plain JavaScript
- `src/how.ts`: how a synth works, below the synth. `src/lib/by-hand.ts` says which arcade program did each stage by hand
- `src/saved.ts`: the visitor's own programs, kept in their browser by name, or as `.blip` files, which are plain text
- `sandbox/`, `blip-64/`: forward to `blip/`, with any program in the link
- `src/recipes/blocks.ts`: lets a program say `repeat(10) { ... }`, `list.each(hz) { ... }`, `forever { ... }` and `shape(x) = sin(x)`, by translating them to JavaScript. Plain JavaScript passes through unchanged
- `src/recipes/names.ts`: lets a program say `laser = zap(1600, 100)` and then `laser.backwards()`. What a sound can do after a dot is `CHANGES` in `src/recipes/simple.ts`
- `src/lib/editor.ts`: the BLIP-64 editor, used by that page, every sound's workshop and the speech page
- `speech/`, `src/speech.ts`: record a voice and hear it through a 1980s speech chip
- `primer/`, `src/primer.ts`: how sound becomes numbers, and back again. The math is in `src/lib/signal.ts`
- `board/`, `src/board.ts`: Defender's sound board, from a number to the speaker. The circuit model is in `src/lib/circuit.ts`
- `src/lib/audio.ts`: DAC output to audio, and `.wav` export

No ROMs belong in this repo. The pictures in the game folders under `public` are screenshots of the games; the scripts that take them, `tools/*-shots.sh`, are in the internal repo.

To add a game: describe it in `src/exhibits/`, list it in `src/exhibits/index.ts`, and give it colors at the top of `src/style.css`. Copy `stargate/index.html` to a folder named after it, change the game's name in it, and add that page to `vite.config.ts`. Then run `npm run map` to put its sounds on the home page's map.

## Help the museum

Some sounds are still unassigned: they are on the sound board, but we have not found where the game plays them. If you know, or you spot a mistake, or you have an idea for a game or device to add, [open an issue](https://github.com/sanford/sound-museum/issues/new/choose).

## License

The code is under the [MIT License](LICENSE). That does not cover the game screenshots, sprites and logos in `public/`, or the waveforms and settings that come from the original sound ROMs. Those belong to their owners, and the game names are their trademarks. This is a fan project with no connection to them.
