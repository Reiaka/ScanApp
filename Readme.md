# ScanApp

Application mobile (Android et iOS) pour scanner le code-barres des livres, retrouver leurs informations et gérer un stock.

## Fonctionnalités

- **Trois modes de scan** :
  - *Fiche* : affiche le livre et sa quantité en stock ;
  - *Entrée +1* : chaque livre scanné ajoute un exemplaire ;
  - *Sortie −1* : chaque livre scanné retire un exemplaire.
- **Informations automatiques** (titre, auteurs, éditeur, couverture) depuis Open Library, puis Google Books.
- **Saisie manuelle** d'un ISBN-10 ou ISBN-13, et correction des fiches, avec photo de couverture.
- **Stock** : recherche par titre, auteur ou ISBN, quantités modifiables, export CSV (séparateur `;`, adapté à Excel en français).
- **Historique** des 500 derniers livres scannés.

## Démarrage

Il faut [Node.js](https://nodejs.org) 22 (22.13 ou plus récent) et un téléphone avec [Expo Go](https://expo.dev/go) compatible SDK 58, ou un émulateur. Un vrai téléphone est préférable pour scanner.
Il faut [Node.js](https://nodejs.org) 22.13 ou plus récent en version 22 (ou 24.3+), et un téléphone avec [Expo Go](https://expo.dev/go) compatible SDK 58, ou un émulateur. Un vrai téléphone est préférable pour scanner.
```bash
git clone https://github.com/Reiaka/ScanApp.git
cd ScanApp
npm ci
npm start
```

Scannez ensuite le QR code affiché dans le terminal, avec Expo Go sur Android ou l'appareil photo sur iPhone. Le téléphone et l'ordinateur doivent être sur le même réseau.

Avec un émulateur : `npm run android`, ou `npm run ios` (macOS uniquement).

## Données et connexion

Le stock, l'historique et les photos sont enregistrés uniquement sur le téléphone : il n'y a ni compte ni synchronisation, et désinstaller l'application peut les effacer. L'export CSV permet de garder une copie du stock, mais pas de le réimporter.

Une connexion internet sert à rechercher les livres et à afficher les couvertures en ligne. L'ISBN est alors envoyé à Open Library et, si besoin, à Google Books. Le scan et la gestion du stock fonctionnent hors ligne.

## Développement

```bash
npm test        # tests (Jest)
npm run lint    # analyse du code (ESLint)
```

Ces vérifications, ainsi que la compilation du bundle Android et iOS, sont lancées automatiquement sur chaque pull request.

```
App.js            écran de scan et état de l'application
src/screens/      écrans Stock et Historique
src/components/   fenêtres de saisie et composants réutilisables
src/services/     recherche en ligne, photos, sauvegarde
src/utils/        logique ISBN, stock et historique
```

Les conventions du projet sont décrites dans [CLAUDE.md](CLAUDE.md).
