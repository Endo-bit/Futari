/* A photo on a diary page (build 65+).

   Picked from the photo library (the system picker needs no permission), then
   shrunk on the phone to at most 640 px on the long side and saved as a JPEG
   of roughly 50 KB. It travels to the server as base64 and lives in Firestore
   next to the page, so it costs no file storage. The server's hard limit is
   280,000 base64 characters; if a photo still comes out bigger it is shrunk
   again, smaller and more compressed. */

const LIMIT = 270000;
const STEPS = [
  { edge: 640, compress: 0.6 },
  { edge: 512, compress: 0.45 },
  { edge: 400, compress: 0.35 },
];

function loadPicker() {
  try {
    return require("expo-image-picker");
  } catch {
    return null;
  }
}

function loadManipulator() {
  try {
    return require("expo-image-manipulator");
  } catch {
    return null;
  }
}

async function shrink(M, uri, width, height, step) {
  const ctx = M.ImageManipulator.manipulate(uri);
  const long = Math.max(width || 0, height || 0);
  // Only ever shrink: a small photo is sent at its own size.
  if (!long || long > step.edge) {
    if (!width || !height || width >= height) ctx.resize({ width: step.edge });
    else ctx.resize({ height: step.edge });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress: step.compress, format: M.SaveFormat.JPEG, base64: true });
  return out;
}

/**
 * Opens the photo picker. Resolves to { data, width, height } (data is base64
 * JPEG without the data: prefix), or null if the person cancelled.
 * Throws "PHOTO_UNAVAILABLE" if this build can't pick or shrink photos.
 */
export async function pickPagePhoto() {
  const P = loadPicker();
  const M = loadManipulator();
  if (!P || !M) throw new Error("PHOTO_UNAVAILABLE");
  const res = await P.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false, quality: 1 });
  if (!res || res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  for (const step of STEPS) {
    const out = await shrink(M, a.uri, a.width, a.height, step);
    const data = (out?.base64 || "").replace(/^data:image\/\w+;base64,/, "");
    if (data && data.length <= LIMIT && data.startsWith("/9j/")) return { data, width: out.width, height: out.height };
  }
  throw new Error("PHOTO_TOO_BIG");
}

/** A base64 JPEG as an <Image> source. */
export function photoSource(data) {
  return data ? { uri: `data:image/jpeg;base64,${data}` } : null;
}
