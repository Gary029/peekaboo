# The one-page PDF and its 3D pieces

- `Peekaboo-one-page.pdf`: the finished page.
- `parts/`: every 3D piece on its own. `.png` has a see-through background. `.glb` is a 3D file that Blender and most 3D viewers can open. This folder is made by the first command below and is not kept in the repository (about 20 MB).
- `screens/`: real pictures of the app.
- `page.html`: the words and the layout. `studio.ts`: draws the pieces and the 3D blocks. `make.py`: puts it together.

The map and the three mascots have no `.glb`. The map is measured from match data, and the mascots are drawn by `src/mochi.js`.

To make it again, run `npm run dev -- --port 5180`, then:

```
python docs/one-page/make.py parts
python docs/one-page/make.py page
```

Needs Python with Playwright, Pillow, fontTools and Brotli. All characters, blasters and objects are our own designs, made in code. No VALORANT pictures or models are used.
The font is Bagel Fat One, with Figtree for the text (Google Fonts, SIL Open Font License).
