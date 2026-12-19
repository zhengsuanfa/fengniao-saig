// Normalized image coordinates. Only these two unmodified demo scenes use fixed views.
// The PRISM entrance and photo wall are separate approved demo renderings.
export const demoViews = {
  A: {
    A: [0, 0, 1, 1],
    B: [0.289, 0.428, 0.726, 0.638],
    S: [0.009, 0.644, 0.99, 0.904],
  },
  B: {
    A: [0.218, 0.34, 0.794, 0.753],
    B: [0.542, 0.422, 0.786, 0.704],
    C: [0.019, 0.552, 0.197, 0.738],
    D: [0.787, 0.554, 0.963, 0.756],
    S: [0.037, 0.71, 0.959, 0.962],
  },
};

export function sceneViews(project, layout, { demo, size } = {}) {
  if (
    demo &&
    demo === project.key &&
    !project.custom &&
    !project.photo &&
    !project.base
  )
    return demoViews[demo] || {};
  const { cx, bottom, span } = project.calibration || {};
  const [width, height] = size || [];
  if (
    ![cx, bottom, span, width, height].every(
      (v) => Number.isFinite(v) && v > 0,
    ) ||
    bottom >= height ||
    cx >= width ||
    span > width
  )
    return {};
  const top = (project.site?.camera?.[3] / 1000) * height;
  if (project.site?.height && !Number.isFinite(top)) return {};
  // Same camera and metre-to-pixel conversion as the locked scene renderer.
  const { point } = venueProjection(project, { cx, span, bottom, top });
  const [stage, screen] = layout.zones;
  function corners(z, floor = 0) {
    return [z.x, z.x + z.w].flatMap((x) =>
      [z.y, z.y + z.d].flatMap((y) => [
        point(x, y, floor),
        point(x, y, floor + z.h),
      ]),
    );
  }
  function frame(points, paddingX, paddingY) {
    if (!points.length) return null;
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const x = Math.min(...xs),
      y = Math.min(...ys);
    const w = Math.max(...xs) - x,
      h = Math.max(...ys) - y;
    if (
      Math.min(width, x + w) - Math.max(0, x) < 32 ||
      Math.min(height, y + h) - Math.max(0, y) < 32
    )
      return null;
    return [
      (x - w * paddingX) / width,
      (y - h * paddingY) / height,
      (x + w * (1 + paddingX)) / width,
      (y + h * (1 + paddingY)) / height,
    ].map((v) => Math.max(0, Math.min(1, v)));
  }
  const panel = corners(screen, stage.h);
  const chairs = layout.chairs.flatMap(([x, y]) => [
    point(x - 0.25, y + 0.22, 0.8),
    point(x + 0.25, y + 0.22, 0),
  ]);
  // Only the stage, artwork and seating have actual visual detail. Generic
  // blocks in the projection do not qualify as designs for other points.
  return {
    A: frame([...corners(stage), ...panel], 0.22, 0.36),
    B: frame(panel, 0.025, 0.055),
    S: frame(chairs, 0.01, 0.06),
  };
}

export function venueProjection(p, { cx, span, bottom, top }) {
  const sx = span / p.w;
  const sy = p.site?.height
    ? Math.min(sx * 1.35, Math.max(sx * 0.65, (bottom - top) / p.site.height))
    : sx;
  const eye = 1.62,
    distance = p.d * 1.035;
  const zoom = (y) => distance / Math.max(0.3, distance - y);
  const fix = (n) => Number(n.toFixed(2));
  const point = (x, y, z = 0) => [
    fix(cx + (x - p.w / 2) * sx * zoom(y)),
    fix(bottom + sy * ((eye - z) * zoom(y) - eye)),
  ];
  return { sx, sy, zoom, point };
}
