import exifr from 'exifr';

// exifr handles TIFF data but does not unwrap WebP's RIFF container.
function webpExif(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250) {
    throw new Error('Invalid WebP header');
  }
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size;
    if (end > view.byteLength) throw new Error('Incomplete WebP chunk');
    if (view.getUint32(offset) === 0x45584946) {
      // Some encoders prefix the TIFF data with "Exif" and two null bytes.
      const prefix = size >= 6 && view.getUint32(start) === 0x45786966 && view.getUint16(start + 4) === 0;
      return buffer.slice(start + (prefix ? 6 : 0), end);
    }
    offset = end + (size % 2);
  }
  return null;
}

export async function photoLocation(file) {
  const buffer = await file.arrayBuffer();
  const metadata = file.type === 'image/webp' ? webpExif(buffer) : buffer;
  if (!metadata) return null;
  const coordinates = await exifr.gps(metadata);
  if (!coordinates) return null;
  const { latitude, longitude } = coordinates;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 85 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return [longitude, latitude];
}
