# Salt Spring World asset rights

The MIT licence covers the original source code and its documentation. It does not cover the map data, models, textures, fonts or rendered images.

## Boat Catalog

Copyright © 2026 Antoine Meunier (Boat Catalog). All rights reserved.

Antoine Meunier created the boat models under the name [Boat Catalog](https://catalog.boats/). This notice covers the 15 GLB files in `boats/`, the 63 GLB files in `packages/boat-catalog/models/`, and their simplified, combined, converted and other derivative versions. It also covers the original boat geometry in the map. The rendering and placement code is MIT licensed.

You may download the included models with the project to run and test Salt Spring World locally. For separate reuse, redistribution, public hosting, commercial use or derivative models, [contact Antoine](mailto:a@meunier.co) for permission. This notice does not limit rights under applicable law or GitHub's terms of service.

## Geography

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The Ganges extract and the Fulford–Ganges road data are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Contains information licensed under the [Open Government Licence – Islands Trust](https://islandstrust.bc.ca/mapping-resources/mapping/terms-and-conditions-of-use/). Terrain includes interpolated Salt Spring Island contours.
- Contains information licensed under the [Open Government Licence – British Columbia](https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc). Tree positions, tree sizes and roof shapes in `ganges-survey.json` are measured from [LidarBC](https://www2.gov.bc.ca/gov/content/data/geographic-data-services/topographic-data/lidarbc) elevation data. The file also uses OpenStreetMap building outlines, so the Open Database License applies to it. [survey.py](survey.py) rebuilds it.
- `road/corridor.bin` holds the ground, trees, roofs, fields and side roads along Fulford–Ganges Road. The ground, trees and roof shapes are measured from LidarBC. The roads, fields and building outlines come from OpenStreetMap, so the Open Database License applies to it. [road/survey.py](road/survey.py) rebuilds it.
- [island/corridor.py](island/corridor.py) averages 4–5 February 2024 LidarBC bare-earth tiles to 20 m for `island/corridor.bin`. It blends these elevations with the Islands Trust contours and preserves grades along the OpenStreetMap road. The Open Database License also applies to this derivative.
- The dock and street illustrations, roof colours and parking stall layout use [Capital Regional District aerial photography](https://www.crd.ca/government-administration/data-documents/maps-geospatial-data) as a reference.

## Other materials

The sheep and cat models incorporate CC0 work by Grab3D and Tevy. The stones on the Fulford harbour bank are reduced from CC0 Poly Haven boulder scans. The logs, branches, stumps, mossy rocks, bark and leaves along Morningside Road come from other CC0 Poly Haven scans. [fulford/build-morningside.mjs](fulford/build-morningside.mjs) reduces and places them. Material channels include CC0 Poly Haven wood, roof, plaster, grass, asphalt, leaf litter, gravel, rock and rust textures. See [the build notices](notices.mjs) and [Poly Haven](https://polyhaven.com/license) for credits and source links. The font and meshoptimizer licences are in [licenses](licenses/). The build writes these notices to `dist/licenses.txt`.

Third-party materials retain their own terms. Antoine Meunier reserves rights in the remaining original map assets, including rendered views. Contact him before reusing these assets outside the project.
