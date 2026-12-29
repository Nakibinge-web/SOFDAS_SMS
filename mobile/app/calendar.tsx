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
import type { AcademicCalendarResponse } from '../src/types';
import { Card, COLORS, EmptyNotice, ScreenLoader } from '../src/components/Ui';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function AcademicCalendarScreen() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<string>(now.toISOString().slice(0, 10));
  const [data, setData] = useState<AcademicCalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await mobileApi.academicCalendar({ year, month });
      setData(res.data.data);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  if (loading && !data) return <ScreenLoader message="Loading academic calendar..." />;

  const daysCount = data?.days_in_month ?? new Date(year, month, 0).getDate();
  const eventsByDate = data?.events_by_date ?? {};
  const selectedEvents = eventsByDate[selectedDay] ?? [];

  const daysArray = Array.from({ length: daysCount }, (_, i) => {
    const d = i + 1;
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { day: d, iso, count: (eventsByDate[iso] ?? []).length };
  });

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
      <View style={styles.monthHeader}>
        <TouchableOpacity style={styles.navBtn} onPress={prevMonth}>
          <Text style={styles.navBtnText}>‹ Prev</Text>
        </TouchableOpacity>
        <Text style={styles.monthTitle}>
          {MONTHS[month - 1]} {year}
        </Text>
        <TouchableOpacity style={styles.navBtn} onPress={nextMonth}>
          <Text style={styles.navBtnText}>Next ›</Text>
        </TouchableOpacity>
      </View>

      {/* Compact Monthly Day Grid */}
      <Card>
        <View style={styles.grid}>
          {daysArray.map((item) => {
            const active = item.iso === selectedDay;
            return (
              <TouchableOpacity
                key={item.iso}
                onPress={() => setSelectedDay(item.iso)}
                style={[styles.dayCell, active && styles.dayCellActive]}
              >
                <Text style={[styles.dayNum, active && styles.dayNumActive]}>{item.day}</Text>
                {item.count > 0 && <View style={[styles.dot, active && styles.dotActive]} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <Text style={styles.sectionTitle}>Activities on {selectedDay}</Text>
      {selectedEvents.length === 0 ? (
        <EmptyNotice title="No special events" subtitle="Regular school schedule for this day." />
      ) : (
        selectedEvents.map((ev) => (
          <Card key={ev.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.evTitle}>{ev.title}</Text>
              <Text style={styles.typePill}>{ev.event_type_label}</Text>
            </View>
            <Text style={styles.meta}>
              {ev.is_all_day
                ? 'All Day'
                : `${ev.start_time?.slice(0, 5) || ''} – ${ev.end_time?.slice(0, 5) || ''}`}
              {ev.location ? ` • ${ev.location}` : ''}
            </Text>
            {ev.description ? <Text style={styles.desc}>{ev.description}</Text> : null}
          </Card>
        ))
      )}

      <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
        All {MONTHS[month - 1]} Events ({data?.events?.length ?? 0})
      </Text>
      {(data?.events ?? []).map((ev) => (
        <TouchableOpacity key={`all-${ev.id}`} onPress={() => setSelectedDay(ev.event_date)}>
          <Card>
            <Text style={styles.evTitle}>{ev.title}</Text>
            <Text style={styles.meta}>
              {ev.event_date}
              {ev.is_multi_day && ev.end_date ? ` → ${ev.end_date}` : ''} • {ev.event_type_label}
            </Text>
          </Card>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  navBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  navBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayCell: {
    width: '12.5%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
  },
  dayCellActive: { backgroundColor: COLORS.primary },
  dayNum: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  dayNumActive: { color: '#ffffff' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.primary, marginTop: 2 },
  dotActive: { backgroundColor: '#ffffff' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.primary, marginBottom: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  evTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1 },
  typePill: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  desc: { fontSize: 12, color: COLORS.text, marginTop: 6 },
});
