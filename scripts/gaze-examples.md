# Source of the interactive gaze examples

The 18.5-second gaze replay contains two real 10 Hz red-bag recordings. Both display modes use the same 185 frames. The time labels in the player and frame buttons count from the beginning of the combined replay.

| Player time | Recording under `dataset/data/` | Source frames (inclusive, zero-indexed) |
| --- | --- | --- |
| 0.0 to 10.0 s | `260415_red_bag_obs_02_03`, green platform cart | 300–399 |
| 10.0 to 13.3 s | `260415_red_bag_obs_03_03`, traffic cone | 84–116 |
| 13.3 to 18.5 s | Same traffic-cone recording | 128–179 |

The green-cart excerpt covers 3.05 m of measured travel and 37 distinct selected patches. The cone excerpts restore the original project's cone pass and return to the bag. Its former replay contained source frames 40–179. The parked Warthog and its wheel are visible in the opening and briefly at the left edge later. Frame-by-frame review, including the edge of the image, led to removing frames 40–83 and 117–127. The final small wheel at the right edge belongs to a rolling office chair visible in the subsequent source frames.

| Player time | Scene | Source time | Source frame | Original camera JPEG | Selected patch (column, row) |
| --- | --- | --- | ---: | --- | --- |
| 0.0 s | Find the bag behind the cart | 30.0 s | 300 | `002698.jpg` | (9, 3) |
| 2.0 s | Near edge of the cart | 32.0 s | 320 | `002718.jpg` | (14, 6) |
| 9.8 s | Bag after passing the cart | 39.8 s | 398 | `002796.jpg` | (8, 3) |
| 11.2 s | Look at the cone | 9.6 s | 96 | `001804.jpg` | (10, 4) |
| 17.7 s | Return to the bag | 17.2 s | 172 | `001880.jpg` | (14, 4) |

The five interactive WebPs preserve the decoded source pixels exactly. Source frames and patch indices start at zero. The poster in each mode shows the green cart at frame 300.

## Gaze weights and model outputs

The centers come from adding 3 to each of the `crop_gx` and `crop_gy` columns in each recording's `evaluation/open_loop/<recording>/BCRL_6400_5_seed42/per_frame.csv`. A 112 × 112 history crop within the 20 × 15 patch grid permits 14 × 9 centers. A Gaussian with σ = 2 patches supplies the current map. The smoothed map combines 70% of the previous map and 30% of the new Gaussian. Each recording's history runs from its own source frame zero, including frames omitted from the edited replay.

`patch-gaze.mp4` assigns each 16 × 16 source patch its smoothed weight, with a white square at the selected patch. `recorded-gaze.mp4` interpolates the same weights between patch centers, marks the selection with a ring, and draws an amber contour at 0.17. Both renderings blend a desaturated surround with the original colors using `min(1, 1.8 × weight)`. The smooth replay preserves the green-cart bitstream and renders the two cone excerpts from the camera JPEGs and recorded policy actions.

All inferences use `trained_bcrl/red_bag/dinov3_vitb16_bcrl/BCRL_6400_5_seed42/checkpoint_final.pt`. For each inspection frame, `scenes.js` records the camera source, center, previous center, and previous and current gaze weights. `paths.js` contains the 20 predicted waypoints for each of the 126 allowable gaze centers, with the camera and earlier history fixed. The recorded prediction comes from open-loop evaluation, and the expert path comes from local odometry. Coordinates are forward and left in metres.

`model-maps.js` contains frozen DINOv3 ViT-B/16 patch embeddings projected to RGB, plus measured final-layer post-prior cross-attention averaged over four heads and 20 trajectory queries for all 630 gaze alternatives. The PCA basis and 2nd-to-98th percentile color scales are fixed **within each recording**. Each was fitted to its three original inspection frames before editing. The gaze and attention displays use the same fixed square-root scales across both recordings and both weighting modes, with upper bounds of 1 and 0.20 respectively.

**With history** is the robot setting. Each pointer position replaces the current gaze once, keeping the earlier smoothed map fixed. **Current only** is a diagnostic. The same checkpoint receives the Gaussian at each position with no earlier weights. In the research workspace, run `env/vision_nav/bin/python evaluation/project_page_trials/export_current_gaze.py` to reproduce `current-gaze.js` on CUDA. The exporter checks the history condition against the existing data and saves paths and attention for the 630 diagnostic inputs.

In each mode both paths come from the same sweep, using the policy center as the reference. The endpoint distance measures sensitivity on a single frozen frame. The 126 centers include positions outside the policy’s one-step action set. At 11.2 s, moving from (10, 4) to (10, 8) separates predicted endpoints by 2.64 cm with history and 6.62 cm with current gaze alone. The dot always refers to the preceding recorded center when distinct. Only recorded transitions have a connecting line.

`token-film.js` stores the same per-frame DINO projections, selected centers, smoothed weights, and measured attention as the two source exports. Its segments map player frame indices back to source frame indices at each cut. All four data streams are sliced and joined exactly, including the measured weights at the first frame after each cut. At each inspection timestamp, PCA colors match the replay exactly and attention agrees within 0.00015 per patch.

In the research workspace, run `env/vision_nav/bin/python evaluation/project_page_trials/assemble_gaze_replays.py <output-directory>` to rebuild the combined assets from the green-cart export in `41a8d50` and original cone export in `57d8a30`. The training-loop illustration uses the same original cone image, `redbag-096.webp`.
