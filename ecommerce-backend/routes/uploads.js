import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import authenticateToken from '../middleware/auth.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// Ancien dossier local : gardé seulement pour que server.js continue de fonctionner
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Connexion à Cloudinary (les 3 valeurs viennent des variables d'environnement)
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const MAX_SIZE = 5 * 1024 * 1024; // 5 Mo

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
}).single('image'); // le champ du formulaire doit s'appeler "image"

// Regarde les premiers octets du fichier (la "signature") pour savoir ce que c'est VRAIMENT.
function detectImageExtension(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') return 'gif';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null; // SVG volontairement refusé : il peut contenir du code exécutable
}

// Envoie l'image (en mémoire) à Cloudinary et renvoie son adresse permanente
function uploadToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'shopigo',
        public_id: crypto.randomUUID(), // nom au hasard, jamais celui de l'utilisateur
        resource_type: 'image',
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });
}

// POST /api/uploads - Envoyer une image (ADMIN seulement)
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

    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      console.error('❌ Variables Cloudinary manquantes');
      return res.status(500).json({ error: "Le service d'images n'est pas configuré" });
    }

    try {
      const result = await uploadToCloudinary(req.file.buffer);

      // secure_url est une adresse https complète et permanente
      res.status(201).json({ url: result.secure_url });
    } catch (uploadErr) {
      console.error('Erreur Cloudinary:', uploadErr.message);
      res.status(500).json({ error: "Impossible d'enregistrer l'image" });
    }
  });
});

export default router;