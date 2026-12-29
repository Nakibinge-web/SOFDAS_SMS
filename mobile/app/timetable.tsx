import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../src/api/endpoints';
import { extractApiError } from '../src/api/client';
import type { SchoolClass, TeacherSummary, TimetableEntry } from '../src/types';
import { Card, COLORS, EmptyNotice, ScreenLoader } from '../src/components/Ui';

type ViewMode = 'mine' | 'class' | 'teacher';

export default function TimetableScreen() {
  const [mode, setMode] = useState<ViewMode>('mine');
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<TeacherSummary[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCatalogs = useCallback(async () => {
    const [clsRes, tchRes] = await Promise.all([
      mobileApi.classes().catch(() => ({ data: { data: [] as SchoolClass[] } })),
      mobileApi.teachers({ per_page: 100 }).catch(() => ({ data: { data: [] as TeacherSummary[] } })),
    ]);

    const clsList = clsRes.data.data ?? [];
    const tchList = tchRes.data.data ?? [];
    setClasses(clsList);
    setTeachers(tchList);

    if (clsList.length > 0) {
      setSelectedClassId((prev) => prev ?? clsList[0].id);
    }
    if (tchList.length > 0) {
      setSelectedTeacherId((prev) => prev ?? tchList[0].id);
    }
  }, []);

  const loadEntries = useCallback(async () => {
    try {
      if (mode === 'class' && selectedClassId) {
        const { data } = await mobileApi.timetableByClass(selectedClassId);
        setEntries(data.data.entries ?? []);
      } else if (mode === 'teacher' && selectedTeacherId) {
        const { data } = await mobileApi.timetableByTeacher(selectedTeacherId);
        setEntries(data.data.entries ?? []);
      } else {
        const { data } = await mobileApi.timetable();
        setEntries(data.data ?? []);
      }
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mode, selectedClassId, selectedTeacherId]);

  useEffect(() => {
    loadCatalogs();
  }, [loadCatalogs]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  if (loading) return <ScreenLoader message="Loading timetable..." />;

  const grouped = entries.reduce<Record<string, TimetableEntry[]>>((acc, item) => {
    const key = item.day_name || `Day ${item.day_of_week}`;
    acc[key] = acc[key] ? [...acc[key], item] : [item];
    return acc;
  }, {});

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadEntries();
          }}
        />
      }
    >
      {/* Mode Switcher */}
      <View style={styles.segmentRow}>
        {[
          { key: 'mine' as const, label: 'My Schedule' },
          { key: 'class' as const, label: 'By Class' },
          ...(teachers.length > 0 ? [{ key: 'teacher' as const, label: 'By Teacher' }] : []),
        ].map((tabItem) => (
          <TouchableOpacity
            key={tabItem.key}
            style={[styles.segmentBtn, mode === tabItem.key && styles.segmentBtnActive]}
            onPress={() => setMode(tabItem.key)}
          >
            <Text style={[styles.segmentText, mode === tabItem.key && styles.segmentTextActive]}>
              {tabItem.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Class Picker Chips */}
      {mode === 'class' && classes.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          {classes.map((cls) => (
            <TouchableOpacity
              key={cls.id}
              style={[styles.chip, selectedClassId === cls.id && styles.chipActive]}
              onPress={() => setSelectedClassId(cls.id)}
            >
              <Text style={[styles.chipText, selectedClassId === cls.id && styles.chipTextActive]}>
                {cls.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Teacher Picker Chips */}
      {mode === 'teacher' && teachers.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          {teachers.map((tch) => (
            <TouchableOpacity
              key={tch.id}
              style={[styles.chip, selectedTeacherId === tch.id && styles.chipActive]}
              onPress={() => setSelectedTeacherId(tch.id)}
            >
              <Text style={[styles.chipText, selectedTeacherId === tch.id && styles.chipTextActive]}>
                {tch.full_name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {Object.keys(grouped).length === 0 ? (
        <EmptyNotice title="No timetable entries" subtitle="Scheduled lessons will appear here." />
      ) : (
        Object.entries(grouped).map(([day, list]) => (
          <View key={day} style={{ marginBottom: 14 }}>
            <Text style={styles.dayTitle}>{day}</Text>
            {list.map((slot) => (
              <Card key={slot.id}>
                <View style={styles.cardHeader}>
                  <Text style={styles.subject}>{slot.subject_name}</Text>
                  {slot.subject_code ? <Text style={styles.codeBadge}>{slot.subject_code}</Text> : null}
                </View>
                <Text style={styles.meta}>
                  {slot.period_name} ({slot.start_time?.slice(0, 5)}–{slot.end_time?.slice(0, 5)}) • {slot.class_name}
                  {slot.stream_name ? ` (${slot.stream_name})` : ''}
                </Text>
                <Text style={styles.meta}>
                  {slot.teacher_name}
                  {slot.room ? ` • ${slot.room}` : ''}
                </Text>
              </Card>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  segmentTextActive: {
    color: '#ffffff',
  },
  chipRow: {
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    marginRight: 8,
  },
  chipActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#eff6ff',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  chipTextActive: {
    color: COLORS.primary,
  },
  dayTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primary, marginBottom: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  subject: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1 },
  codeBadge: {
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
