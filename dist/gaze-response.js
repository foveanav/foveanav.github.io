// A frame-specific approximation fitted to sampled navigator outputs.
// The input is the full 20×15 EMA, so different histories can end at the same cursor position.
function gazeResponseFor(frame) {
  const { layers, offset, scale } = window.FOVEANAV_RESPONSES[frame];
  const stages = layers.map(([[unit, encoded], bias]) => {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const weights = Float32Array.from(new Int16Array(bytes.buffer), q => q * unit);
    return { weights, bias, out: new Float32Array(bias.length) };
  });
  return prior => {
    let input = prior.map(w => Math.log(w + .0002) * .35 + 1.4);
    for (const { weights, bias, out } of stages) {
      let k = 0;
      for (let i = 0; i < out.length; i++) {
        let sum = bias[i];
        for (let j = 0; j < input.length; j++) sum += weights[k++] * input[j];
        out[i] = out.length === offset.length ? sum * scale[i] + offset[i] : sum / (1 + Math.exp(-sum));
      }
      input = out;
    }
    const path = Array.from({length: 20}, (_, i) => [input[2*i], input[2*i+1]]);
    // The remaining outputs estimate the visual factor in the mean attention.
    const mass = prior.reduce((a, b) => a + b);
    const attention = prior.map((w, i) => Math.max(w / mass, 1e-8) * Math.exp(input[40+i]));
    const total = attention.reduce((a, b) => a + b);
    return {path, attention: attention.map(v => v / total)};
  };
}
