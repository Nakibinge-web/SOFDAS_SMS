import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { Card, COLORS, PrimaryButton } from '../../src/components/Ui';

export default function MoreScreen() {
  const { user, logout, hasPermission } = useAuth();
  const router = useRouter();

  const items = [
    ...(hasPermission('timetables.view') || hasPermission('academic.view')
      ? [{ label: 'Timetables', subtitle: 'View class & teacher weekly schedules', icon: 'calendar-outline' as const, route: '/timetable' as const }]
      : []),
    ...(hasPermission('calendar.view') || hasPermission('academic.view')
      ? [{ label: 'Academic Calendar', subtitle: 'Monthly school days & special events', icon: 'today-outline' as const, route: '/calendar' as const }]
      : []),
    ...(hasPermission('students.view')
      ? [{ label: 'Students Directory', subtitle: 'Search & view students', icon: 'people-outline' as const, route: '/students' as const }]
      : []),
    ...(hasPermission('employees.view') || hasPermission('staff.view')
      ? [{ label: 'Employees Directory', subtitle: 'School-wide employee HR records', icon: 'id-card-outline' as const, route: '/employees' as const }]
      : []),
    { label: 'Profile Settings', subtitle: 'Edit profile and change password', icon: 'person-circle-outline' as const, route: '/profile' as const },
  ];

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Text style={styles.userName}>{user?.name}</Text>
        <Text style={styles.meta}>{user?.email}</Text>
        <Text style={styles.role}>{user?.roles?.[0]?.display_name}</Text>
      </Card>

      {items.map((item) => (
        <TouchableOpacity key={item.route} onPress={() => router.push(item.route)}>
          <Card>
            <View style={styles.row}>
              <Ionicons name={item.icon} size={24} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{item.label}</Text>
                <Text style={styles.meta}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </View>
          </Card>
        </TouchableOpacity>
      ))}

      <View style={{ marginTop: 12 }}>
        <PrimaryButton title="Sign Out" variant="danger" onPress={logout} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  userName: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  role: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
});
