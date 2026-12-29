import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
const notices = ['meshoptimizer\n' + (await readFile('licenses/meshoptimizer.txt', 'utf8'))];
notices.push(`Mouat’s boardwalk timber adapted from Wood Planks Grey by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/wood_planks_grey
https://creativecommons.org/publicdomain/zero/1.0/
Graded diffuse and ambient occlusion. Normal and roughness estimated offline using Comfy Tatami.
https://huggingface.co/Comfy-Org/Comfy-Tatami`);
notices.push(`Sheep by Grab3D and Tevy, CC0 1.0
https://grab3d.com/models/animals/sheep/
https://tevy.dev/models/sheep
https://creativecommons.org/publicdomain/zero/1.0/
Adapted Grab3D geometry and colour texture with Tevy's rig and animations.`);
notices.push(`Maine Coon by Grab3D, CC0 1.0
https://grab3d.com/models/animals/maine-coon-cat/
https://grab3d.com/dl/maine-coon-cat-rigged/maine-coon-cat-rigged.glb
https://creativecommons.org/publicdomain/zero/1.0/
Adapted the rigged cat and the static model's coat textures for George at reception.`);
notices.push(`Fulford timber adapted from Wood Planks Grey by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/wood_planks_grey
Graded diffuse and ambient occlusion. Normal and roughness estimated offline using Comfy Tatami.
https://huggingface.co/Comfy-Org/Comfy-Tatami`);
notices.push(`Leafy Grass by Charlotte Baglioni, Poly Haven, CC0 1.0
https://polyhaven.com/a/leafy_grass
https://creativecommons.org/publicdomain/zero/1.0/
Diffuse map resized and encoded as WebP.`);
notices.push(`Wood Planks Grey by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/wood_planks_grey
https://creativecommons.org/publicdomain/zero/1.0/
Diffuse and AO maps graded for Salt Spring Marina dock planks.
Normal and roughness maps estimated offline from the diffuse image with Comfy Tatami
(Alexis Rolland et al., 2026) and packed as WebP.
https://huggingface.co/Comfy-Org/Comfy-Tatami`);
notices.push(`Rust Coarse 01 by Dimitrios Savva and Rico Cilliers, Poly Haven, CC0 1.0
https://polyhaven.com/a/rust_coarse_01
https://creativecommons.org/publicdomain/zero/1.0/
Diffuse, OpenGL normal and roughness maps packed as WebP for Salt Spring Marina steel pilings.`);

notices.push(`Asphalt 02 by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/asphalt_02
https://creativecommons.org/publicdomain/zero/1.0/
Diffuse map converted to an even greyscale and encoded as WebP for road surfaces.`);
notices.push(`Forest Leaves 02 by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/forest_leaves_02
https://creativecommons.org/publicdomain/zero/1.0/
Diffuse map encoded as WebP for the woodland floor.`);
notices.push(`Namaqualand Boulder 03 by Jenelle van Heerden and Dario Barresi, Poly Haven, CC0 1.0
https://polyhaven.com/a/namaqualand_boulder_03
Namaqualand Boulder 04 by Jenelle van Heerden, Poly Haven, CC0 1.0
https://polyhaven.com/a/namaqualand_boulder_04
Namaqualand Boulder 05 by Jenelle van Heerden and Dario Barresi, Poly Haven, CC0 1.0
https://polyhaven.com/a/namaqualand_boulder_05
Namaqualand Boulder 06 by Greg Zaal and Jenelle van Heerden, Poly Haven, CC0 1.0
https://polyhaven.com/a/namaqualand_boulder_06
https://creativecommons.org/publicdomain/zero/1.0/
Reduced, regraded to one grey-brown and packed as WebP for the Fulford harbour bank.`);
notices.push(`Dead Tree Trunk by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/dead_tree_trunk
Dead Tree Trunk 02 by Jenelle van Heerden and Rico Cilliers, Poly Haven, CC0 1.0
https://polyhaven.com/a/dead_tree_trunk_02
Dry Branches Medium 01, Shrub 04 and Shrub Sorrel 01 by Rico Cilliers, Poly Haven, CC0 1.0
https://polyhaven.com/a/dry_branches_medium_01
https://polyhaven.com/a/shrub_04
https://polyhaven.com/a/shrub_sorrel_01
Tree Stump 01 and Bark Brown 02 by Rob Tuytel, Poly Haven, CC0 1.0
https://polyhaven.com/a/tree_stump_01
https://polyhaven.com/a/bark_brown_02
Rock Moss Set 02 by Kless Gyzen, Poly Haven, CC0 1.0
https://polyhaven.com/a/rock_moss_set_02
https://creativecommons.org/publicdomain/zero/1.0/
Reduced, regraded, rearranged and packed as WebP for the shore along Morningside Road.`);
notices.push(`Fulford-Ganges Road centerline (island/fulford-ganges-osm.json)
Map data © OpenStreetMap contributors, Open Database License (ODbL 1.0)
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
Ordered 256-node highway centerline from Purvis Lane to Morningside Road (21 OSM ways).
Elevations are estimated and corridor scenery is illustrative.`);
notices.push(`Fulford-Ganges Road corridor (road/corridor.bin)
Contains information licensed under the Open Government Licence - British Columbia (LidarBC)
https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc
Roads, fields and building outlines © OpenStreetMap contributors, Open Database License (ODbL 1.0)
https://opendatacommons.org/licenses/odbl/1-0/
Heights are smoothed and joined to each village. Buildings, signs, fences and cars are illustrative.`);
notices.push(`Valley terrain (island/corridor.bin)
Contains information licensed under the Open Government Licence - British Columbia (LidarBC)
https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc
Contains information licensed under the Open Government Licence - Islands Trust
https://islandstrust.bc.ca/mapping-resources/mapping/terms-and-conditions-of-use/
Road alignment © OpenStreetMap contributors, Open Database License (ODbL 1.0)
https://opendatacommons.org/licenses/odbl/1-0/
Averaged to 20 m and joined to the island contours.`);
notices.push(`Ganges trees and roof shapes (ganges-survey.json)
Contains information licensed under the Open Government Licence - British Columbia (LidarBC)
https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc
Building outlines © OpenStreetMap contributors, Open Database License (ODbL 1.0)
https://opendatacommons.org/licenses/odbl/1-0/
Roof colours and parking stalls are judged by eye from aerial photography.`);
notices.push(await readFile('ASSETS.md', 'utf8'));
if (existsSync('downtown/parked.glb') || existsSync('study/douglas.webp') || existsSync('study/sword.local.webp'))
  notices.push(await readFile('materials.local/credits.txt', 'utf8'));
for (const lib of ['three', '@ui-sdk/web', '@ui-sdk/core'])
  notices.push(lib + '\n' + (await readFile('node_modules/' + lib + '/LICENSE', 'utf8')));
for (const font of ['inter', 'jetbrainsmono', 'gloock'])
  notices.push(await readFile('licenses/' + font + '-OFL.txt', 'utf8'));
await writeFile('dist/licenses.txt', notices.join('\n\n').replace(/[ \t]+$/gm, ''));
