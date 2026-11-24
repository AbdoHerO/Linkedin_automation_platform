export type CvPhotoMime = "image/jpeg" | "image/png";

/** JPEG or PNG, recognised by their first bytes (the declared type and the file name are not trusted). */
export function detectImageMime(bytes: Uint8Array): CvPhotoMime | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  return null;
}
