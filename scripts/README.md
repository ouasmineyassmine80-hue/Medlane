# Optional offline-map data rebuild

The ZIP already contains the extracted pharmacy records and offline tiles; no rebuild or GDAL installation is needed to launch the website.

For reproducibility, obtain the dated Geofabrik PBF from the URL in docs/DATA_SOURCES.md, and use Python 3 with GDAL/OGR and Pillow installed.

    python3 scripts/extract_osm.py greater-london-261222.osm.pbf osm-extract
    python3 scripts/build_offline_map.py osm-extract
    npm run build

The first command extracts filtered, simplified features; the second writes pharmacy JSON and zoom 10–15 offline tiles. A rebuild with the same PBF and library versions is expected to produce equivalent data; rendering uses the bundled app font. The source dataset is licensed ODbL, and attribution must remain visible. The PBF is not included because of its size. The sourced product catalogue is separately preserved in database/products.json; product packshots in client/public/products are the validated local collection.
