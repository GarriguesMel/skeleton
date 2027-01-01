# Skeleton

Portfolio de peinture : on scrolle les toiles, un squelette danse en fond.

- Réglages (flou, vitesse, hasard, lumière) : en haut de `danseur.js`
- Tableaux : remplacer les placeholders de `images/` en gardant les mêmes noms
- Modèle et danses : `models/danseur.glb`, généré par `outils/modele.py`, puis allégé par `outils/alleger.py`
- `vendor/three-leger.js` : Three.js réduit à ce qui sert (recette dans `outils/three-leger.js`)
- `images/danseur-fixe*.jpg` : photo affichée pendant le chargement ; à refaire si la pose d'ouverture change
- En local, passer par un petit serveur (`python3 -m http.server`), pas en double-cliquant sur `index.html`

## Quand les vraies toiles arrivent

- Supprimer la ligne `noindex` dans `index.html` (sinon Google ignore le site)
- Nommer les images `melchior-garrigues-titre-technique-annee.jpg` et mettre à jour `index.html`
- Remplacer `contact@exemple.fr`
- Avec un nom de domaine : remplacer `garriguesmel.github.io/skeleton` partout dans `index.html`

## Crédits

- Danse : clips de salsa (sujets 60 et 61) de la CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, conversion BVH de Bruce Hahne (cgspeed)
- Three.js 0.187.0, licence MIT (`vendor/LICENSE`)
