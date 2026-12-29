// Add confirmed public metadata here. Empty fields remain hidden on the page.
window.FOVEANAV = {
  authors: [
    { name: "Seongjun Bae" },
    { name: "Junyoung Kim", url: "https://kjyoung.github.io/Homepage/" },
    { name: "Seongil Hong", url: "https://scholar.google.com/citations?hl=en&user=7z5V0LgAAAAJ&view_op=list_works&sortby=pubdate" },
    { name: "Jungill Kang", url: "https://jgkang1210.github.io/" }
  ],
  affiliations: [], // Example: "Department, University"
  links: { arxiv: "", code: "" },
  citation: `@misc{bae2026learningtaskrelevantgazerobust,\n  title={Learning Task-Relevant Gaze for Robust Visual Navigation},\n  author={Seongjun Bae and Junyoung Kim and Seongil Hong and Jungill Kang},\n  year={2026},\n  eprint={2612.42457},\n  archivePrefix={arXiv},\n  primaryClass={cs.RO},\n  url={https://arxiv.org/abs/2612.42457}\n}`,
  tasks: [
    { id: "redbag", title: "Red-Bag Following", short: "Red bag", setting: "OOD", condition: "red distractors", description: "Follow the red bag despite red distractors.", n: 30, ours: 90, bc: 20, idResult: [10, 100, 100] },
    { id: "obstacle", title: "Obstacle Avoidance", short: "Obstacles", setting: "OOD", condition: "unseen obstacles", description: "Navigate unseen obstacles and changed placements.", n: 10, ours: 90, bc: 0, idResult: [10, 80, 80] },
    { id: "sign", title: "Sign-Guided Navigation", short: "Signs", setting: "OOD", condition: "changed signs and backgrounds", description: "Follow arrow cues across changed signs and backgrounds.", n: 55, ours: 96, bc: 38, idResult: [10, 100, 100] },
    { id: "screen", title: "Screen-Cue Navigation", short: "Screen cues", setting: "ID", condition: "screen instructions", description: "Match the screen instruction to the correct box.", n: 280, ours: 81.8, bc: 31.4 },
    { id: "forest", title: "Forest Following", short: "Forest", setting: "OOD", condition: "human distractor", description: "Follow the original person despite a closer distractor.", n: 10, ours: 100, bc: 0, idResult: [10, 100, 100] }
  ]
};
