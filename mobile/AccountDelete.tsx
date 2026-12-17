import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const RED = '#b42318';
const INK = '#17231e';
const MUTED = '#68756e';
const BORDER = '#e2e9e4';
const SURFACE = '#ffffff';

// Deletes the signed-in account after the user types DELETE. The app signs out on success.
export function DeleteAccountCard({ title, detail, onDelete }: {
  title: string;
  detail: string;
  onDelete: () => Promise<void>;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = typed === 'DELETE' && !busy;

  async function run() {
    setBusy(true);
    setError('');
    try {
      await onDelete();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete the account. Please try again.');
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
      <Text style={styles.label}>Type DELETE to confirm</Text>
      <TextInput
        accessibilityLabel="Type DELETE to confirm"
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="characters"
        autoCorrect={false}
        style={styles.input}
      />
      <Pressable accessibilityRole="button" disabled={!ready} onPress={run} style={[styles.button, !ready && styles.disabled]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Delete my account</Text>}
      </Pressable>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: SURFACE, borderRadius: 16, borderWidth: 1, borderColor: '#f3c1bb', padding: 16, gap: 8, marginTop: 12 },
  title: { color: RED, fontSize: 16, fontWeight: '800' },
  detail: { color: MUTED, fontSize: 14, lineHeight: 20 },
  label: { color: INK, fontWeight: '700', fontSize: 14, marginTop: 4 },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: INK, fontSize: 16 },
  button: { backgroundColor: RED, borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.45 },
  error: { color: RED, fontSize: 14 },
});
