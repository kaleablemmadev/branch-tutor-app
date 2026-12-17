import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

// Sign-up and invitation screens. They call the same /api/mobile routes as the website forms.
const GREEN = '#0b513b';
const INK = '#17231e';
const MUTED = '#68756e';
const BORDER = '#e2e9e4';
const SURFACE = '#ffffff';
const BACKGROUND = '#f5f8f5';
const SOFT = '#e8f3ee';

export type OnboardingRole = 'tutor' | 'business' | 'parent' | 'applicant';
export type ApiFn = <T>(path: string, init?: RequestInit) => Promise<T>;

type Options = {
  subCities: string[];
  grades: string[];
  salaryValues: number[];
  sessionOptions: number[];
  budget: { min: number; max: number };
  sefers: { id: string; name: string }[];
};

type ChatFailure = { kind: string; reason: string; detail?: string };

const JSON_POST = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

// First screen for a signed-in user who has no role yet.
export function RoleChooser({ name, onChoose, onSignOut }: {
  name: string;
  onChoose: (role: OnboardingRole) => void;
  onSignOut: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.eyebrow}>BRANCH TUTOR</Text>
      <Text style={styles.title}>Welcome, {name.split(' ')[0]}</Text>
      <Text style={styles.subtitle}>How will you use Branch Tutor?</Text>
      <RoleCard title="I'm a tutor" detail="Find tutoring opportunities that fit your area and subjects." onPress={() => onChoose('tutor')} />
      <RoleCard title="I run a business" detail="Post tutoring offers and review applicants." onPress={() => onChoose('business')} />
      <RoleCard title="I'm a parent" detail="Tell us what your child needs and get matched with tutors." onPress={() => onChoose('parent')} />
      <RoleCard title="I have an invitation link" detail="Apply to a tutoring agency with the code from your link." onPress={() => onChoose('applicant')} />
      <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.textButton}>
        <Text style={styles.textButtonLabel}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function RoleCard({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}>
      <Text style={styles.roleTitle}>{title}</Text>
      <Text style={styles.roleDetail}>{detail}</Text>
    </Pressable>
  );
}

// Full sign-up flow for one role. Returns to the app with onDone once the record is saved.
export function Onboarding({ role, api, onBack, onDone }: {
  role: OnboardingRole;
  api: ApiFn;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saved, setSaved] = useState<{ title: string; lines: string[] } | null>(null);

  useEffect(() => {
    api<Options>('/api/mobile/options')
      .then(setOptions)
      .catch((error: unknown) => setLoadError(errorText(error)));
  }, [api]);

  const titles: Record<OnboardingRole, string> = {
    tutor: 'Tutor profile',
    business: 'Register your business',
    parent: 'Tell us about your child',
    applicant: 'Apply with your invitation',
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>‹ Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>{titles[role]}</Text>
      </View>
      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      {!options && !loadError ? <ActivityIndicator color={GREEN} style={styles.spinner} /> : null}
      {options && saved ? (
        <ResultCard title={saved.title} lines={saved.lines} onContinue={() => void onDone()} />
      ) : null}
      {options && !saved && role === 'tutor' ? <TutorForm api={api} options={options} onSaved={setSaved} /> : null}
      {options && !saved && role === 'business' ? <BusinessForm api={api} onSaved={setSaved} /> : null}
      {options && !saved && role === 'parent' ? <ParentForm api={api} options={options} onSaved={setSaved} /> : null}
      {options && !saved && role === 'applicant' ? <ApplicantForm api={api} options={options} onSaved={setSaved} /> : null}
    </View>
  );
}

type Saved = (value: { title: string; lines: string[] }) => void;

function TutorForm({ api, options, onSaved }: { api: ApiFn; options: Options; onSaved: Saved }) {
  const [subCity, setSubCity] = useState('');
  const [grades, setGrades] = useState<string[]>([]);
  const [seferId, setSeferId] = useState('');
  const [proposedSefer, setProposedSefer] = useState('');
  const [sefers, setSefers] = useState<{ id: string; name: string }[]>([]);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subjects, setSubjects] = useState('');
  const [gender, setGender] = useState('');
  const [minSalary, setMinSalary] = useState('any');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSeferId('');
    if (!subCity) { setSefers([]); return; }
    api<{ sefers: { id: string; name: string }[] }>(`/api/mobile/options?subCity=${encodeURIComponent(subCity)}`)
      .then((data) => setSefers(data.sefers))
      .catch(() => setSefers([]));
  }, [api, subCity]);

  function toggleGrade(grade: string) {
    setGrades((current) => current.includes(grade) ? current.filter((g) => g !== grade) : [...current, grade]);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ ok: true; sefer: string }>('/api/mobile/register/tutor', JSON_POST({
        subCity, grades, seferId, proposedSefer, phoneNumber, subjects, gender, minSalary,
      }));
      const lines = result.sefer === 'pending'
        ? ['Your profile is saved.', 'Your sefer suggestion is waiting for admin approval.']
        : ['Your profile is saved.', 'Offers in your area will show up in your feed.'];
      onSaved({ title: 'You are registered', lines });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Label text="Sub-city" />
      <Chips options={options.subCities} selected={subCity ? [subCity] : []} onPress={setSubCity} />
      <Label text="Grades you teach" />
      <Chips options={options.grades} selected={grades} onPress={toggleGrade} />
      <Label text="Your sefer" />
      {!subCity ? <Hint text="Choose a sub-city to see its sefers." /> : null}
      {subCity && sefers.length === 0 ? <Hint text="No approved sefers yet. Suggest one below." /> : null}
      <Chips options={sefers.map((s) => s.id)} selected={seferId ? [seferId] : []} onPress={setSeferId} labelFor={(id) => sefers.find((s) => s.id === id)?.name ?? id} />
      <Field label="Or suggest a sefer name" value={proposedSefer} onChangeText={setProposedSefer} placeholder="Name of your sefer" />
      <Field label="Phone number" value={phoneNumber} onChangeText={setPhoneNumber} placeholder="+251 9..." keyboardType="phone-pad" />
      <Field label="Subjects" value={subjects} onChangeText={setSubjects} placeholder="Maths, English, Physics" autoCapitalize="words" />
      <Label text="Gender" />
      <Chips options={['MALE', 'FEMALE']} selected={gender ? [gender] : []} onPress={setGender} labelFor={(v) => (v === 'MALE' ? 'Male' : 'Female')} />
      <Label text="Minimum pay" />
      <Chips
        options={['any', ...options.salaryValues.map(String)]}
        selected={[minSalary]}
        onPress={setMinSalary}
        labelFor={(v) => (v === 'any' ? 'Any' : `${Number(v).toLocaleString()} ETB`)}
      />
      <SubmitButton label="Save my profile" busy={busy} onPress={submit} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function BusinessForm({ api, onSaved }: { api: ApiFn; onSaved: Saved }) {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('GROUP');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [groupUsername, setGroupUsername] = useState('');
  const [channelUsername, setChannelUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ ok: true; failures: ChatFailure[] }>('/api/mobile/register/business', JSON_POST({
        name, destination, ownerUsername, groupUsername, channelUsername,
      }));
      const failures = result.failures.map((f) => `${f.kind.toLowerCase()}: ${f.reason}${f.detail ? ` (${f.detail})` : ''}`);
      onSaved({
        title: failures.length ? 'Almost there' : 'Business submitted',
        lines: failures.length
          ? ['We could not confirm these chats yet:', ...failures, 'Add the bot as an admin in each chat, then check again from the web app.']
          : ['Your business is waiting for admin approval.', 'You will be able to post offers once it is approved.'],
      });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Field label="Business name" value={name} onChangeText={setName} placeholder="Your agency name" autoCapitalize="words" />
      <Label text="Where will offers be posted?" />
      <Chips options={['GROUP', 'CHANNEL', 'BOTH']} selected={[destination]} onPress={setDestination} labelFor={(v) => (v === 'BOTH' ? 'Group and channel' : v === 'GROUP' ? 'Group' : 'Channel')} />
      <Field label="Your Telegram username" value={ownerUsername} onChangeText={setOwnerUsername} placeholder="@yourname" autoCapitalize="none" />
      {destination !== 'CHANNEL' ? <Field label="Group username" value={groupUsername} onChangeText={setGroupUsername} placeholder="@yourgroup" autoCapitalize="none" /> : null}
      {destination !== 'GROUP' ? <Field label="Channel username" value={channelUsername} onChangeText={setChannelUsername} placeholder="@yourchannel" autoCapitalize="none" /> : null}
      <Hint text="The bot must already be an admin in each chat. You must be an admin there too." />
      <SubmitButton label="Submit business" busy={busy} onPress={submit} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function ParentForm({ api, options, onSaved }: { api: ApiFn; options: Options; onSaved: Saved }) {
  const [contact, setContact] = useState('');
  const [childName, setChildName] = useState('');
  const [grades, setGrades] = useState<string[]>([]);
  const [subCity, setSubCity] = useState('');
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number | null>(null);
  const [budgetEtb, setBudgetEtb] = useState('');
  const [preferredTutorGender, setPreferredTutorGender] = useState('ANY');
  const [locationDetail, setLocationDetail] = useState('');
  const [weakSubjects, setWeakSubjects] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function toggleGrade(grade: string) {
    setGrades((current) => current.includes(grade) ? current.filter((g) => g !== grade) : [...current, grade]);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await api('/api/mobile/register/parent', JSON_POST({
        contact, childName, grades, subCity, locationDetail, weakSubjects, notes, budgetEtb,
        sessionsPerWeek: sessionsPerWeek ?? 0, preferredTutorGender,
      }));
      onSaved({ title: 'Request sent', lines: ['We are matching tutors for your child.', 'You can follow progress in your dashboard.'] });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Field label="Contact (phone or @username)" value={contact} onChangeText={setContact} placeholder="+251 9..." keyboardType="phone-pad" />
      <Field label="Child's name" value={childName} onChangeText={setChildName} placeholder="Optional" autoCapitalize="words" />
      <Label text="Grades" />
      <Chips options={options.grades} selected={grades} onPress={toggleGrade} />
      <Label text="Sub-city" />
      <Chips options={options.subCities} selected={subCity ? [subCity] : []} onPress={setSubCity} />
      <Field label="Nearest landmark" value={locationDetail} onChangeText={setLocationDetail} placeholder="Near the church, main road…" autoCapitalize="sentences" />
      <Field label="Subjects that need help" value={weakSubjects} onChangeText={setWeakSubjects} placeholder="Maths, English" autoCapitalize="words" />
      <Label text="Sessions per week" />
      <Chips options={options.sessionOptions.map(String)} selected={sessionsPerWeek ? [String(sessionsPerWeek)] : []} onPress={(v) => setSessionsPerWeek(Number(v))} labelFor={(v) => `${v} per week`} />
      <Field label={`Budget per month (${options.budget.min}–${options.budget.max} ETB)`} value={budgetEtb} onChangeText={setBudgetEtb} placeholder="2500" keyboardType="number-pad" />
      <Label text="Preferred tutor gender" />
      <Chips options={['ANY', 'MALE', 'FEMALE']} selected={[preferredTutorGender]} onPress={setPreferredTutorGender} labelFor={(v) => (v === 'ANY' ? 'Any' : v === 'MALE' ? 'Male' : 'Female')} />
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Anything else tutors should know" multiline />
      <SubmitButton label="Send request" busy={busy} onPress={submit} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function ApplicantForm({ api, options, onSaved }: { api: ApiFn; options: Options; onSaved: Saved }) {
  const [token, setToken] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subCity, setSubCity] = useState('');
  const [grades, setGrades] = useState<string[]>([]);
  const [subjects, setSubjects] = useState('');
  const [gender, setGender] = useState('');
  const [experience, setExperience] = useState('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function toggleGrade(grade: string) {
    setGrades((current) => current.includes(grade) ? current.filter((g) => g !== grade) : [...current, grade]);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await api(`/api/mobile/apply/${encodeURIComponent(token.trim())}`, JSON_POST({
        fullName, phoneNumber, subCity, grades, subjects, gender, experience, message, consent,
      }));
      onSaved({ title: 'Application sent', lines: ['The agency will contact you if you are a fit.'] });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Field label="Invitation code" value={token} onChangeText={setToken} placeholder="Paste the code from your link" autoCapitalize="none" />
      <Field label="Full name" value={fullName} onChangeText={setFullName} placeholder="Your name" autoCapitalize="words" />
      <Field label="Phone number" value={phoneNumber} onChangeText={setPhoneNumber} placeholder="+251 9..." keyboardType="phone-pad" />
      <Label text="Sub-city" />
      <Chips options={options.subCities} selected={subCity ? [subCity] : []} onPress={setSubCity} />
      <Label text="Grades you teach" />
      <Chips options={options.grades} selected={grades} onPress={toggleGrade} />
      <Field label="Subjects" value={subjects} onChangeText={setSubjects} placeholder="Maths, English" autoCapitalize="words" />
      <Label text="Gender" />
      <Chips options={['MALE', 'FEMALE']} selected={gender ? [gender] : []} onPress={setGender} labelFor={(v) => (v === 'MALE' ? 'Male' : 'Female')} />
      <Field label="Experience" value={experience} onChangeText={setExperience} placeholder="Optional" multiline />
      <Field label="Message to the agency" value={message} onChangeText={setMessage} placeholder="Optional" multiline />
      <View style={styles.consentRow}>
        <Switch value={consent} onValueChange={setConsent} trackColor={{ true: GREEN }} />
        <Text style={styles.consentText}>I agree that the agency may contact me about tutoring.</Text>
      </View>
      <SubmitButton label="Send application" busy={busy} onPress={submit} disabled={!consent} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function ResultCard({ title, lines, onContinue }: { title: string; lines: string[]; onContinue: () => void }) {
  return (
    <View style={styles.resultCard}>
      <Text style={styles.resultTitle}>{title}</Text>
      {lines.map((line) => <Text key={line} style={styles.resultLine}>{line}</Text>)}
      <SubmitButton label="Continue" busy={false} onPress={onContinue} />
    </View>
  );
}

function Label({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

function Hint({ text }: { text: string }) {
  return <Text style={styles.hint}>{text}</Text>;
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'phone-pad' | 'number-pad';
  multiline?: boolean;
  autoCapitalize?: 'none' | 'words' | 'sentences';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={MUTED}
        keyboardType={props.keyboardType ?? 'default'}
        multiline={props.multiline}
        autoCapitalize={props.autoCapitalize ?? 'sentences'}
        style={[styles.input, props.multiline && styles.inputMultiline]}
      />
    </View>
  );
}

function Chips({ options, selected, onPress, labelFor }: {
  options: string[];
  selected: string[];
  onPress: (value: string) => void;
  labelFor?: (value: string) => string;
}) {
  return (
    <View style={styles.chipWrap}>
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onPress(option)}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{labelFor ? labelFor(option) : option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SubmitButton({ label, busy, onPress, disabled }: { label: string; busy: boolean; onPress: () => void; disabled?: boolean }) {
  const off = busy || disabled;
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, off && styles.disabled]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BACKGROUND },
  page: { padding: 20, paddingTop: 56, gap: 12, backgroundColor: BACKGROUND, minHeight: '100%' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 52, paddingBottom: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: INK, flexShrink: 1 },
  eyebrow: { color: GREEN, fontWeight: '700', letterSpacing: 1.2, fontSize: 12 },
  title: { color: INK, fontSize: 26, fontWeight: '800' },
  subtitle: { color: MUTED, fontSize: 15, marginBottom: 6 },
  roleCard: { backgroundColor: SURFACE, borderRadius: 16, borderWidth: 1, borderColor: BORDER, padding: 16, gap: 4 },
  roleTitle: { color: INK, fontSize: 17, fontWeight: '700' },
  roleDetail: { color: MUTED, fontSize: 14, lineHeight: 20 },
  form: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
  field: { gap: 6 },
  label: { color: INK, fontWeight: '700', fontSize: 14, marginTop: 6 },
  hint: { color: MUTED, fontSize: 13, lineHeight: 18 },
  input: { backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: INK, fontSize: 16 },
  inputMultiline: { minHeight: 90, textAlignVertical: 'top' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: GREEN, borderColor: GREEN },
  chipText: { color: INK, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  consentText: { color: INK, fontSize: 14, flexShrink: 1 },
  primaryButton: { backgroundColor: GREEN, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  textButton: { paddingVertical: 10, paddingHorizontal: 4, alignSelf: 'flex-start' },
  textButtonLabel: { color: GREEN, fontSize: 15, fontWeight: '700' },
  resultCard: { margin: 16, padding: 20, backgroundColor: SOFT, borderRadius: 16, gap: 10 },
  resultTitle: { color: INK, fontSize: 20, fontWeight: '800' },
  resultLine: { color: INK, fontSize: 15, lineHeight: 22 },
  error: { color: '#b42318', fontSize: 14, paddingHorizontal: 16, paddingTop: 8 },
  spinner: { marginTop: 40 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
});
