import { Redirect } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { ScreenLoader } from '../src/components/Ui';

export default function Index() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) return <ScreenLoader />;
  return <Redirect href={isAuthenticated ? '/(tabs)' : '/(auth)/login'} />;
}
