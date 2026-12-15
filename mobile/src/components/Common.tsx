import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type StatTone = 'purple' | 'mint' | 'orange' | 'blue' | 'teal' | 'rose';

const TONE_STYLES: Record<StatTone, { bg: string; fg: string }> = {
  purple: { bg: '#EEEAFE', fg: '#5145C8' },
  mint: { bg: '#E5F7F0', fg: '#149878' },
  orange: { bg: '#FFF1E4', fg: '#D77B27' },
  blue: { bg: '#E8F2FF', fg: '#2563EB' },
  teal: { bg: '#E6F7F7', fg: '#0D9488' },
  rose: { bg: '#FCECF0', fg: '#BE185D' },
};

export function StatCard({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: StatTone;
}) {
  const palette = TONE_STYLES[tone] || TONE_STYLES.purple;
  return (
    <View style={styles.statCard}>
      <View style={styles.statTop}>
        <Text style={styles.statLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={[styles.statIcon, { backgroundColor: palette.bg }]}>
          <Ionicons name={icon} size={17} color={palette.fg} />
        </View>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.statValue}>
        {value}
      </Text>
      <Text style={styles.statNote} numberOfLines={1}>
        {note}
      </Text>
    </View>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  onActionPress,
  children,
}: {
  title: string;
  subtitle: string;
  action?: string;
  onActionPress?: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.panelTitle}>{title}</Text>
          <Text style={styles.panelSubtitle}>{subtitle}</Text>
        </View>
        {action ? (
          onActionPress ? (
            <Pressable onPress={onActionPress} hitSlop={8}>
              <Text style={styles.panelActionLink}>{action}</Text>
            </Pressable>
          ) : (
            <Text style={styles.panelAction}>{action}</Text>
          )
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function EmptyState({
  title,
  text,
  icon = 'file-tray-outline',
}: {
  title: string;
  text: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color="#7468DE" />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.filterChip, active && styles.filterChipActive]}>
      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function NavButton({
  label,
  icon,
  activeIcon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon?: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.navButton} accessibilityRole="tab" accessibilityState={{ selected: active }}>
      <Ionicons name={active && activeIcon ? activeIcon : icon} size={21} color={active ? '#5145C8' : '#8A91A6'} />
      <Text style={[styles.navLabel, active && styles.navLabelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function FormField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.formField}>
      <Text style={styles.formLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
      {children}
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function SelectButton({
  value,
  placeholder,
  icon,
  onPress,
}: {
  value: string;
  placeholder?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.selectButton}>
      <View style={styles.selectLeft}>
        {icon ? <Ionicons name={icon} size={17} color="#6E66D8" /> : null}
        <Text style={[styles.selectValue, !value && styles.selectPlaceholder]} numberOfLines={1}>
          {value || placeholder || 'Select'}
        </Text>
      </View>
      <Ionicons name="chevron-down" size={18} color="#747B90" />
    </Pressable>
  );
}

export function FeedbackBanner({
  type,
  title,
  message,
  onDismiss,
  onRetry,
}: {
  type: 'error' | 'success';
  title: string;
  message: string;
  onDismiss?: () => void;
  onRetry?: () => void;
}) {
  const isError = type === 'error';
  return (
    <View style={[styles.banner, isError ? styles.bannerError : styles.bannerSuccess]}>
      <Ionicons
        name={isError ? 'cloud-offline-outline' : 'checkmark-circle'}
        size={20}
        color={isError ? '#A33B39' : '#14805C'}
      />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, isError ? styles.bannerErrorTitle : styles.bannerSuccessTitle]}>{title}</Text>
        <Text style={[styles.bannerText, isError ? styles.bannerErrorText : styles.bannerSuccessText]}>{message}</Text>
      </View>
      {onRetry ? (
        <Pressable onPress={onRetry} hitSlop={8} style={styles.bannerAction}>
          <Ionicons name="refresh" size={19} color={isError ? '#A33B39' : '#14805C'} />
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} style={styles.bannerAction}>
          <Ionicons name="close" size={19} color={isError ? '#A33B39' : '#14805C'} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E9ECF5',
    minHeight: 112,
    shadowColor: '#252159',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  statLabel: { color: '#6E748B', fontSize: 12, fontWeight: '700', flex: 1 },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statValue: { color: '#211F3D', fontSize: 20, fontWeight: '800', marginTop: 10 },
  statNote: { color: '#8E94A8', fontSize: 11, marginTop: 4 },
  panel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9ECF5',
    marginTop: 14,
    shadowColor: '#252159',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  panelHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 10 },
  panelTitle: { color: '#211F3D', fontSize: 16, fontWeight: '800' },
  panelSubtitle: { color: '#8E94A8', fontSize: 12, marginTop: 2 },
  panelAction: { color: '#7D75CB', fontSize: 12, fontWeight: '700', paddingTop: 2 },
  panelActionLink: { color: '#5145C8', fontSize: 12, fontWeight: '800', paddingTop: 2 },
  emptyState: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 16 },
  emptyIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#F1EFFD', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: '#2B294A', fontSize: 14, fontWeight: '800', marginTop: 12 },
  emptyText: { color: '#8E94A8', fontSize: 12, textAlign: 'center', marginTop: 5, lineHeight: 18 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3E6F0',
  },
  filterChipActive: { backgroundColor: '#5145C8', borderColor: '#5145C8' },
  filterChipText: { color: '#61677E', fontSize: 12, fontWeight: '700' },
  filterChipTextActive: { color: '#FFFFFF' },
  navButton: { width: '19%', alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 4 },
  navLabel: { color: '#8A91A6', fontSize: 10, fontWeight: '700' },
  navLabelActive: { color: '#5145C8', fontWeight: '800' },
  formField: { marginBottom: 15 },
  formLabel: { color: '#393B54', fontSize: 13, fontWeight: '800', marginBottom: 7 },
  requiredMark: { color: '#DC2626' },
  fieldError: { color: '#C81E1E', fontSize: 12, marginTop: 5, fontWeight: '600' },
  selectButton: {
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    borderColor: '#DCE0EC',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  selectValue: { color: '#252640', fontSize: 14, fontWeight: '600' },
  selectPlaceholder: { color: '#9AA1B2', fontWeight: '500' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  bannerError: { backgroundColor: '#FFF1F0', borderColor: '#F5CBC8' },
  bannerSuccess: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  bannerTitle: { fontSize: 13, fontWeight: '800' },
  bannerErrorTitle: { color: '#8D2E2C' },
  bannerSuccessTitle: { color: '#065F46' },
  bannerText: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  bannerErrorText: { color: '#9E4744' },
  bannerSuccessText: { color: '#047857' },
  bannerAction: { padding: 4 },
});
