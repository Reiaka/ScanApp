# ScanApp

App mobile Expo (SDK 58, React Native) : scan d'ISBN, fiche du livre, gestion de stock. JavaScript pur, sans TypeScript. Pas de serveur : les données restent sur le téléphone.

## Commandes

```bash
npm ci                      # installer (Node 22, comme la CI)
npm start                   # Metro + Expo Go ; aussi : npm run android / npm run ios
npx expo start --dev-client # avec un build EAS "development" installé
npm test                    # Jest ; un seul fichier : npm test -- src/utils/__tests__/isbn.test.js
npm run lint                # ESLint, les avertissements font échouer
npx expo-doctor             # cohérence des dépendances
npx expo export --platform android --platform ios --output-dir dist   # vérifie que le bundle compile
```

La CI (`.github/workflows/ci.yml`) lance lint, tests, expo-doctor et export.

Builds EAS (`eas.json`) : l'APK `preview` se lance depuis GitHub (Actions > EAS Preview Build), avec un tag `vX.Y.Z` (identique à `version` dans `app.json`), ou en local avec `npx eas-cli build --platform android --profile preview`. Profils : `development`, `preview`, `production`. Chaque build consomme des crédits : ne pas en lancer sans accord.

## Organisation

- `index.js` enregistre `App.js` : écran de scan, état global, navigation (simple état `screen`, sans bibliothèque).
- `src/screens/`, `src/components/` : affichage ; données et callbacks arrivent par props depuis `App.js`.
- `src/services/` : effets de bord. `books.js` (Open Library, puis Google Books), `covers.js` (fichiers photo), `exportStock.js` (fichier CSV et partage), `storage.js` (`usePersistedList`, AsyncStorage).
- `src/utils/` : fonctions pures sur les ISBN, le stock et l'historique.

## Règles à respecter

- **Stockage** : ne pas renommer les clés `scanapp:*:v1` ni changer la forme des données sans migration. Ne rien modifier tant que `ready` (3e valeur de `usePersistedList`) est faux, sinon les données sont perdues.
- **Listes** : `isbn13` est l'identifiant. Passer par les fonctions de `utils/`, avec une mise à jour fonctionnelle (`setStock((s) => ...)`).
- **Saisie manuelle** (`book.manual`) : jamais écrasée par une recherche en ligne, sauf `force = true`.
- **Recherches** : `fetchBookInfo` renvoie `null` si le livre est introuvable et lève une erreur si une source n'a pas répondu ; garder la distinction. Après un `await`, vérifier `requestId` avant de modifier l'affichage (`setLookup`) ; dans `loadBook`, le livre trouvé est enregistré même si l'écran a changé.
- **Caméra** : `onBarcodeScanned` se déclenche en rafale ; conserver `locked` et `SAME_BOOK_GAP_MS`. Les callbacks lisent `stockRef` / `historyRef`.
- **Couvertures** : enregistrer un chemin relatif (`coverFile`), car le chemin absolu change sur iOS après une mise à jour.

## Conventions

- Textes de l'interface, commentaires et noms de tests en français ; identifiants et messages de commit en anglais.
- Composants fonctionnels en `export default`, styles avec `StyleSheet.create` en bas du fichier.
- Tests dans un dossier `__tests__/` à côté du code ; modules natifs simulés (`jest.setup.js` ou `jest.mock` dans le test).
- Dépendances Expo / natives : `npx expo install <paquet>`, pas `npm install`. Garder ESLint en v9.
- Branche par défaut : `master` ; passer par une branche et une PR.
