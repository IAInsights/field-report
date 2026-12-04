const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_BODY_SIZE = MAX_PHOTOS * MAX_FILE_SIZE + 128 * 1024;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class UploadError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function configuredKey(env, jsonName, fallback) {
  const keys = JSON.parse(env(jsonName) || "{}");
  return keys.default || env(fallback);
}

async function readForm(request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) {
    throw new UploadError("Ajoute les photos depuis le formulaire.");
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY_SIZE) {
    throw new UploadError("Les photos sélectionnées sont trop volumineuses.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new UploadError("Aucune photo reçue.");
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_SIZE) {
      await reader.cancel();
      throw new UploadError("Les photos sélectionnées sont trop volumineuses.", 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Response(bytes, { headers: { "Content-Type": request.headers.get("content-type") } }).formData();
}

function imageMime(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if ([137,80,78,71,13,10,26,10].every((byte, index) => bytes[index] === byte)) return "image/png";
  if (String.fromCharCode(...bytes.subarray(0,4)) === "RIFF" &&
      String.fromCharCode(...bytes.subarray(8,12)) === "WEBP") return "image/webp";
  throw new UploadError("Utilise une image JPEG, PNG ou WebP.");
}

export function createHandler({ env, fetch: fetcher = fetch, crypto: cryptography = crypto }) {
  return async request => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST") return json({ message: "Méthode non autorisée." }, 405);
    try {
      const authorization = request.headers.get("Authorization");
      if (!authorization?.startsWith("Bearer ")) throw new UploadError("Connecte-toi pour ajouter des photos.", 401);
      const base = env("SUPABASE_URL");
      const publicKey = configuredKey(env, "SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
      const serverKey = configuredKey(env, "SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
      if (!base || !publicKey || !serverKey) throw new UploadError("Le module photo attend son activation.", 503);
      const identity = await fetcher(base + "/auth/v1/user", {
        headers: { apikey: publicKey, Authorization: authorization },
        signal: AbortSignal.timeout(15000),
      });
      if (!identity.ok) throw new UploadError("Reconnecte-toi pour ajouter tes photos.", 401);
      const user = await identity.json();
      if (!UUID.test(user.id)) throw new UploadError("Reconnecte-toi pour ajouter tes photos.", 401);

      const form = await readForm(request);
      if (form.getAll('submission').length !== 1) throw new UploadError('Envoi de photos invalide.');
      let submission;
      try { submission = JSON.parse(form.get("submission")); }
      catch { throw new UploadError("Envoi de photos invalide."); }
      if (!UUID.test(submission?.request_id) || !Array.isArray(submission.photos) ||
          submission.photos.length < 1 || submission.photos.length > MAX_PHOTOS) {
        throw new UploadError("Choisis entre une et cinq photos.");
      }
      const expectedFields = new Set(["submission", ...submission.photos.map(photo => photo.id)]);
      if ([...form.keys()].some(key => !expectedFields.has(key))) throw new UploadError("Données photo inattendues.");
      const images = new Map();
      for (const photo of submission.photos) {
        if (!UUID.test(photo.id) || images.has(photo.id) || form.getAll(photo.id).length !== 1) {
          throw new UploadError("Chaque photo doit avoir une référence unique.");
        }
        const file = form.get(photo.id);
        if (!(file instanceof Blob) || file.size < 1 || file.size > MAX_FILE_SIZE) {
          throw new UploadError("Chaque photo doit faire au maximum 5 Mo.", 413);
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mime = imageMime(bytes);
        const hash = Array.from(new Uint8Array(await cryptography.subtle.digest("SHA-256", bytes)),
          byte => byte.toString(16).padStart(2, "0")).join("");
        if (photo.mime !== mime || photo.size !== bytes.byteLength || photo.sha256 !== hash) {
          throw new UploadError("Une photo a changé. Sélectionne-la de nouveau.");
        }
        images.set(photo.id, bytes);
      }

      async function rpc(name, data, server = false) {
        const response = await fetcher(base + "/rest/v1/rpc/" + name, {
          method: "POST",
          headers: {
            apikey: server ? serverKey : publicKey,
            ...(server ? (serverKey.startsWith("eyJ") ? { Authorization: "Bearer " + serverKey } : {})
              : { Authorization: authorization }),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(25000),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
        const status = [401,403].includes(response.status) ? response.status : response.status >= 500 ? 503 : 400;
          throw new UploadError(server ? "Enregistrement non confirmé. Réessaie le même envoi." :
            result?.message || "Les informations du formulaire ne peuvent pas être vérifiés.", status);
        }
        return result;
      }

      const prepared = await rpc("prepare_field_report_photos", {
        p_request_id: submission.request_id, p_details: submission.details, p_photos: submission.photos,
      });
      if (prepared.result) return json(prepared.result);
      const sas = env("AZURE_BLOB_SAS_TOKEN") || env("AZURE_STORAGE_SAS_TOKEN");
      if (!sas) throw new UploadError("Le stockage photo attend son activation.", 503);
      const suffix = sas.startsWith("?") ? sas : "?" + sas;
      if (!Array.isArray(prepared.photos) || prepared.photos.length !== images.size ||
          new Set(prepared.photos.map(photo => photo.id)).size !== images.size) {
        throw new UploadError("La préparation des photos est incomplète.", 503);
      }
      for (const photo of prepared.photos) {
        const url = new URL(photo.url);
        const original = submission.photos.find(p => p.id === photo.id);
        const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[original?.mime];
        const segment = value => encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
        const expectedPath = typeof photo.brand_name === 'string' && typeof photo.store_name === 'string'
          ? '/photo/Globe%20TR/Gallerypictures/' + segment(photo.brand_name) + '/' + segment(photo.store_name) + '/' + photo.id + '.' + extension
          : '/photo/Globe%20TR/Gallerypictures/FieldReport/' + original?.brand_id + '/' +
            submission.details?.store_id + '/' + submission.request_id + '/' + photo.id + '.' + extension;
        if (url.origin !== "https://stpublicclient.blob.core.windows.net" ||
            url.pathname !== expectedPath || url.search || url.hash || !images.has(photo.id) ||
            original?.sha256 !== photo.sha256 || original?.mime !== photo.mime || original?.size !== photo.size) {
          throw new UploadError("La destination des photos ne peut pas être vérifiée.", 503);
        }
        const uploaded = await fetcher(photo.url + suffix, {
          method: "PUT",
          headers: { "x-ms-blob-type": "BlockBlob", "x-ms-version": "2023-11-03",
            "x-ms-meta-sha256": photo.sha256, "Content-Type": photo.mime },
          body: images.get(photo.id),
          signal: AbortSignal.timeout(45000),
        });
        if (!uploaded.ok) throw new UploadError("Une photo ne peut pas être envoyée. Réessaie le même envoi.", 502);
      }
      return json(await rpc("finish_field_report_photos", {
        p_request_id: submission.request_id, p_user_id: user.id,
      }, true));
    } catch (error) {
      return json({
        message: error instanceof UploadError ? error.message :
          "Connexion interrompue. Garde cet onglet ouvert et réessaie le même envoi.",
      }, error instanceof UploadError ? error.status : 503);
    }
  };
}
