# E-commerce Frontend

Interface React qui affiche les produits depuis ton API backend.

## Installation

### 1. Installer les dépendances
```bash
npm install
```

### 2. Lancer le serveur de développement
```bash
npm run dev
```

Le site s'ouvre sur `http://localhost:5173` (Vite choisit ce port par défaut, différent du backend qui est sur 3000).

## ⚠️ Important
Ton **backend doit être lancé en même temps** (dans un autre terminal, dossier `ecommerce-backend`, commande `npm run dev`) — sinon tu vas voir le message d'erreur "Impossible de charger les produits" sur la page.

Tu dois donc avoir **2 terminaux ouverts en même temps** :
- Un terminal dans `ecommerce-backend` avec `npm run dev` (port 3000)
- Un terminal dans `ecommerce-frontend` avec `npm run dev` (port 5173)

## Structure
```
ecommerce-frontend/
├── src/
│   ├── App.jsx                    # Composant principal, va chercher les produits
│   ├── App.css                    # Styles
│   ├── components/
│   │   └── ProductCard.jsx        # Une carte produit individuelle
│   └── main.jsx                   # Point d'entrée React
```

## Comment ça marche

1. `App.jsx` utilise `useEffect` pour appeler l'API (`fetch`) une fois au chargement de la page
2. Les produits reçus sont stockés dans le state React (`useState`)
3. Chaque produit est affiché via le composant `ProductCard`
4. Trois états gérés : chargement, erreur, et affichage normal

## Prochaines étapes
1. ✅ Backend CRUD produits
2. ✅ Frontend affichage produits (fait)
3. Panier d'achat
4. Authentification utilisateurs
5. Paiement Stripe
6. Panel admin
