import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Modal, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileApi } from '../../src/api/endpoints';
import { extractApiError } from '../../src/api/client';
import { useAuth } from '../../src/contexts/AuthContext';
import type { StudentFee } from '../../src/types';
import { Card, COLORS, EmptyNotice, formatMoney, PrimaryButton, ScreenLoader, StatusPill } from '../../src/components/Ui';

export default function FeesScreen() {
  const { hasPermission } = useAuth();
  const canPay = hasPermission('payments.record');

  const [fees, setFees] = useState<StudentFee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [payTarget, setPayTarget] = useState<StudentFee | null>(null);
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await mobileApi.studentFees();
      setFees(data.data);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submitPayment = async () => {
    if (!payTarget || !amount.trim()) return;
    setSaving(true);
    try {
      const { data } = await mobileApi.recordPayment({
        student_fee_id: payTarget.id,
        amount: amount.trim(),
        payment_method: 'cash',
      });
      Alert.alert('Payment Recorded', `Receipt: ${data.data.receipt_number}`);
      setPayTarget(null);
      setAmount('');
      load();
    } catch (err) {
      Alert.alert('Payment Failed', extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ScreenLoader message="Loading fees..." />;

  return (
    <View style={styles.root}>
      <FlatList
        data={fees}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={<EmptyNotice title="No fee items found" />}
        renderItem={({ item }) => (
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.name}>{item.student_name}</Text>
              <StatusPill label={item.status} />
            </View>
            <Text style={styles.meta}>{item.description}</Text>
            <View style={styles.amounts}>
              <Text style={styles.meta}>Due: {formatMoney(item.amount_due)}</Text>
              <Text style={[styles.meta, { color: COLORS.success }]}>Paid: {formatMoney(item.amount_paid)}</Text>
              <Text style={[styles.meta, { color: COLORS.danger, fontWeight: '700' }]}>Bal: {formatMoney(item.balance)}</Text>
            </View>
            {canPay && Number(item.balance) > 0 && (
              <View style={{ marginTop: 10 }}>
                <PrimaryButton
                  title="Record Payment"
                  onPress={() => { setPayTarget(item); setAmount(item.balance); }}
                />
              </View>
            )}
          </Card>
        )}
      />

      <Modal visible={!!payTarget} transparent animationType="fade" onRequestClose={() => setPayTarget(null)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Record Payment</Text>
            <Text style={styles.meta}>{payTarget?.student_name} — Balance {formatMoney(payTarget?.balance)}</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="Amount (e.g. 150.00)"
              style={styles.input}
            />
            <PrimaryButton title="Confirm Cash Payment" onPress={submitPayment} loading={saving} />
            <PrimaryButton title="Cancel" variant="outline" onPress={() => setPayTarget(null)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  amounts: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
  dialog: { backgroundColor: '#fff', borderRadius: 16, padding: 20, gap: 12 },
  dialogTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12 },
});
