# Scene studio

Run `npm run dev` from the repository root with the Node version in `.nvmrc`. Use the port Vite prints. The panel runs locally. The public build excludes it and its agent API.

## Tune the detailed scene

Open [the harbour entrance](http://localhost:5173/?studio#harbour-entrance). Click the sliders icon in the right-hand map controls. Pause the simulation, choose **Morning mist**, then switch between **Before** and **After**. Use **Set Before** to compare the current edit with a second variation. Choose **After** to resume editing. The day, sunset and night controls start a fresh preset. A group reset restores that group's defaults for the selected time of day. Reset all restores the entire time-of-day preset.

Save stores a named preset in this browser on this origin. Export a JSON file to share it or move it to a different port. Import applies a file without saving it. PNG captures the rendered canvas without labels or controls. Camera and tide stay independent of presets. These scenes and tides are illustrative. They contain no weather observations.

## Generate variations

Wait for the desired view and its models to load. In the page context, use the same controls as the panel. Await each capture before changing the next value.

```js
const studio = window.sceneStudio;
studio.pause(true);
studio.time(0); // 0 day, 1 sunset, 2 night
studio.pin();
const frames = [];
for (const name of ['Morning mist', 'Late summer', 'Blue hour']) {
  studio.load(name);
  frames.push({ name, look: studio.read(), png: await studio.capture() });
}
studio.compare(true); // Before
studio.compare(false); // After
studio.set({ haze: 1.4, water: '#205268' });
```

`read()` returns a copy of the displayed values. `set()` patches the edit. `apply()` loads a JSON object using the selected phase defaults for omitted fields. Check `ranges` for numeric bounds and increments. Colours use six-digit hex. `list()` returns example and saved names. `save(name)` writes the edit locally and replaces any existing custom preset with that name. `capture()` returns a PNG data URL for the next draw. Camera navigation and asynchronous model loading can continue while the simulation clock is paused.

## Island lighting

From the air, [the island](http://localhost:5173/?studio#island) is lit by two baked textures. Both are illustrative. The Vite build generates them alongside the opening mesh from the same seeded scenery. In development Vite generates them on demand. The island keeps its plain materials until both arrive. No extra service or credentials are required.

- The Ganges field covers a 1,024 m square starting at X −512, Z −400, at one metre per cell. Its alpha channel holds the strength of light near modelled windows and lamps, which the island shows at night.
- At island scale the field covers 32,768 m at 32 m per cell. The coast colour follows approximate distance from land. Contrast between opposite horizons and enclosure by surrounding ridges accentuate the relief. This is artistic shading. It does not describe measured water depth, weather or the current position of the sun.
