import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import authenticateToken from '../middleware/auth.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// Dossier où les images sont enregistrées : ecommerce-backend/uploads
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_SIZE = 5 * 1024 * 1024; // 5 Mo

// memoryStorage : le fichier arrive d'abord en mémoire, on le vérifie, PUIS seulement on l'écrit sur le disque.
// Comme ça, un fichier refusé n'est jamais enregistré.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
}).single('image'); // le champ du formulaire doit s'appeler "image"

// Regarde les premiers octets du fichier (la "signature") pour savoir ce que c'est VRAIMENT.
// Le nom du fichier et le type annoncé par le navigateur peuvent être falsifiés, pas la signature.
function detectImageExtension(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') return 'gif';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null; // SVG volontairement refusé : il peut contenir du code exécutable
}

// POST /api/uploads - Envoyer une image (ADMIN seulement)
// L'authentification passe AVANT multer : un inconnu ne peut pas nous faire recevoir des fichiers.
router.post('/', authenticateToken, requireAdmin, (req, res) => {
  upload(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Image trop lourde (5 Mo maximum)' });
      }
      return res.status(400).json({ error: 'Envoi invalide' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Aucune image reçue' });
    }

    const extension = detectImageExtension(req.file.buffer);
    if (!extension) {
      return res.status(400).json({ error: 'Format non accepté (JPG, PNG, GIF ou WEBP seulement)' });
    }

    try {
      // Nom généré au hasard : on n'utilise JAMAIS le nom envoyé par l'utilisateur (risque d'écraser des fichiers)
      const fileName = `${crypto.randomUUID()}.${extension}`;
      await fs.promises.writeFile(path.join(UPLOAD_DIR, fileName), req.file.buffer);

      // On renvoie un chemin relatif : il restera valide même si le site change d'adresse (déploiement)
      res.status(201).json({ url: `/uploads/${fileName}` });
    } catch (writeErr) {
      console.error(writeErr);
      res.status(500).json({ error: "Impossible d'enregistrer l'image" });
    }
  });
});

export default router;
