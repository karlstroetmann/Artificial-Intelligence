# The Animations of the Lecture

The animations of the lecture run in the browser without any installation:

    https://karlstroetmann.github.io/Artificial-Intelligence/

Every animation is a directory with a page `index.html`, a style sheet, and a script; they use no libraries.
The front page `index.html` lists the animations.  Its style sheet `front.css` is used by the animations as
well.

## Publishing

The workflow `.github/workflows/pages.yml` publishes this directory on GitHub Pages whenever a push to the
branch `master` changes it.  It can also be started by hand on the page *Actions* of the repository.  In the
settings of the repository, the source of GitHub Pages must be *GitHub Actions*.

## Testing Locally

The pages can be opened directly in a browser.  Alternatively, start a web server in this directory:

```
python -m http.server 8000 --directory Animations
```

Then the animations can be opened at `http://127.0.0.1:8000/`.

## The Three Thieves Puzzle

The rules of the puzzle are contained in the object `Rules` in `Three-Thieves/three-thieves.js`.  They do not
depend on the browser and can be tested with Node.js, e.g. `const Rules = require('./three-thieves.js')`.

## The Missionaries and Cannibals Puzzle

The rules of the puzzle are contained in the object `Rules` in `Missionaries/missionaries.js`.  They give the
same state graph as the function `next_states` in Figure 2.2 of the lecture notes and in the notebook
`Python/Chapter-01/01-Missionaries.ipynb`.

The sounds of the animation are synthesized with the Web Audio API in `Missionaries/sounds.js`, so there are no
sound files.  Every sound is a function that schedules its notes in a given audio context; therefore, the sounds
can also be rendered with an `OfflineAudioContext`, e.g. to check their levels.  The button "Sound" switches
them off; the setting is kept in the `localStorage` of the browser.
