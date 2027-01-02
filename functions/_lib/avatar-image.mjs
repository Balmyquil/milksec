import decodeJpeg from "@jsquash/jpeg/decode";
import decodePng from "@jsquash/png/decode";
import decodeWebp from "@jsquash/webp/decode";
import decodeGif from "@jsquash/gif/decode";
import decodeAvif from "@jsquash/avif/decode";
import encodeWebp from "@jsquash/webp/encode";

const AVATAR_SIZE = 256;
const MAX_DECODE_PIXELS = 40_000_000;

const DECODERS = {
  "image/jpeg": decodeJpeg,
  "image/png": decodePng,
  "image/webp": decodeWebp,
  "image/gif": decodeGif,
  "image/avif": decodeAvif,
};

function cropCenterSquare(image) {
  const width = Number(image.width);
  const height = Number(image.height);
  const data = image.data;
  const side = Math.min(width, height);
  if (side === width && side === height) {
    return { data: new Uint8ClampedArray(data), width: side, height: side };
  }
  const offsetX = Math.floor((width - side) / 2);
  const offsetY = Math.floor((height - side) / 2);
  const output = new Uint8ClampedArray(side * side * 4);
  const rowBytes = side * 4;
  for (let y = 0; y < side; y += 1) {
    const sourceStart = ((offsetY + y) * width + offsetX) * 4;
    output.set(data.subarray(sourceStart, sourceStart + rowBytes), y * rowBytes);
  }
  return { data: output, width: side, height: side };
}

function resizeBilinear(image, size) {
  const width = image.width;
  const height = image.height;
  const data = image.data;
  if (width === size && height === size) {
    return { data: new Uint8ClampedArray(data), width: size, height: size };
  }
  const output = new Uint8ClampedArray(size * size * 4);
  const scaleX = width / size;
  const scaleY = height / size;
  for (let y = 0; y < size; y += 1) {
    const sourceY = Math.max(0, (y + 0.5) * scaleY - 0.5);
    const y0 = Math.min(height - 1, Math.floor(sourceY));
    const y1 = Math.min(height - 1, y0 + 1);
    const weightY = sourceY - Math.floor(sourceY);
    for (let x = 0; x < size; x += 1) {
      const sourceX = Math.max(0, (x + 0.5) * scaleX - 0.5);
      const x0 = Math.min(width - 1, Math.floor(sourceX));
      const x1 = Math.min(width - 1, x0 + 1);
      const weightX = sourceX - Math.floor(sourceX);
      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;
      const target = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const top = data[i00 + channel] * (1 - weightX) + data[i10 + channel] * weightX;
        const bottom = data[i01 + channel] * (1 - weightX) + data[i11 + channel] * weightX;
        output[target + channel] = Math.round(top * (1 - weightY) + bottom * weightY);
      }
    }
  }
  return { data: output, width: size, height: size };
}

export async function compressAvatarImage(bytes, contentType) {
  const decoder = DECODERS[contentType];
  if (!decoder) throw new Error("不支持的头像图片类型");
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  );
  const decoded = await decoder(arrayBuffer);
  if (!decoded || !decoded.width || !decoded.height || !decoded.data) {
    throw new Error("图片解码失败");
  }
  if (decoded.width * decoded.height > MAX_DECODE_PIXELS) {
    throw new Error("图片尺寸过大");
  }
  const square = cropCenterSquare(decoded);
  const resized = resizeBilinear(square, AVATAR_SIZE);
  const encoded = await encodeWebp(resized, {
    quality: 82,
    method: 4,
    alpha_quality: 100,
  });
  return {
    bytes: new Uint8Array(encoded),
    contentType: "image/webp",
    extension: "webp",
  };
}
