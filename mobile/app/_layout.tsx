import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/contexts/AuthContext';
import { ScreenLoader } from '../src/components/Ui';

function AuthGate() {
  const { isAuthenticated, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, loading, segments, router]);

  if (loading) {
    return <ScreenLoader message="Checking session..." />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="students" options={{ headerShown: true, title: 'Students' }} />
      <Stack.Screen name="employees" options={{ headerShown: true, title: 'Employees' }} />
      <Stack.Screen name="timetable" options={{ headerShown: true, title: 'Timetable' }} />
      <Stack.Screen name="calendar" options={{ headerShown: true, title: 'Academic Calendar' }} />
      <Stack.Screen name="profile" options={{ headerShown: true, title: 'Profile & Security' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <AuthGate />
    </AuthProvider>
  );
}
