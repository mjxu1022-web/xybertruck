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
