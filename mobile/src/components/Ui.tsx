import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export const COLORS = {
  primary: '#1d4ed8',
  primaryLight: '#dbeafe',
  bg: '#f8fafc',
  card: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  muted: '#64748b',
  success: '#059669',
  successBg: '#ecfdf5',
  warning: '#d97706',
  warningBg: '#fffbeb',
  danger: '#dc2626',
  dangerBg: '#fef2f2',
};

export function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatTile({ label, value, subtitle }: { label: string; value: string | number; subtitle?: string }) {
  return (
    <View style={styles.statTile}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {subtitle ? <Text style={styles.statSub}>{subtitle}</Text> : null}
    </View>
  );
}

export function StatusPill({ label }: { label: string }) {
  const lower = (label || '').toLowerCase();
  const palette =
    ['active', 'present', 'paid', 'a', 'published'].includes(lower)
      ? { bg: COLORS.successBg, fg: COLORS.success }
      : ['partial', 'late', 'b', 'c'].includes(lower)
        ? { bg: COLORS.warningBg, fg: COLORS.warning }
        : ['absent', 'unpaid', 'inactive', 'f'].includes(lower)
          ? { bg: COLORS.dangerBg, fg: COLORS.danger }
          : { bg: COLORS.primaryLight, fg: COLORS.primary };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'danger' | 'outline';
}) {
  const bg =
    variant === 'danger' ? COLORS.danger : variant === 'outline' ? '#ffffff' : COLORS.primary;
  const fg = variant === 'outline' ? COLORS.text : '#ffffff';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        { backgroundColor: bg, borderWidth: variant === 'outline' ? 1 : 0, borderColor: COLORS.border },
        (disabled || loading) && { opacity: 0.6 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </TouchableOpacity>
  );
}

export function ScreenLoader({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text style={styles.mutedText}>{message}</Text>
    </View>
  );
}

export function EmptyNotice({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.mutedText}>{subtitle}</Text> : null}
    </View>
  );
}

export function formatMoney(amount: string | number | null | undefined, currency = 'UGX'): string {
  const code = (currency || 'UGX').toUpperCase();
  const n = Number(amount ?? 0);
  if (Number.isNaN(n)) return `${code} 0`;
  const hasFraction = !Number.isInteger(n);
  const formatted = n.toLocaleString('en-US', {
    minimumFractionDigits: code === 'UGX' ? (hasFraction ? 2 : 0) : 2,
    maximumFractionDigits: 2,
  });
  return `${code} ${formatted}`;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  statTile: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 4,
  },
  statSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  button: {
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  mutedText: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
  emptyBox: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 28,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
});
