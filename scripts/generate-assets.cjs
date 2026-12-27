const fs = require("node:fs");
const path = require("node:path");
const { PNG } = require("pngjs");

function render(file, size, mode, scale = 1) {
  const alpha = mode === "adaptive";
  const img = new PNG({ width: size, height: size });
  const unit = (size * scale) / 100;
  const blend = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size,
        v = (y + 0.5) / size;
      const t = 0.42 * u + 0.58 * v;
      const dark = mode === "dark",
        tint = mode === "tinted";
      let rgb = dark
        ? blend([30, 39, 69], [8, 12, 26], t)
        : tint
          ? [0, 0, 0]
          : blend([98, 132, 255], [18, 52, 210], t);
      if (alpha) rgb = [255, 255, 255];
      let opacity = alpha ? 0 : 255;
      for (let k = 0; k < 3; k++) {
        const cy = ((v - 0.5) * size) / unit;
        const cx = ((u - 0.5) * size) / unit + 0.225 * cy - 18.75 * (k - 1);
        const bottom = 22;
        const top = [5, -9, -22][k];
        const dist = Math.hypot(cx, cy - Math.min(bottom, Math.max(top, cy)));
        const a = Math.min(1, Math.max(0, (6.2 - dist) * unit + 0.5));
        if (!a) continue;
        const strength = 0.66 + 0.17 * k;
        const ink = dark
          ? blend([41, 79, 237], [171, 213, 255], Math.min(1, 1.3 - v) * strength)
          : [255, 255, 255];
        if (alpha) opacity = Math.round(255 * a * strength);
        else rgb = blend(rgb, ink, a * (dark ? 1 : strength));
      }
      img.data.set([...rgb.map(Math.round), opacity], 4 * (y * size + x));
    }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(img, { colorType: alpha ? 6 : 2, inputColorType: 6 }));
}

render("assets/icon.png", 1024, "light");
render("assets/icon-dark.png", 1024, "dark");
render("assets/icon-tinted.png", 1024, "tinted");
render("assets/adaptive-icon.png", 1024, "adaptive", 0.86);
render("assets/splash.png", 1024, "adaptive", 0.4);
for (const size of [180, 192, 512]) render(`public/icons/app-${size}.png`, size, "light");
