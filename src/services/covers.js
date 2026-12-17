// Photos de couverture prises ou choisies sur le téléphone.
//
// Elles sont copiées dans le dossier permanent de l'app (le cache peut être vidé).
// On enregistre un chemin RELATIF (book.coverFile) : sur iOS, le chemin absolu du
// dossier de l'app change après une mise à jour.

import { Directory, File, Paths } from 'expo-file-system';

const COVERS_DIR = 'covers';

/** Adresse de l'image à afficher : photo locale en priorité, sinon image en ligne. */
export function coverUri(book) {
  if (book?.coverFile) {
    try {
      return new File(Paths.document, book.coverFile).uri;
    } catch {
      // ignore : on retombe sur l'image en ligne
    }
  }
  return book?.coverUrl ?? null;
}

/** Copie une image temporaire (appareil photo / galerie) dans le dossier de l'app. */
export async function saveCoverPhoto(tempUri, isbn13) {
  const dir = new Directory(Paths.document, COVERS_DIR);
  dir.create({ idempotent: true, intermediates: true });
  const name = `${isbn13}-${Date.now()}.jpg`;
  await new File(tempUri).copy(new File(dir, name));
  return `${COVERS_DIR}/${name}`;
}

/** Supprime une ancienne photo (sans erreur si elle n'existe plus). */
export function deleteCoverPhoto(coverFile) {
  if (!coverFile) return;
  try {
    const file = new File(Paths.document, coverFile);
    if (file.exists) file.delete();
  } catch {
    // ignore
  }
}
