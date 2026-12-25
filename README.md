# Warcraft III MPQ to MDX to GLB Conversion Pipeline

This repository contains tools for extracting Warcraft III models, textures, and audio from game archives, custom campaigns, and custom maps, then converting MDX models into GLB files.

The pipeline consists of two main scripts:

1. **`src/scan_mpqs.py`** — Discovers Warcraft III archives and extracts model, texture, and optionally audio assets while preserving their archive directory structure.
2. **`src/convert-models.ts`** — Converts MDX models into GLB files, including their available textures and animations. It can also be used with custom MDX files.

The extraction tool supports standard MPQ archives, custom campaigns, and custom maps. Campaign extraction includes scanning and extracting embedded mission maps.

## Features

### Asset extraction

- Extracts `.mdx` and `.mdl` model files.
- Extracts `.blp`, `.dds`, and `.tga` textures.
- Optionally extracts `.wav` and `.mp3` audio files.
- Supports extracting every archive entry with `--include-all`.
- Supports standard Warcraft III `.mpq` archives.
- Supports custom campaign `.w3n` files.
- Supports standalone `.w3m` and `.w3x` maps.
- Scans embedded `.w3m` and `.w3x` maps inside campaigns.
- Keeps campaign-level assets separate from individual mission-map assets.
- Preserves archive paths and directory structures.
- Generates a detailed JSON extraction manifest.
- Calculates SHA-256 hashes for extracted files.
- Provides verbose output for debugging.

### Model conversion

- Converts MDX models to GLB.
- Resolves available BLP textures.
- Supports Warcraft III replaceable textures.
- Can generate multiple GLB variants for supported replaceable texture IDs.
- Preserves model animations (bone translation, rotation and scale).
- Preserves geoset show/hide animation (carry props, construction stages) using `KHR_node_visibility`.
- Tags team-color and team-glow materials so engines can recolor them per player.
- Supports custom MDX files.
- Generates a conversion report.
- Supports selecting a team-color index.

## Requirements and Dependencies

### Extraction

- Python 3.10 or newer.
- `mpqcli`, a StormLib-based MPQ command-line tool.

The `mpqcli` executable must be available in your system PATH, or its location must be supplied using `--mpqcli`.

### Conversion

- Node.js 20 or newer.
- Project npm dependencies.
- `tsx` for executing the TypeScript conversion script.

## Installation and Setup

Clone the repository:

```bash
git clone https://github.com/LayeredQuack/wc3-mdx-to-gbl.git
cd wc3-mdx-to-gbl
```

Install the Node.js dependencies:

```bash
npm install
```

Verify Python:

```bash
python --version
```

Verify that `mpqcli` is available:

```bash
mpqcli --help
```

If `mpqcli` is installed outside your PATH, specify its full location when running the extraction script.

## Extracting Warcraft III Assets (`scan_mpqs.py`)

The extraction script recursively searches an input directory for supported Warcraft III archives.

Supported archive formats:

| Extension | Archive type |
|---|---|
| `.mpq` | Standard Warcraft III archive |
| `.w3n` | Custom campaign |
| `.w3m` | Warcraft III map |
| `.w3x` | Warcraft III expansion/custom map |

When a campaign is encountered, the script extracts its campaign-level assets and scans its embedded mission maps. Assets from individual maps are kept separate from campaign-level assets.

### Basic usage

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts"
```

This searches the Warcraft III installation directory, extracts supported assets, and writes the results under the specified output directory.

### Recommended usage: include audio

To extract models, textures, and audio:

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts" \
  --include-audio \
  --verbose
```

The `--include-audio` option adds `.wav` and `.mp3` files to the default extraction formats.

### Extract everything

To extract all archive entries, regardless of file extension:

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts_all" \
  --include-all \
  --verbose
```

`--include-all` takes precedence over the normal extension filters. It does not require `--include-audio`.

### Arguments and options

| Argument | Description |
|---|---|
| `input_dir` | Directory recursively searched for supported archives. |
| `output_dir` | Output root where extracted files and the manifest are written. |
| `--mpqcli` | Path or executable name for `mpqcli`. Defaults to `mpqcli`. |
| `--include-audio` | Also extract `.wav` and `.mp3` files. |
| `--include-all` | Extract all archive entries, regardless of extension. |
| `--overwrite` | Allow extraction into existing per-archive output directories. |
| `--verbose` | Display the commands being executed and additional extraction details. |

See all available options:

```bash
python src/scan_mpqs.py --help
```

### Default extraction formats

Without additional options, the script extracts:

- `.mdx`
- `.mdl`
- `.blp`
- `.dds`
- `.tga`

With `--include-audio`, it also extracts:

- `.wav`
- `.mp3`

With `--include-all`, all archive entries are selected.

### Output organization

Each source archive receives its own output directory. A short SHA-256 hash is appended to the directory name to prevent naming collisions.

For campaigns, campaign-level assets and embedded mission maps are organized separately.

Example:

```text
wc3_extracts/
├── extracted/
│   ├── war3_<hash>/
│   ├── war3x_<hash>/
│   ├── DotA v6.76c_<hash>/
│   ├── DemoCampaign_<hash>/
│   │   ├── campaign_assets/
│   │   └── maps/
│   │       ├── Demo03_<hash>/
│   │       ├── Demo04_<hash>/
│   │       └── Demo05_<hash>/
│   └── Warcraft 1 Remake - orcs_<hash>/
│       ├── campaign_assets/
│       └── maps/
│           ├── Finale_<hash>/
│           └── Introduzione_<hash>/
└── mpq_extraction_manifest.json
```

The exact directory names and number of maps depend on the source archives.

### Campaign extraction

Campaign archives (`.w3n`) can contain both shared campaign assets and individual mission maps.

The scanner processes these separately:

- `campaign_assets/` contains assets stored directly in the campaign archive.
- `maps/` contains assets extracted from the embedded `.w3m` and `.w3x` mission maps.

This is important because a campaign's models, textures, and audio may be distributed between its campaign archive and individual missions.

### Extraction manifest

The script generates:

```text
mpq_extraction_manifest.json
```

The manifest records extraction information, including:

- Source archive names and paths.
- Archive SHA-256 hashes.
- Output directories.
- Extraction status.
- Number of entries listed and selected.
- Extracted file paths.
- Extracted file sizes.
- SHA-256 hashes of extracted files.
- MDX model counts.
- Texture counts.
- Audio counts.
- Extraction errors and missing files.

Campaign and nested-map processing information is also recorded so that extracted assets can be traced back to their source.

### Overwrite behavior

By default, the script skips an archive when its corresponding output directory already exists.

Use `--overwrite` to allow extraction into existing output directories:

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts" \
  --include-audio \
  --overwrite
```

### Verbose output

Use `--verbose` to display the `mpqcli` commands and additional extraction information.

For example, to scan only a campaign directory:

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III/Campaigns" \
  "./campaign_extracts" \
  --include-audio \
  --verbose
```

Replace `/path/to/Warcraft-III` with the location of your own Warcraft III installation.

## Converting MDX Models to GLB (`convert-models.ts`)

The conversion script reads MDX files and produces GLB files containing the model, available textures, and animations.

### Basic usage

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted"
```

By default, converted models are written to:

```text
converted-glb/
```

### Specify an output directory

Use `--output` to choose where converted GLB files are written:

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --output "./wc3_glb"
```

### Specify a texture search root

Use `--texture-root` to specify the directory used to discover and resolve textures:

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --output "./wc3_glb" \
  --texture-root "./wc3_extracts/extracted"
```

If `--texture-root` is not specified, the input directory is used as the default texture search root.

### Conversion arguments and options

| Argument | Description |
|---|---|
| `input_dir` | Directory containing MDX files to convert. |
| `--output` | Output directory for generated GLB files. Defaults to `converted-glb`. |
| `--texture-root` | Root directory used for texture discovery and resolution. Defaults to the input directory. |
| `--replaceable-variants` | Generate GLB files for all registered variants of supported replaceable texture IDs. |
| `--team-color-index` | Selects the team color used for team-color textures. Uses zero-based Warcraft III player-color indexes (0–23; see below). |
| `--clean-nodes` | Leaves out the empty nodes that event objects, collision shapes, particle and ribbon emitters and lights turn into. Bones, helpers and attachment points stay, and so does any node that an animation needs for its full length. Off by default. |
| `--diagnostic-base-layer` | Enables diagnostic base-layer texture handling. |
| `--strict-texture-matching` | Enables stricter texture matching. |

### Team-color index reference

The `--team-color-index` option uses the standard Warcraft III player-color ordering:

| Index | Player color |
|---:|---|
| `0` | Red |
| `1` | Blue |
| `2` | Teal |
| `3` | Purple |
| `4` | Yellow |
| `5` | Orange |
| `6` | Green |
| `7` | Pink |
| `8` | Gray |
| `9` | Light Blue |
| `10` | Dark Green |
| `11` | Brown |

For example, to use the Blue team color:

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --team-color-index 1
```

These are the classic 12 Warcraft III player colors. The option accepts indexes up to `23` for the extended player colors, provided the matching `TeamColorNN.blp` / `TeamGlowNN.blp` textures were extracted.

### Texture discovery and resolution

The converter builds a texture index from the texture search root and uses it to locate textures referenced by MDX models.

For the best results:

- Keep extracted textures available alongside the extracted models.
- Preserve the original archive directory structure.
- Use the extraction root as the texture search root when converting a complete extraction.
- Ensure that required BLP textures are available to the converter.

### Replaceable texture variants

Warcraft III models can use replaceable texture IDs instead of referencing a specific texture file directly. The actual texture can depend on the model's use or the game data that supplies it.

The converter includes a registry of known variants for supported replaceable texture IDs. It can use the default variant or generate separate GLB files for every registered variant.

#### Default behavior

By default, the converter generates one GLB file per source MDX model.

For a model using replaceable texture ID `31` (Lordaeron trees), the default variant is Summer.

For a model using replaceable texture ID `34` (Northrend trees), the default variant is Normal.

The original output filename is retained when variant expansion is disabled.

#### Generate all replaceable variants

Use `--replaceable-variants` to generate a separate GLB for each registered variant:

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --output "./wc3_glb_all_variants" \
  --texture-root "./wc3_extracts/extracted" \
  --replaceable-variants
```

Each generated GLB has the selected variant embedded in its output filename and uses the corresponding resolved texture.

For example, a Lordaeron tree model can produce:

```text
LordaeronTree0_Summer.glb
LordaeronTree0_Summer_Blight.glb
LordaeronTree0_Winter.glb
LordaeronTree0_Winter_Blight.glb
LordaeronTree0_Fall.glb
LordaeronTree0_Fall_Blight.glb
LordaeronTree0_Snow.glb
LordaeronTree0_Snow_Blight.glb
```

#### Currently registered variants

The following replaceable texture IDs currently have registered variants:

| Replaceable ID | Type | Variants |
|---|---|---|
| `31` | Lordaeron trees | Summer, Summer Blight, Winter, Winter Blight, Fall, Fall Blight, Snow, Snow Blight |
| `34` | Northrend trees | Normal, Blight |

The registry is designed to support additional replaceable texture IDs and variants as they are identified and added.

#### Team-color textures

Team-color and team-glow replaceable textures are handled separately from the variant expansion system.

Use `--team-color-index` to select the desired team-color index. The `--replaceable-variants` option does not generate a separate GLB for every player color.

#### Multiple replaceable texture IDs

When a model contains multiple supported replaceable texture IDs, variant expansion generates combinations of their registered variants.

This allows a single model to produce GLBs representing different combinations of its supported replaceable textures.

### Conversion reports

The converter generates:

```text
conversion_report.txt
```

The report is written to the current working directory (not the output directory) and is overwritten by each run. It contains the success, skip and error counts and a sample of processed files.

## How the MDX → GLB Conversion Works

This section describes what `convert-models.ts` reads from each MDX file and what it writes into the GLB. Each model is converted independently by `convertOne()` in `src/conversion/convert-model.ts`, which runs the stages below in order.

```text
MDX file
  │  1. parse + sanitize            src/io/load-mdx.ts
  ▼
parsed model (war3-model)
  │  2. textures   BLP → PNG        src/textures/texture-index.ts, blp-decoder.ts
  │  3. materials  layers → glTF    src/materials/material-builder.ts
  │  4. skeleton   nodes + skin     src/skeleton/skeleton-builder.ts
  │  5. geosets    meshes           src/geometry/geoset-builder.ts
  │  6. visibility geoset alpha     src/animation/geoset-visibility.ts
  │  7. animation  sequences        src/animation/animation-exporter.ts
  ▼
glTF document (glTF Transform) ── 8. write GLB (embedded buffers and PNG images)
```

### Coordinate system and units

Warcraft III is Z-up; glTF is Y-up. Every position, normal, pivot and animation key is converted with `src/geometry/coordinate-conversion.ts`:

| Data | Warcraft III | glTF |
|---|---|---|
| Position / normal / translation | `(x, y, z)` | `(x, z, -y)` |
| Rotation quaternion | `(x, y, z, w)` | `(x, z, -y, w)` |
| Scale | `(x, y, z)` | `(x, z, y)` |

Distances are **not rescaled**. One glTF unit is one Warcraft III unit, so a typical unit model is roughly 100–200 units tall. Scale models to your engine's units after import.

### 1. Parsing and string cleanup

Only binary `.mdx` files are discovered (text `.mdl` files are not). Each file is parsed with the [`war3-model`](https://www.npmjs.com/package/war3-model) library.

MDX stores names (sequences, nodes, texture paths) in fixed-length, NUL-terminated fields. `war3-model` returns the whole field, including the garbage bytes after the terminator. Every string in the parsed model is truncated at its first NUL before anything else reads it, so clip and node names come out clean (`Attack 1`, not `Attack 1\0\0L…`).

### 2. Textures (`TEXS`)

For every texture slot in the model:

1. **Find the BLP file** under the texture search root (`--texture-root`). The lookup tries, in order:
   1. the exact path relative to the search root;
   2. the path relative to the model's own folder, then its top-level archive folder;
   3. a match on the full referenced path suffix (e.g. `Units/Orc/Peon/Peon.blp`), preferring the same archive and nearby folders;
   4. a unique filename match;
   5. a conservative fuzzy filename match (e.g. `WC2Grunt.blp` → `Grunt.blp`). Each fuzzy match is logged, and ambiguous ones are refused. Disable with `--strict-texture-matching`.
2. **Replaceable textures**, which have no file path, are resolved by ID:
   - `1` (team color) and `2` (team glow) → `ReplaceableTextures/TeamColor/TeamColorNN.blp` / `TeamGlow/TeamGlowNN.blp`, where `NN` is `--team-color-index`;
   - `31` (Lordaeron trees) and `34` (Northrend trees) → the registered variants (see [Replaceable texture variants](#replaceable-texture-variants));
   - any other ID is reported as unsupported and left unresolved.
3. **Decode** the BLP's first (largest) mip level to RGBA and **embed it as PNG** in the GLB. The glTF texture is named after the BLP file.

The texture's wrap flags become glTF sampler wrap modes (`WrapWidth`/`WrapHeight` → `REPEAT`, otherwise `CLAMP_TO_EDGE`).

### 3. Materials (`MTLS`)

Warcraft III materials are a stack of layers drawn one on top of another. glTF has no layer stack, so **each layer becomes its own glTF material** (`mat_<material>_layer_<layer>`). The geoset is then drawn once per layer (see stage 5).

| MDX layer property | glTF material |
|---|---|
| `TextureID` | `baseColorTexture` (the PNG from stage 2) |
| `CoordId` | `texCoord` (which UV set to use) |
| `Alpha` (static value) | `baseColorFactor` alpha |
| `FilterMode` 0 None | `alphaMode: OPAQUE` |
| `FilterMode` 1 Transparent | `alphaMode: MASK`, cutoff 0.75 |
| `FilterMode` 2 Blend | `alphaMode: BLEND` |
| `FilterMode` 3–6 (Additive, AddAlpha, Modulate, Modulate2x) | `alphaMode: BLEND` (approximation) |
| `Shading` TwoSided flag | `doubleSided: true` |

All materials are non-metallic with roughness 1. A layer whose texture could not be resolved is skipped. A material with no usable layer gets a plain untextured fallback.

Each material also carries its Warcraft III data in glTF `extras` so engines can act on it:

```json
{ "warcraft3": { "materialIndex": 0, "layerIndex": 0, "textureId": 1, "coordId": 0,
                 "filterMode": 0, "alpha": 1, "alphaAnimated": false, "replaceableId": 1 } }
```

`replaceableId: 1` marks a team-color layer and `2` a team-glow layer, so a game can recolor those materials per player at runtime instead of using the baked preview color.

`--diagnostic-base-layer` exports only layer 0 of each material, which is useful for isolating UV problems from layer compositing.

### 4. Skeleton and node hierarchy (`BONE`, `HELP`, `ATCH`, `PIVT`, …)

- **Every MDX object node becomes a glTF node with its original name.** That includes bones, helpers, attachment points (e.g. `Origin Ref`, `Weapon Ref`, `Overhead Ref`), particle-emitter and light positions, event objects and collision shapes. Their parent/child hierarchy is preserved. Emitters, lights and the like become empty nodes; their effects are not converted (see [What is not converted](#what-is-not-converted)).
- **Pivots become node translations.** MDX pivot points are model-space positions. Each node's glTF translation is its pivot relative to its parent's pivot, so in the bind pose every node sits at its pivot.
- **A glTF skin (`Armature`) is created from the bones only.** Each bone's inverse bind matrix is the inverse of a translation to its pivot, which is the classic MDX bind pose.

### 5. Geosets → meshes (`GEOS`)

Each geoset becomes one glTF mesh (`geoset_<i>`) on its own node (`mesh_<i>`):

| MDX geoset data | glTF primitive |
|---|---|
| Vertices | `POSITION` |
| Normals | `NORMAL` |
| UV sets (all of them) | `TEXCOORD_0`, `TEXCOORD_1`, … (V is not flipped; war3-model already uses glTF orientation) |
| Faces | 16-bit triangle indices |
| Vertex groups + matrix groups | `JOINTS_0` / `WEIGHTS_0` |
| Material ID | one primitive per material layer, all sharing the same geometry |

**Skinning:** classic MDX has no per-vertex weights. Each vertex belongs to a matrix group, a list of bones that move it equally. The converter writes up to four bones per vertex with equal weights (`1/n`). Vertices with broken group data are bound to the root bone and reported.

Each mesh node records its source geoset in `extras` (`{ "warcraft3": { "geosetIndex": 3 } }`).

### 6. Geoset visibility (`GEOA` alpha)

Warcraft III shows and hides whole geosets per animation by animating their alpha. This drives worker carry props (gold sack, lumber bundle), building construction stages (`Birth`), rubble (`Death`), weapon swaps and decay.

Scaling a mesh node to zero doesn't work here, because glTF ignores the transform of skinned meshes. Visibility is therefore written with standard glTF extensions:

- **`KHR_node_visibility`** gives each geoset node with animated alpha a default `visible` flag. A geoset with a static alpha of 0 is exported as hidden.
- **`KHR_animation_pointer`** adds a `STEP` channel per sequence that animates `/nodes/<i>/extensions/KHR_node_visibility/visible`.

The evaluation follows Warcraft III / war3-model rules:

- Only keys inside the sequence's frame range count.
- Before the first in-range key, that key's value holds; after the last key, the last value holds.
- A sequence with no in-range keys uses the default alpha of 1, so the geoset is visible.
- Alpha above 0.01 counts as visible. Fades switch at the key where alpha crosses that threshold.

**Rest pose:** with no animation applied, each animated geoset shows its state at the first frame of the model's `Stand` sequence (or the first sequence named `Stand…`, else the first sequence). A model placed without playing a clip therefore looks finished: no scaffolding, rubble, glow planes or carried props.

Every geoset that changes visibility in *any* sequence gets a channel in *every* sequence. Switching clips therefore never leaves a geoset in the previous clip's state. A closing key at the end of each sequence keeps the clip length right for clips that only change visibility (e.g. a building's `Stand`).

**Importer support varies.** Viewers that don't understand these extensions simply show every geoset, which was the converter's earlier behavior. Redot/Godot resolves `KHR_animation_pointer` but needs a small `GLTFDocumentExtension` that maps the `KHR_node_visibility` pointer to the node's `visible` property. The music-craft project ships one in `addons/wc3_import/`.

### 7. Animations (`SEQS` + node tracks)

Each MDX sequence becomes one glTF animation with the sequence's name (`Stand`, `Walk`, `Attack - 1`, …):

- For every node, the `Translation`, `Rotation` and `Scaling` tracks are exported as glTF `translation` / `rotation` / `scale` channels.
- Only keys inside the sequence's frame range `[start, end]` are used. MDX frames are milliseconds, so times become `(frame − start) / 1000` seconds.
- Translation keys have the node's local pivot added, because glTF channels replace the node's rest translation instead of adding to it.
- Rotations are normalized; zero-length quaternions are replaced with identity.
- Interpolation: `DontInterp` → `STEP`, `Linear` → `LINEAR`. `Hermite` and `Bezier` → `LINEAR`; their tangents are dropped, so curves are slightly flattened.
- Duplicate keys at the same frame keep the last one.
- Geoset visibility channels from stage 6 are added to the same animation.
- A sequence with no usable channels is omitted.

### 8. Output

The scene contains the root nodes of the hierarchy and all mesh nodes. It is named after the model's `Info.Name`. The GLB embeds all buffers and PNG textures, so each file is self-contained.

The output path mirrors the input path relative to the input directory (`Units/Orc/Peon/Peon.mdx` → `<output>/Units/Orc/Peon/Peon.glb`), with a variant suffix when `--replaceable-variants` is used. Per-model logs (`[Texture]`, `[Material]`, `[Skeleton]`, `[Visibility]`, `[Animation]` and their `Warning` forms) are printed during conversion.

### Conversion summary

#### What is converted

| MDX data | Result in GLB |
|---|---|
| Geometry, normals, all UV sets | Mesh primitives |
| Bones, helpers, attachment points and all other object nodes | Named glTF node hierarchy |
| Pivot points | Node rest translations and inverse bind matrices |
| Matrix-group skinning | Skin with up to 4 equal-weight joints per vertex |
| Sequences with bone translation/rotation/scale tracks | Named glTF animations |
| Geoset alpha (show/hide per sequence) | `KHR_node_visibility` + `KHR_animation_pointer` channels |
| BLP textures | Embedded PNG textures |
| Team color / team glow (replaceable IDs 1, 2) | Preview color for `--team-color-index`, tagged via `extras.warcraft3.replaceableId` |
| Tree replaceable textures (IDs 31, 34) | Default or per-variant GLBs |
| Material layers, filter mode, static alpha, two-sided, UV set, texture wrap | One glTF material per layer |

#### What is approximated

| MDX feature | Approximation |
|---|---|
| Layer stacking / compositing | Geometry drawn once per layer with standard glTF blending |
| Additive, AddAlpha, Modulate, Modulate2x filter modes | Alpha blending |
| Hermite and Bezier interpolation | Linear (tangents dropped) |
| Fading geoset alpha | Binary visibility switched at keys (threshold 0.01) |
| Animated material `TextureID` | First key only |

#### What is not converted

| MDX feature | Notes |
|---|---|
| Particle emitters (`PRE2`, `PREM`), ribbon emitters (`RIBB`) | Fire, smoke, dust, trails. Only their positions survive as empty nodes; recreate the effects in your engine. |
| Lights, cameras, event objects (sounds, footprints, spawned models), collision shapes | Positions survive as empty nodes only. |
| Global sequences (`GLBS`) | Tracks driven by a global sequence (e.g. ambient glows, water) are skipped. |
| Animated material alpha / layer animation | Exported as static alpha 1; the track is reported in the log and flagged in `extras`. |
| Texture animations (`TXAN`) | Static UVs. |
| Geoset color (`GEOA` color) | Ignored. |
| Node inheritance flags (`DontInherit` translation/rotation/scale) and billboarding | Standard glTF parent inheritance is used; a warning is logged. |
| Sequence metadata | Non-looping flag, rarity, move speed and extents are not exported. Set loop modes in your engine. |
| Reforged / HD data | `SkinWeights`, `BPOS` bind poses, normal/ORM/emissive maps, and `.dds`/`.tif`/`.tga` textures are not decoded. |
| Text `.mdl` models | Not discovered; convert to `.mdx` first. |

## Recommended Workflow

A typical workflow is:

1. Locate the Warcraft III installation directory.
2. Run `scan_mpqs.py` to extract models, textures, and audio.
3. Include audio if unit sounds, dialogue, or music are needed.
4. Allow the scanner to process campaign mission maps.
5. Use the extraction root as the input directory for the converter.
6. Run `convert-models.ts`.
7. Enable `--replaceable-variants` if separate GLBs for registered replaceable texture variants are needed.
8. Inspect the resulting GLB files in Blender or another glTF-compatible application.

### Complete example

The following commands demonstrate a complete extraction and conversion workflow on Linux.

**Step 1: Extract Warcraft III assets**

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts" \
  --include-audio \
  --verbose
```

**Step 2: Convert extracted MDX models to GLB**

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --output "./wc3_glb" \
  --texture-root "./wc3_extracts/extracted"
```

**Step 3: Optionally generate replaceable texture variants**

```bash
npx tsx src/convert-models.ts \
  "./wc3_extracts/extracted" \
  --output "./wc3_glb_all_variants" \
  --texture-root "./wc3_extracts/extracted" \
  --replaceable-variants
```

**Step 4: Inspect the output**

```bash
ls "./wc3_glb"
```

Open the resulting GLB files in Blender or another compatible viewer.

## Output Files and Reports

A typical extraction and conversion workflow produces:

| Output | Description |
|---|---|
| `extracted/` | Extracted models, textures, and optionally audio. |
| `mpq_extraction_manifest.json` | Archive and extracted-file metadata, hashes, counts, and errors. |
| `converted-glb/` or a custom output directory | Converted GLB models. |
| `conversion_report.txt` | Model conversion results and diagnostics. |

When `--replaceable-variants` is enabled, multiple GLB files may be generated from a single source MDX model.

The actual output directory names depend on the paths supplied when running the scripts.

## Troubleshooting

### `mpqcli` not found

Verify that `mpqcli` is installed and available:

```bash
which mpqcli
mpqcli --help
```

If necessary, specify its full path:

```bash
python src/scan_mpqs.py \
  "/path/to/Warcraft-III" \
  "./wc3_extracts" \
  --mpqcli /path/to/mpqcli
```

### No assets extracted

- Verify that the input directory contains supported archive files.
- Check that the archive is readable by `mpqcli`.
- Review the extraction manifest for archive errors or missing entries.
- Remember that the default filter only selects the supported model and texture formats. Use `--include-audio` for audio or `--include-all` for every archive entry.

### Existing output directories are skipped

Use `--overwrite` if you intend to extract into existing output directories.

### Campaign maps are missing

Check the verbose output for campaign-map scanning messages. Review the manifest to identify maps that failed to extract or could not be opened.

### Models have missing textures

- Verify that the referenced BLP files were extracted.
- Preserve the extracted directory structure.
- Check the texture search root supplied to `convert-models.ts`.
- Review the conversion report for texture-resolution diagnostics.
- For models using replaceable texture IDs, check whether the relevant ID and texture variants are registered.

### Replaceable texture variants are not generated

- Confirm that `--replaceable-variants` was supplied.
- Check that the model uses a replaceable texture ID supported by the registry.
- Verify that the corresponding texture files are present under the texture search root.
- Review the conversion output for variant-resolution messages.

Models using unsupported replaceable texture IDs will not receive expanded variants from the registry.

### Conversion errors

- Verify that Node.js and the project dependencies are installed.
- Confirm that the input directory contains MDX files.
- Review `conversion_report.txt` for details about failed conversions.

## Notes and Limitations

- Extraction relies on `mpqcli` for archive listing and extraction.
- The scanner does not modify the original MPQ, campaign, or map archives.
- Audio extraction copies audio files; it does not convert or identify their contents.
- Custom maps may use numbered filenames such as `File00000161.mdx` or `File00000781.mp3`. These names are preserved as stored in the archive.
- Some archives may contain protected or unusual content that cannot be extracted successfully.
- Extracting an asset does not guarantee that every model dependency or texture reference will be resolved during GLB conversion.
- Replaceable texture expansion is limited to the IDs and variants currently registered in the converter.
- Replaceable texture variants are exported as separate GLB files. Each variant is converted independently.
- Particle effects, global sequences, material animation and Reforged HD data are not converted. See [How the MDX → GLB Conversion Works](#how-the-mdx--glb-conversion-works) for the full list.

---

## License and Usage

Use extracted Warcraft III assets in accordance with the applicable game, modding, and asset-distribution permissions. This project provides tools for extracting and converting files; it does not grant ownership or redistribution rights to the extracted assets.