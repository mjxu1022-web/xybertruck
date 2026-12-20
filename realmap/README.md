# Xybertruck real map (v1, standalone)

One continuous real map of the Boise area, built from scratch in a single projection. Nothing is stitched: every road, river, building and hill is placed by its true coordinates, so Kuna, Boise, Emmett, Horseshoe Bend, Idaho City and Warm Lake all sit where they really are relative to each other.

Not fitted into the game yet. That is the next step.

## What it covers
- Box: lon -116.80 to -115.50, lat 43.18 to 44.75 (Swan Falls / Kuna Cave in the south to Warm Lake and Lake Cascade in the north, Caldwell in the west to past Idaho City in the east).
- Size: 105.7 km wide x 174.4 km tall.
- Projection: Transverse Mercator centred on the box (`+proj=tmerc +lat_0=43.965 +lon_0=-116.15 +k=1 +ellps=WGS84`). North is up, distances are true to better than 0.1%.

## Files
- `realmap.html` opens on its own in a browser: pan, zoom, jump buttons, building/road/label toggles, the 3 garages and 3 bosses at their real spots, and an optional 40 m game-tile grid.
- `realmap-overview.jpg`: the whole map at 60 m per pixel.
- `realmap-data.json.gz`: every layer in metres from the SW corner (roads by class with names and route refs, rail, rivers/canals/streams, lakes, land cover, land use, 374k building footprints with heights, peaks, towns).
- `realmap-terrain-30m.png`: 16-bit elevation grid, 30 m per pixel, value = metres x 10, same origin as the data.
- `tools/`: the scripts that rebuild all of it (fetch.py, elev.py, process.py, render.py, build_viewer.py, viewer.html, export.py).

## Sources
Overture Maps release 2026-12-16.0 (OpenStreetMap contributors, Overture Maps Foundation, ODbL), terrain from AWS Terrain Tiles (Terrarium, zoom 12).

## Rebuild
    python3 tools/fetch.py theme=transportation/type=segment geometry,subtype,class,names,routes,road_flags   (and water, land_use, land_cover, land, building, division)
    python3 tools/elev.py
    python3 tools/process.py
    python3 tools/build_viewer.py realmap.html 30
    python3 tools/export.py .

## Squared variant (realmap-squared-*)
Same data, with the mountain band squeezed north-south so the map is 105.7 x 120 km (nearly square) and Warm Lake sits at the top.
- True scale south of lat 43.985 (just north of Horseshoe Bend and Idaho City) and from lat 44.60 up (the Warm Lake band). New top edge is lat 44.70.
- In between, 68.5 km of mountains become 19.6 km (up to 4.6x squeeze), with 6 km smooth ramps at both ends so roads don't kink.
- Terrain shading undoes the squeeze so slopes still look natural. The data bundle carries the warp table (warp_orig -> warp_new).
- Rebuild: `python3 tools/shrink.py 120000`, then run build_viewer.py / export.py with `RM_LAYERS=layers_shrunk.pkl` (export also `RM_SUFFIX=-squared`).

## Undistorted square framings (realmap-turned.html, realmap-wide.html)
Built from a wider fetch (lon -117.06 to -115.08, lat 43.31 to 44.75; set RM_BBOX and RM_DIR=/tmp/rmw/ for fetch/elev/process), then `tools/frame.py`:
- **Turned square** (`frame.py rotated 6000`): true scale, map turned 20.5 deg so Kuna Cave is bottom-left and Warm Lake top-right, 6 km margin. 118.6 km square.
- **Wide square** (`frame.py wide`): true scale, north up, lat 43.365 to 44.705, widened east-west around lon -116.1. 148.9 km square (adds Ontario/Payette in the west, Deadwood and Anderson Ranch in the east).
Build the viewers with RM_LAYERS=layers_rotated.pkl / layers_wide.pkl.

## Cut square (realmap-cut.html) — `tools/cut.py`
True scale and north up everywhere; one 41 km band of empty mountains north of Horseshoe Bend is removed and the north part (Cascade, Warm Lake) slides down 41 km and 8 km west as one rigid piece. Exactly square: 111.9 x 111.9 km (south edge lat 43.325, north edge lat 44.70).
- The seam is chosen by dynamic programming over every cut size (36-46 km) and sideways shift (-7 to +15 km), scoring how well both sides match: terrain height, land cover, water, all roads, and above all SH-55 and the Payette. Result: the Payette and SH-55 run unbroken from Horseshoe Bend to Smiths Ferry and Cascade.
- Height step: the broad part of the step across the seam (median 179 m, up to 707 m; e.g. Payette canyon vs the Cascade basin) is removed by tilting each side half of it over 2-9 km, so roads climb it at a natural grade. The local leftover (median 45 m) is feathered over 0.7-1.4 km.
- Land cover from both sides is mixed in natural, noisy patches so there is no straight line.
- Roads ending at the seam are paired with the matching road on the other side (S-curve joins, trimmed back until the join is 10% grade or less); leftovers join the nearest road within 1.8 km (never crossing another join) or stop short of the seam.
- Joining roads get a graded road bed with side slopes. Busier roads are graded first; a join that ends on, crosses or merges into another road is pinned to that road's height there.
- `tools/seamcheck.py` audits it (results in seamcheck-cut.json): join heading change median 2.1 deg; join max grade median 12.7%, p95 33% vs 20.8% / 43% for ordinary mountain roads of similar length; dead ends at the seam 90 vs 93 in a normal band 15 km north; terrain steepness near the seam the same as away from it.
- Run with RM_DIR=/tmp/rmw/ (wide fetch). Build the viewer with RM_LAYERS=layers_cut.pkl.

## 1:1 drive test (drive/) — `tools/build_drive.py`
1 game metre = 1 real metre on the cut square. Top-down arcade truck with terrain grade, surface speeds, building collision, minimap, teleport spots, and an autopilot over two real routes. Data: meta.json, vec.b64.txt and dem.b64.txt (gzip as base64: vectors, 60 m terrain), base.jpg (30 m/px ground).
- City garage to Warm Lake garage: 112.1 km, autopilot 90 min (75 km/h avg), 0 crashes, 0 s off road.
- Horseshoe Bend to Cascade on SH-55 over the cut: 31.3 km, 22.5 min (84 km/h avg), 0 crashes. Grade within 3 km of the cut: p95 13%, max 30% (rest of the map: p95 15%, max 56%; those spikes are 30 m DEM canyon artefacts under real roads).
- Tests: tools/drivetest.js, tools/seamdrive.js (serve drive/ on localhost:8765).

## Phone budget experiments (phone/) and the doc "Making the real map light enough for phones"
Measured options for download and memory: 2 km chunks, building rectangles, compact terrain, ground image formats, tile-cached drawing. Scripts: phone/exp_*.py, memprobe.js, bench.js; results in phone/*.json.

## Open world (openworld/) — `tools/build_ow.py`, live at https://mjxu1022-web.github.io/xybertruck/openworld/
The real cut-square map at 1:1 in the game's isometric style, with the game's truck model and handling (screen-direction steering, grip, slope caps), top speed 120 mph.
- world.bin (6.2 MB): header JSON, 120 m terrain (half-metre row deltas, gzip), then 3,136 gzip chunks of 2 km. Each chunk: roads, rivers, rail, lake outlines (int16 local metres, pieces within 40 m of a border are in both chunks), real buildings (only in named zones), 25 m land-class grid, and per-100 m building count/size/height rules.
- The phone unpacks the 5 x 5 chunks around the truck, generates buildings along the real streets from the rules (seeded, same every time), adds terrain detail with seeded noise, and draws 256 px isometric tiles once and reuses them.
- Tested (phone-size headless Chromium): load 0.4 s, JS heap 9 MB, map data 2-5 MB + about 30 MB of cached tiles, 3 ms draw per frame; test autopilot drove SH-55 (19.4 mi, 0 crashes, 0 s off road) and City garage to Warm Lake (69 mi, 50 min, 0 crashes).
- Rebuild: RM_DIR=/tmp/rmw/ RM_LAYERS=layers_cut.pkl python tools/build_ow.py OUTDIR (needs drive/meta.json + dem.bin from build_drive.py and phone/rects.npy from phone/exp_vec.py). Tests: phone/ow1-4.js.
- Next for the game: build the game's own tile arrays per chunk as they load (instead of composeWorld for the whole world), and move missions, mobs and loot onto chunks.
