# Architecture de ScanApp

Les schémas sont écrits en [Mermaid](https://mermaid.js.org) : GitHub les affiche directement et ils se modifient comme du texte.

## Modules

Une flèche pleine signifie « importe » ; une flèche en pointillés, un accès à un service du téléphone ou d'internet. `App.js` détient tout l'état et le transmet par props.

```mermaid
flowchart TD
  index["index.js"] --> App["App.js<br/>scan, état global, navigation"]

  subgraph screens["src/screens"]
    History["HistoryScreen"]
    Stock["StockScreen"]
  end

  subgraph components["src/components"]
    Edit["BookEditModal"]
    Thumb["BookThumb"]
    Stepper["QuantityStepper"]
    Manual["ManualEntryModal"]
  end

  subgraph services["src/services (effets de bord)"]
    covers["covers.js"]
    books["books.js"]
    storage["storage.js"]
  end

  subgraph utils["src/utils (fonctions pures)"]
    history["history.js"]
    inventory["inventory.js"]
    isbn["isbn.js"]
  end

  subgraph external["Téléphone et internet"]
    files[("Fichiers photo")]
    apis["Open Library<br/>Google Books"]
    async[("AsyncStorage")]
  end

  App --> History & Stock
  App --> Edit & Stepper & Manual
  App --> covers & books & storage
  App --> history & inventory & isbn

  History --> Thumb
  Stock --> Thumb & Stepper & inventory

  Edit --> covers
  Thumb --> covers
  Stepper --> inventory
  Manual --> isbn

  covers -.-> files
  books -.-> apis
  storage -.-> async
```

## Parcours d'un scan

```mermaid
flowchart TD
  camera["Caméra (EAN-13)"] --> parse{"parseIsbn :<br/>ISBN valide ?"}
  parse -- non --> hint["Message : pas un ISBN"]
  parse -- oui --> mode{"Mode ?"}
  manual["Saisie manuelle d'un ISBN<br/>(déjà validé)"] --> mode

  mode -- Fiche --> card["Ajout à l'historique<br/>et ouverture de la fiche"]
  mode -- "Entrée +1 / Sortie −1" --> move["Ajout à l'historique"]
  move --> empty{"Sortie avec<br/>stock à 0 ?"}
  empty -- oui --> warn["Avertissement,<br/>stock inchangé"]
  empty -- non --> adjust["Stock ajusté de ±1"]

  card --> known{"Livre déjà connu ?"}
  adjust --> known
  known -- oui --> done["Aucune recherche"]
  known -- non --> fetch["fetchBookInfo :<br/>Open Library, puis Google Books"]
  fetch -- trouvé --> save["Livre enregistré dans<br/>l'historique et le stock"]
  fetch -- "null" --> notfound["Introuvable"]
  fetch -- erreur --> error["Une source n'a pas répondu :<br/>nouvel essai possible"]
```

En mode Entrée / Sortie, la recherche se fait en arrière-plan et son échec n'est pas signalé. `setItemBook` ne modifie que les livres déjà en stock.

## Données enregistrées

Deux listes JSON indépendantes dans AsyncStorage, identifiées par `isbn13`. Chacune contient sa propre copie de la fiche du livre (`book`, ou `null` si elle n'est pas connue).

```mermaid
classDiagram
  class Historique["Historique (scanapp:history:v1)"] {
    isbn13 : string
    isbn10 : string | null
    scannedAt : number, en ms
    book : Livre | null
  }
  class Stock["Stock (scanapp:stock:v1)"] {
    isbn13 : string
    isbn10 : string | null
    quantity : number, de 0 à 99999
    updatedAt : number, en ms
    book : Livre | null
  }
  class Livre["Livre (book)"] {
    title : string
    subtitle : string | null
    authors : string[]
    publisher : string | null
    publishedDate : string | null
    coverUrl : string | null
    source : string
    coverFile : string | null, saisie manuelle
    manual : true, saisie manuelle
  }
  Historique *-- "0..1" Livre
  Stock *-- "0..1" Livre
```

`coverFile` est un chemin relatif au dossier de l'application (`covers/…jpg`). L'historique est limité aux 500 derniers livres.
