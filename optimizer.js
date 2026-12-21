const epsilon = 1e-6;

export function optimizeWalk(matrix, places, limit) {
  const finish = places.length + 1;
  const path = [0];
  let best = null;

  function search(current, visited, walking, sightseeing, score) {
    const toFinish = matrix[current][finish];
    if (toFinish !== null) {
      const total = walking + toFinish + sightseeing;
      if (total <= limit + epsilon && (!best || score > best.score || (score === best.score && total < best.total - epsilon))) {
        best = { order: [...path, finish], score, walking: walking + toFinish, sightseeing, total };
      }
    }
    places.forEach((place, index) => {
      const next = index + 1;
      const bit = 1 << index;
      const step = matrix[current][next];
      if ((visited & bit) || step === null || walking + step + sightseeing + place.visitSeconds > limit + epsilon) return;
      path.push(next);
      search(next, visited | bit, walking + step, sightseeing + place.visitSeconds, score + place.score);
      path.pop();
    });
  }

  search(0, 0, 0, 0, 0);
  return best;
}
