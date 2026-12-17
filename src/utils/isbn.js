// Outils ISBN : validation et conversion ISBN-13 <-> ISBN-10.
//
// Le code-barres imprimé au dos d'un livre est un EAN-13 qui commence par
// 978 ou 979 ("Bookland") : ces 13 chiffres SONT l'ISBN-13 du livre.

function computeEan13CheckDigit(first12) {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

function computeIsbn10CheckDigit(first9) {
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(first9[i]) * (10 - i);
  }
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? 'X' : String(check);
}

export function isValidIsbn13(code) {
  return (
    /^97[89]\d{10}$/.test(code) &&
    computeEan13CheckDigit(code.slice(0, 12)) === code[12]
  );
}

export function isValidIsbn10(code) {
  return (
    /^\d{9}[\dX]$/.test(code) &&
    computeIsbn10CheckDigit(code.slice(0, 9)) === code[9]
  );
}

// Seuls les ISBN-13 commençant par 978 ont un équivalent ISBN-10.
export function isbn13To10(isbn13) {
  if (!isbn13.startsWith('978')) return null;
  const core = isbn13.slice(3, 12);
  return core + computeIsbn10CheckDigit(core);
}

export function isbn10To13(isbn10) {
  const core = '978' + isbn10.slice(0, 9);
  return core + computeEan13CheckDigit(core);
}

/**
 * Analyse le contenu brut d'un code-barres.
 * Retourne { isbn13, isbn10 } si c'est un ISBN valide, sinon null.
 * isbn10 vaut null pour les ISBN en 979 (pas d'équivalent ISBN-10).
 */
export function parseIsbn(raw) {
  const code = String(raw ?? '')
    .toUpperCase()
    .replace(/[^0-9X]/g, '');

  if (code.length === 13 && isValidIsbn13(code)) {
    return { isbn13: code, isbn10: isbn13To10(code) };
  }
  if (code.length === 10 && isValidIsbn10(code)) {
    return { isbn13: isbn10To13(code), isbn10: code };
  }
  return null;
}
