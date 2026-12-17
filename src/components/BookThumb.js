import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { coverUri } from '../services/covers';

// Miniature de couverture ; un rectangle gris si l'image manque ou ne charge pas.
export default function BookThumb({ book }) {
  const uri = coverUri(book);
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]); // eslint-disable-line react-hooks/set-state-in-effect

  if (!uri || failed) {
    return <View style={styles.thumb} />;
  }
  return <Image source={{ uri }} style={styles.thumb} onError={() => setFailed(true)} />;
}

const styles = StyleSheet.create({
  thumb: { width: 44, height: 66, borderRadius: 4, backgroundColor: '#e5e7eb' },
});
