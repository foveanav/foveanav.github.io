# Source of the interactive gaze examples

The two replays show frames 300–399 of the 10 Hz red-bag recording `260415_red_bag_obs_02_03`. They run for 10 seconds at the original camera rate. The time labels on the frame buttons count from the start of this excerpt. The robot travels 3.05 m according to the synchronized odometry. The logged gaze visits 37 distinct patches as the robot passes the green platform cart.

| Clip time | Recording time | Frame index | Camera JPEG | Selected patch (column, row, zero-indexed) |
| --- | --- | ---: | --- | --- |
| 0.0 s | 30.0 s | 300 | `002698.jpg` | (9, 3), red bag behind the cart |
| 2.0 s | 32.0 s | 320 | `002718.jpg` | (14, 6), edge of the cart |
| 9.8 s | 39.8 s | 398 | `002796.jpg` | (8, 3), red bag after passing the cart |

The source JPEGs are under `dataset/data/260415_red_bag_obs_02_03/images` in the research workspace. The three interactive WebPs preserve their decoded pixels exactly. The replay uses the same footage and gaze centers as the snapshots. Each video poster shows frame 300.

## Gaze weights and patch videos

The zero-indexed centers come from adding 3 to each of the `crop_gx` and `crop_gy` columns in `evaluation/open_loop/260415_red_bag_obs_02_03/BCRL_6400_5_seed42/per_frame.csv`. A 112 × 112 history crop within the 20 × 15 patch grid permits 14 × 9 centers. A Gaussian with σ = 2 patches supplies the current map. The smoothed map combines 70% of the previous map and 30% of the new Gaussian. Replaying every logged action from sequence frame zero preserves the gaze history at the start of the excerpt.

`patch-gaze.mp4` assigns each 16 × 16 source patch its smoothed weight. The white square shows the selected patch. `recorded-gaze.mp4` interpolates those same weights between patch centers and marks the selection with a ring. An amber contour follows a weight of 0.17. The two renderings blend a desaturated background with the source colors using a mixing weight of `min(1, 1.8 × weight)`. Changing the display mode preserves the current playback time.

## Measured model outputs

All inferences use `trained_bcrl/red_bag/dinov3_vitb16_bcrl/BCRL_6400_5_seed42/checkpoint_final.pt`. For each inspection frame, `scenes.js` records the camera source, center, previous center, and previous and current gaze weights. `paths.js` contains 20 predicted waypoints for each of the 126 allowable gaze centers. The camera and earlier gaze history stay fixed. The recorded path comes from the open-loop archive, and the expert path comes from local odometry. Path coordinates are forward and left in metres.

`model-maps.js` contains frozen DINOv3 ViT-B/16 patch embeddings projected to RGB. The same three-component PCA and 2nd-to-98th-percentile RGB scale apply to all images, fitted on the 900 embeddings from the three inspection frames. Each of the 378 current-gaze alternatives also has a measured final-layer, post-prior navigator cross-attention map, averaged over four heads and 20 trajectory queries. The maps use row-major uint16 Little Endian probabilities divided by 65,535. The fixed square-root display scales have upper bounds of 1 for gaze weight and 0.14 for attention.

`token-film.js` stores the same quantities for each of the 100 replay frames, using the logged gaze centers. At all three inspection frames, the encoded PCA colors agree exactly with the replay and the maximum attention difference between replay and batched inference is below 0.00015 per patch. Recomputed path coordinates differ from the archived predictions by at most 0.00123 m across the replay and 0.00049 m at the three inspection frames.

In the local research workspace, `evaluation/project_page_trials/export_patch_views.py` regenerates the still images and model outputs. `render_patch_replay.py` in the same directory regenerates both videos and posters. Both scripts take the destination directory as their only argument. The separate training-loop illustration retains its original cone image, `redbag-096.webp`, from frame 96 of `260415_red_bag_obs_03_03`.
