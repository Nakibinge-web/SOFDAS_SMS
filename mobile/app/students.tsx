import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileApi } from '../src/api/endpoints';
import { extractApiError } from '../src/api/client';
import type { Student } from '../src/types';
import { Card, COLORS, EmptyNotice, ScreenLoader, StatusPill } from '../src/components/Ui';

export default function StudentsScreen() {
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (q?: string) => {
    try {
      const { data } = await mobileApi.students({ search: q || undefined, per_page: 50 });
      setStudents(data.data);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search, load]);

  if (loading) return <ScreenLoader message="Loading students..." />;

  return (
    <View style={styles.root}>
      <View style={styles.searchWrap}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search student name or admission #..."
          style={styles.searchInput}
        />
      </View>
      <FlatList
        data={students}
        keyExtractor={(s) => String(s.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(search); }} />}
        ListEmptyComponent={<EmptyNotice title="No students found" />}
        renderItem={({ item }) => (
          <Card>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.name}>{item.full_name}</Text>
                <Text style={styles.meta}>
                  {item.admission_number} • {(item as any).school_class?.name || item.current_class?.name || 'Unassigned'}
                </Text>
                {item.phone ? <Text style={styles.meta}>{item.phone}</Text> : null}
              </View>
              <StatusPill label={item.status} />
            </View>
          </Card>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  searchWrap: { padding: 16, paddingBottom: 4 },
  searchInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
});
