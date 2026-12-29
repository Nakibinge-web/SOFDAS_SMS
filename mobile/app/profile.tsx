import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileApi } from '../src/api/endpoints';
import { extractApiError } from '../src/api/client';
import { useAuth } from '../src/contexts/AuthContext';
import { Card, COLORS, PrimaryButton } from '../src/components/Ui';

export default function ProfileScreen() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await mobileApi.updateProfile({ name, phone: phone || null });
      await refreshUser();
      Alert.alert('Saved', 'Profile updated.');
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    setSavingPw(true);
    try {
      await mobileApi.changePassword({
        current_password: currentPassword,
        password,
        password_confirmation: confirmation,
      });
      setCurrentPassword('');
      setPassword('');
      setConfirmation('');
      Alert.alert('Success', 'Password changed successfully.');
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.sectionTitle}>Profile Details</Text>
        <Text style={styles.meta}>{user?.email}</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Full Name" style={styles.input} />
        <TextInput value={phone} onChangeText={setPhone} placeholder="Phone" style={styles.input} />
        <PrimaryButton title="Save Profile" onPress={saveProfile} loading={savingProfile} />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Change Password</Text>
        <TextInput value={currentPassword} onChangeText={setCurrentPassword} placeholder="Current Password" secureTextEntry style={styles.input} />
        <TextInput value={password} onChangeText={setPassword} placeholder="New Password" secureTextEntry style={styles.input} />
        <TextInput value={confirmation} onChangeText={setConfirmation} placeholder="Confirm New Password" secureTextEntry style={styles.input} />
        <PrimaryButton title="Update Password" onPress={changePassword} loading={savingPw} />
      </Card>

      <View style={{ marginTop: 8 }}>
        <PrimaryButton title="Sign Out" variant="danger" onPress={logout} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  meta: { fontSize: 12, color: COLORS.muted, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10, backgroundColor: '#f8fafc' },
});
