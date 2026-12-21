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

## Interactive history

The replay displays the recorded inputs and attention. Each timestamp starts a separate exploration on a **frozen frame**. The solid path always uses the policy center from the original single-step sweep. The first user selection replaces that decision using the preceding recorded map. After that, the browser samples the last chosen patch every 100 ms. It updates the entire grid with `E = 0.7 E + 0.3 H` once per sample. Rapid pointer movements are coalesced, and a tap stays in effect until the next selection. Changing the overlay or display style never advances history. The orange dot shows the previous distinct choice during interaction. The replay draws a connecting segment only for a recorded movement.

The first choice uses the precomputed paths and attention described above. At 11.2 s a direct selection at (10, 8) moves the predicted endpoint 2.64 cm from the reference (10, 4). Holding there for five samples gives about 5.1 cm. At 40 identical selections the old map contributes less than 0.000064%, so the interface displays the measured steady-state output from `current-gaze.js` and stops the timer. The accumulated map is retained for the next movement. Restore gaze, changing frames and replaying all cancel the current interaction.

Intermediate paths and final-layer attention are **estimates**. Each frame has a small response function fitted to outputs from the frozen navigator on sampled histories, including drags, jumps and fixations. It takes the 300 smoothed weights, predicts the 20 two-dimensional waypoints and estimates a visual factor for each patch. The browser multiplies those factors by the normalized gaze map and normalizes the final attention. It does not average previously predicted paths or run the original checkpoint. The separate functions in `live-responses.js` are specific to these five images.

The deployed functions were compared with CUDA mixed-precision outputs on 39,076 distinct held-out maps excluding exact duplicates of fitting inputs. The mean endpoint discrepancy was 0.74 mm, the 95th percentile was 2.12 mm and the maximum was 22.37 mm. The average total variation distance between attention distributions was 0.00138. These numbers describe the approximation on sampled inputs, not navigation accuracy. Use the original navigator for research measurements.

To regenerate in the research workspace, run `env/vision_nav/bin/python` on the scripts in `evaluation/project_page_trials`. Run `export_current_gaze.py` for the limiting single Gaussian, then `sample_gaze_history.py` and `fit_gaze_response.py` for the response data. The latter two exchange predictions through the local temporary directory. `dynamic_reference.py` generates separate, short CPU and GPU reference sequences for checking repeated moves and returns.

## Recorded playback

`token-film.js` stores the same per-frame DINO projections, selected centers, smoothed weights, and measured attention as the two source exports. Its segments map player frame indices back to source frame indices at each cut. All four data streams are sliced and joined exactly, including the measured weights at the first frame after each cut. At each inspection timestamp, PCA colors match the replay exactly and attention agrees within 0.00015 per patch.

In the research workspace, run `env/vision_nav/bin/python evaluation/project_page_trials/assemble_gaze_replays.py <output-directory>` to rebuild the combined assets from the green-cart export in `41a8d50` and original cone export in `57d8a30`. The training-loop illustration uses the same original cone image, `redbag-096.webp`.
