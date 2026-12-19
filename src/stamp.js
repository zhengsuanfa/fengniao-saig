// 红线：任何进入方案的效果图都必须在像素里带“效果图 · 示意”，
// 不能只靠页面上的 CSS 角标。外部导入的成图在进入项目前先烧录标注。
export const STAMP_TEXT = "效果图 · 示意";

export function stampLayout(width) {
  const margin = Math.max(4, Math.round(width * 0.018));
  const size = Math.max(14, Math.round(width * 0.026));
  return { margin, size, padX: Math.round(size * 0.7), padY: Math.round(size * 0.45) };
}

export async function stampDraft(dataUrl, { maxWidth = 2400, quality = 0.92 } = {}) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const width = Math.min(maxWidth, img.naturalWidth);
  const height = Math.round((img.naturalHeight * width) / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, width, height);
  g.drawImage(img, 0, 0, width, height);
  const { margin, size, padX, padY } = stampLayout(width);
  g.font = `600 ${size}px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",sans-serif`;
  const boxW = Math.ceil(g.measureText(STAMP_TEXT).width + padX * 2);
  const boxH = size + padY * 2;
  g.fillStyle = "rgba(15, 23, 42, 0.74)";
  g.beginPath();
  if (g.roundRect) g.roundRect(margin, margin, boxW, boxH, Math.round(size * 0.3));
  else g.rect(margin, margin, boxW, boxH);
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(STAMP_TEXT, margin + padX, margin + boxH / 2 + 1);
  return canvas.toDataURL("image/jpeg", quality);
}
