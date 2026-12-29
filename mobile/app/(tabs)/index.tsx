import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { mobileApi } from '../../src/api/endpoints';
import { extractApiError } from '../../src/api/client';
import { useAuth } from '../../src/contexts/AuthContext';
import { Card, COLORS, ScreenLoader, StatTile, StatusPill } from '../../src/components/Ui';

export default function DashboardScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await mobileApi.dashboard();
      setData(res.data.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <ScreenLoader message="Loading dashboard..." />;

  const roleLabel = user?.roles?.[0]?.display_name ?? 'User';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.greeting}>
        <Text style={styles.welcome}>Hello, {user?.name}</Text>
        <StatusPill label={roleLabel} />
      </View>

      {error ? (
        <Card><Text style={{ color: COLORS.danger }}>{error}</Text></Card>
      ) : null}

      {data?.role === 'admin' && (
        <>
          <View style={styles.grid}>
            <StatTile label="Students" value={data.metrics?.total_students ?? 0} />
            <StatTile
              label="Staff"
              value={data.metrics?.total_staff ?? 0}
              subtitle={`${data.metrics?.teaching_staff ?? 0} teaching`}
            />
            <StatTile
              label="Classes"
              value={data.metrics?.total_classes ?? 0}
              subtitle={`${data.metrics?.total_streams ?? 0} streams`}
            />
            <StatTile label="Subjects" value={data.metrics?.total_subjects ?? 0} />
            <StatTile label="Admissions" value={data.metrics?.pending_admissions ?? 0} subtitle="pending" />
            <StatTile label="Attendance" value={`${data.attendance_overview?.attendance_rate ?? 0}%`} />
          </View>
          <Card style={{ marginTop: 12 }}>
            <Text style={styles.sectionTitle}>Recent Admissions</Text>
            {data.recent_admissions?.length ? (
              data.recent_admissions.slice(0, 5).map((item: any) => (
                <View key={item.id} style={styles.row}>
                  <View>
                    <Text style={styles.rowMain}>{item.full_name}</Text>
                    <Text style={styles.rowSub}>{item.application_number} • {item.class_name || 'Unassigned'}</Text>
                  </View>
                  <StatusPill label={item.status} />
                </View>
              ))
            ) : (
              <Text style={styles.rowSub}>No admission applications yet.</Text>
            )}
          </Card>
        </>
      )}

      {data?.role === 'teacher' && (
        <>
          <View style={styles.grid}>
            <StatTile label="Streams" value={data.metrics?.assigned_streams ?? 0} />
            <StatTile label="Subjects" value={data.metrics?.assigned_subjects ?? 0} />
            <StatTile label="Students" value={data.metrics?.assigned_students ?? 0} />
            <StatTile label="Attendance" value={`${data.attendance_overview?.attendance_rate ?? 0}%`} />
          </View>
          <Card style={{ marginTop: 12 }}>
            <Text style={styles.sectionTitle}>Assigned Streams</Text>
            {data.assigned_streams?.length ? (
              data.assigned_streams.map((st: any) => (
                <View key={st.id} style={styles.row}>
                  <Text style={styles.rowMain}>{st.class_name} — {st.name}</Text>
                  <Text style={styles.rowSub}>{st.is_class_teacher ? 'Class Teacher' : st.room || ''}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.rowSub}>No streams assigned yet.</Text>
            )}
          </Card>
        </>
      )}

      {data?.role === 'student' && data.student && (
        <View style={styles.grid}>
          <StatTile label="Class" value={data.student.class_name || 'N/A'} subtitle={data.student.stream_name || data.student.admission_number} />
          <StatTile label="Subjects" value={data.subjects?.length ?? 0} />
          <StatTile label="Attendance" value={`${data.attendance_summary?.attendance_rate ?? 0}%`} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 32 },
  greeting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  welcome: { fontSize: 20, fontWeight: '700', color: COLORS.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rowMain: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  rowSub: { fontSize: 12, color: COLORS.muted },
});
