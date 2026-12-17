import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const GREEN = '#0b513b';
const INK = '#17231e';
const MUTED = '#68756e';
const BORDER = '#e2e9e4';
const SURFACE = '#ffffff';

export type ApiFn = <T>(path: string, init?: RequestInit) => Promise<T>;

const REASONS = [
  { code: 'NO_TUTORS', label: 'Not enough tutors' },
  { code: 'NO_STUDENTS', label: 'Not enough students' },
  { code: 'PRICE', label: 'Pricing' },
  { code: 'TECH', label: 'Technical problems' },
  { code: 'OTHER', label: 'Other' },
];

// Offer template editor and closure request for business owners, same rules as the website.
export function BusinessTools({ api }: { api: ApiFn }) {
  const [template, setTemplate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [reasonText, setReasonText] = useState('');
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveMessage, setLeaveMessage] = useState('');

  useEffect(() => {
    api<{ template: string | null }>('/api/mobile/business/template')
      .then((data) => setTemplate(data.template ?? ''))
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Could not load the template.'))
      .finally(() => setLoading(false));
  }, [api]);

  async function saveTemplate() {
    setSaving(true);
    setMessage('');
    try {
      await api('/api/mobile/business/template', { method: 'PUT', body: JSON.stringify({ template }) });
      setMessage('Template saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the template.');
    } finally {
      setSaving(false);
    }
  }

  async function requestLeave() {
    setLeaveBusy(true);
    setLeaveMessage('');
    try {
      await api('/api/mobile/business/leave', { method: 'POST', body: JSON.stringify({ reasonCode: reason, reasonText }) });
      setLeaveMessage('Your closure request was sent to the admin.');
    } catch (error) {
      setLeaveMessage(error instanceof Error ? error.message : 'Could not send the request.');
    } finally {
      setLeaveBusy(false);
    }
  }

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.title}>Offer template</Text>
        <Text style={styles.detail}>This text is used for every offer you post. Use placeholders such as {'{SUB_CITY}'} and {'{MONTHLY_SALARY}'}.</Text>
        {loading ? <ActivityIndicator color={GREEN} /> : (
          <TextInput
            accessibilityLabel="Offer template"
            value={template}
            onChangeText={setTemplate}
            multiline
            placeholder="Write your offer template"
            placeholderTextColor={MUTED}
            style={styles.input}
          />
        )}
        <Pressable accessibilityRole="button" disabled={saving || loading} onPress={saveTemplate} style={[styles.button, (saving || loading) && styles.disabled]}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save template</Text>}
        </Pressable>
        {message ? <Text style={styles.note}>{message}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Request closure</Text>
        <Text style={styles.detail}>Only the owner can ask the admin to close the business. One request can be pending at a time.</Text>
        <View style={styles.chipWrap}>
          {REASONS.map((r) => {
            const active = reason === r.code;
            return (
              <Pressable key={r.code} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setReason(r.code)} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          accessibilityLabel="Note for the admin"
          value={reasonText}
          onChangeText={setReasonText}
          placeholder="Optional note"
          placeholderTextColor={MUTED}
          multiline
          style={styles.input}
        />
        <Pressable accessibilityRole="button" disabled={!reason || leaveBusy} onPress={requestLeave} style={[styles.button, (!reason || leaveBusy) && styles.disabled]}>
          {leaveBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send closure request</Text>}
        </Pressable>
        {leaveMessage ? <Text style={styles.note}>{leaveMessage}</Text> : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: SURFACE, borderRadius: 16, borderWidth: 1, borderColor: BORDER, padding: 16, gap: 10, marginTop: 12 },
  title: { color: INK, fontSize: 16, fontWeight: '800' },
  detail: { color: MUTED, fontSize: 14, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: INK, fontSize: 15, minHeight: 90, textAlignVertical: 'top' },
  button: { backgroundColor: GREEN, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.45 },
  note: { color: INK, fontSize: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: BORDER, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: GREEN, borderColor: GREEN },
  chipText: { color: INK, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
});
