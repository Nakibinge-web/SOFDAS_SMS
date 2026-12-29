import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Modal, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { mobileApi } from '../../src/api/endpoints';
import { extractApiError } from '../../src/api/client';
import type { ExamResult } from '../../src/types';
import { Card, COLORS, EmptyNotice, PrimaryButton, ScreenLoader, StatusPill } from '../../src/components/Ui';

export default function ResultsScreen() {
  const [results, setResults] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reportCard, setReportCard] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await mobileApi.results();
      setResults(data.data);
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

  const openReportCard = async (examId: number, studentId: number) => {
    try {
      const { data } = await mobileApi.reportCard(examId, studentId);
      setReportCard(data.data);
    } catch (err) {
      Alert.alert('Error', extractApiError(err));
    }
  };

  if (loading) return <ScreenLoader message="Loading examination results..." />;

  return (
    <View style={styles.root}>
      <FlatList
        data={results}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={<EmptyNotice title="No examination results yet" />}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => openReportCard(item.examination_id, item.student_id)}>
            <Card>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.subject_name}</Text>
                  <Text style={styles.meta}>{item.student_name} • {item.examination_name}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.score}>{item.marks}/{item.max_marks}</Text>
                  <StatusPill label={item.grade} />
                </View>
              </View>
              <Text style={styles.link}>Tap to view full report card →</Text>
            </Card>
          </TouchableOpacity>
        )}
      />

      <Modal visible={!!reportCard} animationType="slide" onRequestClose={() => setReportCard(null)}>
        {reportCard && (
          <ScrollView style={styles.root} contentContainerStyle={{ padding: 16 }}>
            <Text style={styles.modalTitle}>{reportCard.student.full_name}</Text>
            <Text style={styles.meta}>{reportCard.examination.name} • {reportCard.student.class_name}</Text>

            <Card style={{ marginTop: 14 }}>
              {reportCard.subjects.map((s: any) => (
                <View key={s.subject_id} style={styles.subRow}>
                  <Text style={styles.name}>{s.subject_name}</Text>
                  <Text style={styles.score}>{s.marks}/{s.max_marks} ({s.grade})</Text>
                </View>
              ))}
            </Card>

            <Card>
              <Text style={styles.name}>Average: {reportCard.summary.average_percentage}%</Text>
              <Text style={styles.meta}>Overall Grade: {reportCard.summary.overall_grade} ({reportCard.summary.overall_remark})</Text>
              {reportCard.summary.class_rank ? (
                <Text style={styles.meta}>Class Rank: #{reportCard.summary.class_rank} of {reportCard.summary.class_size}</Text>
              ) : null}
            </Card>

            <PrimaryButton title="Close Report Card" variant="outline" onPress={() => setReportCard(null)} />
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  score: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  link: { fontSize: 11, color: COLORS.primary, marginTop: 8, fontWeight: '600' },
  modalTitle: { fontSize: 20, fontWeight: '700', color: COLORS.text },
  subRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
});
