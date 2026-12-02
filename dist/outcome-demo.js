(() => {
  const demo = document.getElementById('outcome-demo');
  const video = demo.querySelector('video');
  const paths = [...demo.querySelectorAll('.outcome-trace')];
  const dots = demo.querySelectorAll('.outcome-dot');
  function showPositions(time) {
    const frame = Math.floor(time * 10 + 0.0001);
    paths.forEach((path, index) => {
      const point = path.points.getItem(Math.min(frame, path.points.numberOfItems - 1));
      dots[index].setAttribute('cx', point.x);
      dots[index].setAttribute('cy', point.y);
    });
  }
  ['play', 'seeked', 'ended'].forEach(event =>
    video.addEventListener(event, () => showPositions(video.currentTime))
  );
  if (video.requestVideoFrameCallback) {
    const drawFrame = (_, frame) => {
      showPositions(frame.mediaTime);
      video.requestVideoFrameCallback(drawFrame);
    };
    video.addEventListener('play', () => video.requestVideoFrameCallback(drawFrame), {once: true});
  } else {
    video.addEventListener('timeupdate', () => showPositions(video.currentTime));
  }
})();
