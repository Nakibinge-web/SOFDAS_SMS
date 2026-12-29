import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Modal, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { mobileApi } from '../../src/api/endpoints';
import { extractApiError } from '../../src/api/client';
import { useAuth } from '../../src/contexts/AuthContext';
import type { AttendanceRecord, SchoolClass, Student } from '../../src/types';
import { Card, COLORS, EmptyNotice, PrimaryButton, ScreenLoader, StatusPill } from '../../src/components/Ui';

export default function AttendanceScreen() {
  const { hasPermission } = useAuth();
  const canRecord = hasPermission('attendance.record');

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [markOpen, setMarkOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<number | null>(null);
  const [roster, setRoster] = useState<Student[]>([]);
  const [statuses, setStatuses] = useState<Record<number, 'present' | 'absent' | 'late' | 'excused'>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [aRes, cRes] = await Promise.all([mobileApi.attendance(), mobileApi.classes()]);
      setRecords(aRes.data.data);
      setClasses(cRes.data.data);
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

  const loadRoster = async (classId: number) => {
    setSelectedClass(classId);
    try {
      const { data } = await mobileApi.students({ class_id: classId, status: 'active', per_page: 100 });
      setRoster(data.data);
      const map: Record<number, 'present' | 'absent' | 'late' | 'excused'> = {};
      data.data.forEach((s) => { map[s.id] = 'present'; });
      setStatuses(map);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    }
  };

  const submitRollCall = async () => {
    if (!selectedClass || roster.length === 0) return;
    setSaving(true);
    try {
      await mobileApi.recordAttendance({
        attendance_date: new Date().toISOString().slice(0, 10),
        session: 'full_day',
        allow_update: true,
        records: roster.map((s) => ({ student_id: s.id, status: statuses[s.id] || 'present' })),
      });
      Alert.alert('Success', 'Attendance submitted to central server.');
      setMarkOpen(false);
      load();
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ScreenLoader message="Loading attendance..." />;

  return (
    <View style={styles.root}>
      {canRecord && (
        <View style={styles.topAction}>
          <PrimaryButton title="Take Today's Roll Call" onPress={() => setMarkOpen(true)} />
        </View>
      )}

      <FlatList
        data={records}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={<EmptyNotice title="No attendance logs" subtitle="Attendance records will appear here." />}
        renderItem={({ item }) => (
          <Card>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.person_name || item.user_name || item.student_name}</Text>
                <Text style={styles.meta}>
                  {item.class_name || 'Staff / General'} • {item.attendance_date} ({item.session})
                </Text>
                {(item.check_in_time || item.check_out_time) && (
                  <Text style={styles.meta}>
                    In: {item.check_in_time?.slice(0, 5) || '—'} • Out: {item.check_out_time?.slice(0, 5) || '—'}
                    {item.source === 'biometric' ? ' • Fingerprint' : ''}
                  </Text>
                )}
              </View>
              <StatusPill label={item.biometric_state_label || item.status} />
            </View>
          </Card>
        )}
      />

      <Modal visible={markOpen} animationType="slide" onRequestClose={() => setMarkOpen(false)}>
        <ScrollView style={styles.modalRoot} contentContainerStyle={{ padding: 16 }}>
          <Text style={styles.modalTitle}>Daily Roll Call ({new Date().toISOString().slice(0, 10)})</Text>
          <Text style={styles.meta}>Select a class:</Text>
          <View style={styles.classChips}>
            {classes.map((c) => (
              <TouchableOpacity
                key={c.id}
                onPress={() => loadRoster(c.id)}
                style={[styles.chip, selectedClass === c.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedClass === c.id && { color: '#fff' }]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {roster.map((st) => (
            <Card key={st.id}>
              <Text style={styles.name}>{st.full_name}</Text>
              <View style={styles.statusRow}>
                {(['present', 'absent', 'late', 'excused'] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => setStatuses((p) => ({ ...p, [st.id]: s }))}
                    style={[styles.chip, statuses[st.id] === s && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, statuses[st.id] === s && { color: '#fff' }]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>
          ))}

          <View style={{ gap: 10, marginTop: 12 }}>
            {roster.length > 0 && <PrimaryButton title="Submit Attendance" onPress={submitRollCall} loading={saving} />}
            <PrimaryButton title="Close" variant="outline" onPress={() => setMarkOpen(false)} />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topAction: { paddingHorizontal: 16, paddingTop: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  modalRoot: { flex: 1, backgroundColor: COLORS.bg },
  modalTitle: { fontSize: 19, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  classChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#fff' },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text, textTransform: 'capitalize' },
});
