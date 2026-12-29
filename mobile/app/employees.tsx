import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../src/api/endpoints';
import { extractApiError } from '../src/api/client';
import type { Employee } from '../src/types';
import { Card, COLORS, EmptyNotice, formatMoney, ScreenLoader } from '../src/components/Ui';

export default function EmployeesScreen() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [schedule, setSchedule] = useState<'' | 'full_time' | 'part_time'>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await mobileApi.employees({
        search: search.trim() || undefined,
        employment_type: schedule || undefined,
        per_page: 50,
      });
      setEmployees(data.data ?? []);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, schedule]);

  useEffect(() => {
    const timer = setTimeout(() => {
      load();
    }, 250);
    return () => clearTimeout(timer);
  }, [load]);

  if (loading) return <ScreenLoader message="Loading employees..." />;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <TextInput
        style={styles.searchInput}
        placeholder="Search name, ID, TIN, type..."
        placeholderTextColor={COLORS.muted}
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.filterRow}>
        {[
          { key: '' as const, label: 'All' },
          { key: 'full_time' as const, label: 'Full Time' },
          { key: 'part_time' as const, label: 'Part Time' },
        ].map((item) => (
          <TouchableOpacity
            key={item.key || 'all'}
            style={[styles.chip, schedule === item.key && styles.chipActive]}
            onPress={() => setSchedule(item.key)}
          >
            <Text style={[styles.chipText, schedule === item.key && styles.chipTextActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {employees.length === 0 ? (
        <EmptyNotice title="No employees found" subtitle="School-wide employee records will appear here." />
      ) : (
        employees.map((emp) => (
          <Card key={emp.id}>
            <View style={styles.headerRow}>
              <Text style={styles.name}>{emp.full_name}</Text>
              <Text style={styles.badge}>
                {emp.employment_type === 'part_time' ? 'Part Time' : 'Full Time'}
              </Text>
            </View>
            <Text style={styles.meta}>
              {emp.employee_number} • {emp.employee_type_label}
              {emp.department ? ` (${emp.department})` : ''}
            </Text>
            <Text style={styles.meta}>
              Salary: {formatMoney(emp.salary, emp.salary_currency || 'UGX')} ({emp.pay_frequency})
            </Text>
            <Text style={styles.meta}>
              TIN: {emp.tin || 'Not provided'}
              {emp.phone ? ` • ${emp.phone}` : ''}
            </Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 10,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  chipActive: { borderColor: COLORS.primary, backgroundColor: '#eff6ff' },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  chipTextActive: { color: COLORS.primary },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1 },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
});
