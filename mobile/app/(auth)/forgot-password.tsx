import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { mobileApi } from '../../src/api/endpoints';
import { extractApiError } from '../../src/api/client';
import { COLORS, PrimaryButton } from '../../src/components/Ui';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async () => {
    setError(null);
    setFeedback(null);
    setLoading(true);
    try {
      const { data } = await mobileApi.forgotPassword(email.trim());
      setFeedback(data.message);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Reset Password</Text>
      <Text style={styles.subtitle}>Enter your account email to receive password reset instructions.</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {feedback ? <Text style={styles.success}>{feedback}</Text> : null}

      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="you@sms.local"
        autoCapitalize="none"
        keyboardType="email-address"
        style={styles.input}
      />

      <PrimaryButton title="Request Reset" onPress={handleRequest} loading={loading} />
      <View style={{ height: 10 }} />
      <PrimaryButton title="Back to Sign In" variant="outline" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: COLORS.bg, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.muted },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, backgroundColor: '#fff' },
  error: { color: COLORS.danger, backgroundColor: COLORS.dangerBg, padding: 12, borderRadius: 10 },
  success: { color: COLORS.success, backgroundColor: COLORS.successBg, padding: 12, borderRadius: 10 },
});
