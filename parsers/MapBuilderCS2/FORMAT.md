# A map's files, format 2

What `build-map.ts` writes into a map's folder, and the page reads (`services/IxigoUi/src/reactapp/src/services/real-maps/`): change the two together, and raise `FORMAT` in `src/write.ts` (`REAL_MAP_FORMAT` on the page) when a page of the old one would draw nonsense.

| File | What it is |
|---|---|
| `made.json` | For dem-manager: the `stamp` of the version, the map, the item, how large it is |
| `map.json` | Everything but the numbers of the shape and the pictures |
| `shape.bin.gz` | The vertices and the triangles, each column of numbers a gzip by itself |
| `pictures.bin` | Every picture one after another, WebP |

Positions are the game's own, in its units, z up. Light is linear, in the game's own scale.

## map.json

| Field | Meaning |
|---|---|
| `format`, `map`, `workshop`, `stamp` | `stamp` names the version: the builder's number, then the size and the time of each file of the map |
| `sun` | `direction` towards it and its `colour` |
| `sky` | The sky's colour, for a map without a `skyPicture` |
| `skyPicture` | Index of the sky's picture: all round, from straight up at the top to straight down; the middle column is east (+x), and it goes on to the right through south |
| `brightness` | How light the surfaces are, the sun included: `mean` (logarithmic) and `high` (one in twenty is over it). The page sets its exposure by them |
| `light` | The pictures of the light: `light` (how much falls on each surface), `from` (red and green: where most of it comes from, on the surface's own axes; blue: how much comes from all around), `sun` (where the sun reaches; null when the map has none). A number `v` of `light` and of the sky's picture, from 0 to 1, is `2^(low + v range) - 2^low` |
| `box`, `step` | The map's least and most corner; a position is `box.min + step n` |
| `uvStep`, `vertices`, `indices`, `columns`, `list` | How `shape.bin.gz` is read, below |
| `materials` | In the order they are drawn, below |
| `pictures` | `width`, `height`, and where each is in `pictures.bin`: `at`, `size` |

### Materials

| Field | Meaning |
|---|---|
| `kind` | `solid`, `cutout` (with holes), `overlay` (laid over another surface), `water`, `glass` |
| `first`, `count` | Its triangles in the list |
| `far` | How many numbers come after those for the same surface seen from afar, no more than 1.8 units off; a small material has none |
| `squares` | The same by the square of the map they are in: how many numbers, the box they are in (least x, y, z, most x, y, z), and how many from afar |
| `layers` | One to three, the lowest first |
| `blend` | How the upper ones show: by the heights without it, by a picture against the paint (`mask`), or by the paint alone (`paint`) |
| `shared` | A `picture` over the whole surface by its second coordinates: how much it lightens (`bright`) and darkens (`dark`), on which `layer` (0 all), masked by which one's tint `mask` (0 each its own, 4 none) |
| `tintAmount`, `tintKeeps` | How much of its object's tint it takes, and whether that keeps the brightness |
| `cutoff`, `opacity`, `metal`, `glow`, `twoSided`, `leafy`, `order`, `name` | `over` of an overlay: `twice` lightens and darkens what is under it, `hard` has a hard edge, `whole` hides all |

A layer has its pictures: `colour` (corrected; in the alpha where the tint is taken, or how much is seen for a kind with holes or an overlay), `relief` (red and green: the slopes; blue: the roughness; alpha: the occlusion) and, when there is anything in it, `matter` (red: height; green: metal; blue: light of its own). `uv` is how they lie (`u' = a u + b v + c`, `v' = d u + e v + f`), `planar` how often they repeat every 64 units when they are laid on the world itself. `zero`, `scale`, `soft` and `border` are for the seam with the layer below, `paint` where the vertices' paint counts (0 where the tint is taken, 1 everywhere, 2 not at all), `isTinted` false for a layer that takes no tint.

## shape.bin.gz

One column after another as `columns` lists them, each with one number of every vertex (`bytes` each) and packed by itself as a gzip of `packed` bytes; then the list of the triangles' corners (4 bytes each) in the pieces of `list`, each with `count` numbers and packed by itself too. So a reader unpacks them side by side: a large map is 760 MB unpacked. In a column, and in a piece, every number is its difference from the one before (the first as it is), and its bytes are apart: the lowest of all of them first, then the next ones. A reader passes over a column it does not know.

| Column | Bytes | Meaning |
|---|---|---|
| `position` (3) | 2 | In steps from the box's least corner |
| `cut` | 2 | The height at which the cut from above takes the vertex: its own, or its whole object's foot |
| `normal` (3) | 1 | Signed, 127 is 1 |
| `uv` (2) | 4 | In `uvStep` |
| `light` (2) | 2 | Its place on the pictures of the light, 65534 is 1; 65535 in the first: on none of them |
| `objectLight` (3) | 1 | The light of a vertex that is on none of them, as a number of `light` |
| `tint` (3) | 1 | Its object's tint, as a screen has it |
| `paint` (4) | 1 | What its colour is multiplied by, from 0 to 2, as `2 (n / 255)^2`; then how much of an overlay is seen |
| `blend` (4) | 1 | How much of the second layer, of the third, of water, and how soft their seams are |
| `uvShared` (2) | 4 | The second coordinates, in `uvStep` |
