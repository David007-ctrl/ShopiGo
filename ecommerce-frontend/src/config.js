// Adresse de ton backend. Quand tu déploieras le site, tu changeras seulement cette ligne.
export const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3000';
export const TAXES_ENABLED = import.meta.env.VITE_TAXES_ENABLED === 'true';

// Transforme l'adresse d'une image enregistrée en base en adresse utilisable dans <img src="...">
// - "/uploads/abc.png"      -> "http://localhost:3000/uploads/abc.png" (image envoyée sur notre serveur)
// - "https://site.com/a.jpg" -> inchangée (image hébergée ailleurs)
export function imageSrc(url) {
  if (!url) return '';
  return url.startsWith('/uploads/') ? `${API_ORIGIN}${url}` : url;
}
