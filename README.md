# Digital Sound Museum

Sound algorithms from games and devices, rebuilt as readable code you can tweak, play and save as `.wav`.

    npm install
    npm run dev     # open the museum
    npm test        # check the engines against the original hardware's output

- `src/engines/`: synthesis routines, with no browser code
- `src/recipes/`: the small sound language behind the editable recipes
- `src/exhibits/`: the settings and notes for each game
- `src/lib/audio.ts`: DAC output to audio, and `.wav` export

No ROMs belong in this repo.
