# Source of the interactive gaze examples

The three images come from one 10 Hz red-bag recording, `260415_red_bag_obs_03_03`. The timestamps count from the start of this sequence. The WebPs preserve the decoded pixels of the 320 × 240 camera JPEGs.

| Time | Frame index | Camera JPEG | Selected patch (column, row) |
| --- | ---: | --- | --- |
| 4.7 s | 47 | `001755.jpg` | (14, 3) |
| 9.6 s | 96 | `001804.jpg` | (10, 4) |
| 17.2 s | 172 | `001880.jpg` | (14, 4) |

The selected locations come from the `crop_gx` and `crop_gy` columns of `evaluation/open_loop/260415_red_bag_obs_03_03/BCRL_6400_5_seed42/per_frame.csv`. Three added to each column gives the zero-indexed patch center. The robot image has 20 × 15 patches. Keeping its 112 × 112 history crop inside the image permits 14 × 9 gaze centers.

`scenes.js` contains the selected gaze and both the previous and current gaze weights. Replaying every logged gaze from frame zero resets the previous map at the sequence start. Each new Gaussian has σ = 2 patches. The navigation model combines 70% of the previous map and 30% of the new Gaussian. The maps are flattened row by row, before attention normalization.

`recorded-gaze.mp4` plays sequence frames 40–179 (camera JPEGs `001748.jpg`–`001887.jpg`) continuously at their original 10 Hz. The white ring marks the selected patch center in the camera image. The image carries the smoothed Gaussian gaze prior replayed from frame zero. Bilinear interpolation between patch centers gives the displayed field. Each pixel blends from a softened, desaturated camera view to its original color with a mixing weight of `min(1, 1.8 × prior)`. The amber contour follows a fixed prior of 0.17. These display settings emphasize the gaze prior; the network receives the ordinary camera image. The three highlighted frames match the model's exported EMA maps within 0.000001 per patch. The 14-second silent clip begins at sequence time 4.0 s. Its poster is the first frame.

`paths.js` contains 20 predicted waypoints for each of the 126 gaze centers per image. The predictions use `BCRL_6400_5_seed42/checkpoint_final.pt` from `trained_bcrl/red_bag/dinov3_vitb16_bcrl`. Each evaluation holds the camera frame and gaze history fixed, moves the current gaze, and runs the navigation model. The interface makes all 126 valid centers available. The policy's one-step movement options depend on its previous location. Path coordinates are forward and left in metres. Expert waypoints come from the recording's local odometry. At the logged gaze, the recomputed waypoints agree with the archived open-loop `predictions.npz` to within 0.0005 m per coordinate.
