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
True scale and north up everywhere; one 41 km band of empty mountains north of Horseshoe Bend is removed and the north part (Cascade, Warm Lake) slides down 41 km and 8 km west as one rigid piece. 105.7 x 111.9 km (south edge lat 43.325, north edge lat 44.70).
- The seam is chosen by dynamic programming over every cut size (36-46 km) and sideways shift (-7 to +15 km), scoring how well both sides match: terrain height, land cover, water, all roads, and above all SH-55 and the Payette (500 m tolerance). Result: the Payette and SH-55 run unbroken from Horseshoe Bend to Smiths Ferry and Cascade.
- Terrain heights are feathered over 700 m across the seam. Land cover from both sides is mixed in natural, noisy patches over a few km so there is no straight line.
- Roads ending at the seam are paired with the matching road on the other side (S-curve joins); leftovers join the nearest road within 1.8 km or stop short of the seam. 187 of 269 road ends were joined.
- Run with RM_DIR=/tmp/rmw/ (wide fetch). Build the viewer with RM_LAYERS=layers_cut.pkl.
