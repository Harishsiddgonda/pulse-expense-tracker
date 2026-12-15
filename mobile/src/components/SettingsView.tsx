import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  api,
  clearAuthSession,
  getActiveApiUrl,
  getActiveStorageMode,
  getAuthUser,
  getDefaultApiUrl,
  hydrateClientConfig,
  setCustomApiUrl,
  setStorageMode,
} from '../api';
import { exportExpensesCsv } from '../utils/exportCsv';
import type { Expense, HealthResponse, StorageMode, User } from '../types';
import { Panel } from './Common';

export function SettingsView({
  expenses,
  onEndpointUpdated,
  onSignedOut,
}: {
  expenses: Expense[];
  onEndpointUpdated: () => void;
  onSignedOut: () => void;
}) {
  const [mode, setMode] = useState<StorageMode>(getActiveStorageMode());
  const [currentUser, setCurrentUser] = useState<User | null>(getAuthUser());
  const [apiInput, setApiInput] = useState(getActiveApiUrl());
  const [checking, setChecking] = useState(false);
  const [savingUrl, setSavingUrl] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState('');

  const [team, setTeam] = useState<User[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | number | null>(null);

  const loadTeamIfAdmin = useCallback(async (activeMode: StorageMode, user: User | null) => {
    if (activeMode !== 'server' || user?.role !== 'admin') {
      setTeam([]);
      return;
    }
    setLoadingTeam(true);
    try {
      const users = await api.listUsers();
      setTeam(users);
    } catch {
      // Non-blocking if unreachable
    } finally {
      setLoadingTeam(false);
    }
  }, []);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    setHealthError('');
    try {
      const res = await api.health();
      setHealth(res);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const cfg = await hydrateClientConfig();
      setMode(cfg.storageMode);
      setApiInput(cfg.apiUrl);
      setCurrentUser(cfg.user);
      await checkHealth();
      await loadTeamIfAdmin(cfg.storageMode, cfg.user);
    })();
  }, [checkHealth, loadTeamIfAdmin]);

  const handleSelectMode = async (nextMode: StorageMode) => {
    if (nextMode === mode) return;
    await setStorageMode(nextMode);
    setMode(nextMode);
    await checkHealth();
    onEndpointUpdated();
  };

  const handleSaveApiUrl = async () => {
    setSavingUrl(true);
    try {
      const updated = await setCustomApiUrl(apiInput);
      setApiInput(updated);
      if (mode !== 'server') {
        await setStorageMode('server');
        setMode('server');
      }
      setCurrentUser(getAuthUser());
      await checkHealth();
      onEndpointUpdated();
      Alert.alert('API URL updated', `Active endpoint is now ${updated}`);
    } catch (err) {
      Alert.alert('Invalid URL', err instanceof Error ? err.message : 'Could not update API URL.');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleResetApiUrl = async () => {
    setSavingUrl(true);
    try {
      const defaultUrl = await setCustomApiUrl(null);
      setApiInput(defaultUrl);
      await checkHealth();
      onEndpointUpdated();
      Alert.alert('Reset complete', `Using environment default: ${defaultUrl}`);
    } finally {
      setSavingUrl(false);
    }
  };

  const handleSignOut = async () => {
    await clearAuthSession();
    setCurrentUser(null);
    setTeam([]);
    onSignedOut();
  };

  const handleToggleRole = async (member: User) => {
    const nextRole = member.role === 'admin' ? 'employee' : 'admin';
    setUpdatingUserId(member.id);
    try {
      const updated = await api.updateUser(member.id, { role: nextRole });
      setTeam((prev) => prev.map((u) => (String(u.id) === String(updated.id) ? updated : u)));
      if (currentUser && String(currentUser.id) === String(updated.id)) {
        setCurrentUser(updated);
      }
    } catch (err) {
      Alert.alert('Role update failed', err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleToggleActive = async (member: User) => {
    setUpdatingUserId(member.id);
    try {
      const updated = await api.updateUser(member.id, { active: !member.active });
      setTeam((prev) => prev.map((u) => (String(u.id) === String(updated.id) ? updated : u)));
    } catch (err) {
      Alert.alert('Status update failed', err instanceof Error ? err.message : 'Unable to update account status.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleSyncSheets = async () => {
    setSyncingSheets(true);
    try {
      const res = await api.syncGoogleSheets();
      await checkHealth();
      Alert.alert('Google Sheets Synced', `Successfully synced ${res.count} expense record(s) to Google Sheets.`);
    } catch (err) {
      Alert.alert('Google Sheets Sync Failed', err instanceof Error ? err.message : 'Unable to sync to Google Sheets.');
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await exportExpensesCsv(expenses, 'all');
    } catch (err) {
      Alert.alert('Export failed', err instanceof Error ? err.message : 'Unable to export CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <>
      <View style={styles.sectionHead}>
        <View>
          <Text style={styles.eyebrow}>SYSTEM, TEAM & EXPORT</Text>
          <Text style={styles.sectionTitle}>Settings</Text>
        </View>
      </View>

      {mode === 'server' && currentUser ? (
        <Panel title="Signed-In Account" subtitle="Active multi-user session">
          <View style={styles.accountRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{currentUser.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={styles.accountName}>{currentUser.name}</Text>
                <View style={[styles.roleBadge, currentUser.role === 'admin' && styles.roleBadgeAdmin]}>
                  <Text style={[styles.roleText, currentUser.role === 'admin' && styles.roleTextAdmin]}>
                    {currentUser.role.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.accountEmail}>{currentUser.email}</Text>
            </View>
            <Pressable onPress={handleSignOut} style={styles.signOutBtn}>
              <Ionicons name="log-out-outline" size={16} color="#C81E1E" />
              <Text style={styles.signOutText}>Sign Out</Text>
            </Pressable>
          </View>
        </Panel>
      ) : null}

      <Panel title="Storage Mode" subtitle="Choose how PULSE stores expenses and receipts">
        <View style={styles.modeGrid}>
          <Pressable
            onPress={() => handleSelectMode('local')}
            style={[styles.modeCard, mode === 'local' && styles.modeCardActive]}
          >
            <View style={styles.modeTop}>
              <Ionicons name="phone-portrait-outline" size={20} color={mode === 'local' ? '#5145C8' : '#6E748B'} />
              {mode === 'local' ? <Ionicons name="checkmark-circle" size={18} color="#5145C8" /> : null}
            </View>
            <Text style={[styles.modeTitle, mode === 'local' && styles.modeTitleActive]}>On-Device SQLite</Text>
            <Text style={styles.modeDesc}>Offline single-phone storage with zero server required.</Text>
          </Pressable>

          <Pressable
            onPress={() => handleSelectMode('server')}
            style={[styles.modeCard, mode === 'server' && styles.modeCardActive]}
          >
            <View style={styles.modeTop}>
              <Ionicons name="people-outline" size={20} color={mode === 'server' ? '#5145C8' : '#6E748B'} />
              {mode === 'server' ? <Ionicons name="checkmark-circle" size={18} color="#5145C8" /> : null}
            </View>
            <Text style={[styles.modeTitle, mode === 'server' && styles.modeTitleActive]}>Multi-User Server</Text>
            <Text style={styles.modeDesc}>Shared PostgreSQL + JWT Login + Google Sheets sync.</Text>
          </Pressable>
        </View>
      </Panel>

      <Panel
        title="Database & Google Sheets Status"
        subtitle={mode === 'local' ? 'On-device SQLite + permanent receipt files' : 'PostgreSQL + Receipt Storage + Google Sheets'}
      >
        <View style={styles.statusRow}>
          <View style={[styles.statusBadge, health?.ok ? styles.statusOk : styles.statusDown]}>
            <Ionicons
              name={health?.ok ? 'checkmark-circle' : 'alert-circle'}
              size={18}
              color={health?.ok ? '#14805C' : '#C81E1E'}
            />
            <Text style={[styles.statusText, health?.ok ? styles.statusTextOk : styles.statusTextDown]}>
              {checking ? 'Checking...' : health?.ok ? 'Connected' : 'Disconnected'}
            </Text>
          </View>
          <Pressable onPress={checkHealth} disabled={checking} style={styles.testBtn}>
            {checking ? (
              <ActivityIndicator size="small" color="#5145C8" />
            ) : (
              <>
                <Ionicons name="refresh" size={16} color="#5145C8" />
                <Text style={styles.testBtnText}>Test Connection</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={styles.kvGrid}>
          <InfoLine label="Active Mode" value={mode === 'local' ? 'On-Device SQLite' : 'Express + PostgreSQL (Multi-User)'} />
          <InfoLine label="Database" value={health?.database || (healthError ? 'unreachable' : 'unknown')} />
          <InfoLine label="Receipt Storage" value={health?.storage || (mode === 'local' ? 'device-documents' : 'postgres-receipts')} />
          {mode === 'server' ? (
            <InfoLine
              label="Google Sheets Auto-Sync"
              value={health?.googleSheets?.configured ? 'Enabled (auto-sync on save)' : 'Not configured on server'}
            />
          ) : null}
          {mode === 'server' ? <InfoLine label="Env Default URL" value={getDefaultApiUrl()} /> : null}
        </View>

        {healthError ? <Text style={styles.errorText}>{healthError}</Text> : null}

        <View style={styles.exportRow}>
          <Pressable onPress={handleExportCsv} disabled={exportingCsv} style={styles.csvBtn}>
            <Ionicons name="download-outline" size={17} color="#5145C8" />
            <Text style={styles.csvBtnText}>{exportingCsv ? 'Preparing CSV...' : 'Download CSV Report'}</Text>
          </Pressable>
          {mode === 'server' && currentUser?.role === 'admin' ? (
            <Pressable onPress={handleSyncSheets} disabled={syncingSheets} style={styles.sheetsBtn}>
              {syncingSheets ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="sync-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.sheetsBtnText}>Sync Google Sheets</Text>
                </>
              )}
            </Pressable>
          ) : null}
        </View>
      </Panel>

      {mode === 'server' && currentUser?.role === 'admin' ? (
        <Panel title="Team Management (Admin)" subtitle="Manage employee accounts and permissions">
          {loadingTeam ? (
            <ActivityIndicator color="#5145C8" style={{ paddingVertical: 14 }} />
          ) : team.length ? (
            team.map((member) => {
              const busy = updatingUserId !== null && String(updatingUserId) === String(member.id);
              const isSelf = String(member.id) === String(currentUser.id);
              return (
                <View key={String(member.id)} style={styles.memberRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>
                      {member.name} {isSelf ? '(You)' : ''}
                    </Text>
                    <Text style={styles.memberEmail}>{member.email}</Text>
                  </View>
                  <Pressable
                    onPress={() => handleToggleRole(member)}
                    disabled={busy}
                    style={[styles.roleToggle, member.role === 'admin' && styles.roleToggleAdmin]}
                  >
                    <Text style={[styles.roleToggleText, member.role === 'admin' && styles.roleToggleTextAdmin]}>
                      {member.role}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleToggleActive(member)}
                    disabled={busy || isSelf}
                    style={[styles.activeToggle, !member.active && styles.inactiveToggle, isSelf && { opacity: 0.45 }]}
                  >
                    <Text style={[styles.activeToggleText, !member.active && styles.inactiveToggleText]}>
                      {member.active ? 'Active' : 'Disabled'}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          ) : (
            <Text style={styles.inputHint}>No team members loaded yet.</Text>
          )}
        </Panel>
      ) : null}

      {mode === 'server' ? (
        <Panel title="Express API Endpoint" subtitle="Set your cloud HTTPS URL or local Wi-Fi LAN IPv4">
          <Text style={styles.inputHint}>
            Cloud example: https://your-pulse-api.onrender.com/api
          </Text>
          <TextInput
            value={apiInput}
            onChangeText={setApiInput}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://your-pulse-api.onrender.com/api"
            placeholderTextColor="#9AA1B2"
            style={styles.input}
          />
          <View style={styles.btnRow}>
            <Pressable onPress={handleSaveApiUrl} disabled={savingUrl} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>{savingUrl ? 'Saving...' : 'Save & Reconnect'}</Text>
            </Pressable>
            <Pressable onPress={handleResetApiUrl} disabled={savingUrl} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Reset Default</Text>
            </Pressable>
          </View>
        </Panel>
      ) : null}

      <Panel title="Application Info" subtitle="PULSE – Smart Expense Tracker">
        <InfoLine label="Company" value="RSR Technologies" />
        <InfoLine label="Version" value="1.0.0" />
        <InfoLine label="Architecture" value="Expo SDK 54 + Express + PostgreSQL + Google Sheets Sync" />
      </Panel>
    </>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoLine}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHead: { marginBottom: 4 },
  eyebrow: { color: '#7D75CB', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  sectionTitle: { color: '#211F3D', fontSize: 24, fontWeight: '900', marginTop: 2 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#5145C8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountName: { color: '#211F3D', fontSize: 15, fontWeight: '800' },
  accountEmail: { color: '#6E748B', fontSize: 12, marginTop: 2 },
  roleBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  roleBadgeAdmin: { backgroundColor: '#FEF3C7' },
  roleText: { color: '#4338CA', fontSize: 10, fontWeight: '800' },
  roleTextAdmin: { color: '#92400E' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF1F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  signOutText: { color: '#C81E1E', fontSize: 12, fontWeight: '800' },
  modeGrid: { flexDirection: 'row', gap: 10 },
  modeCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F8F9FD',
    borderWidth: 1.5,
    borderColor: '#E1E4F0',
  },
  modeCardActive: { backgroundColor: '#F3F1FF', borderColor: '#5145C8' },
  modeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  modeTitle: { color: '#211F3D', fontSize: 13, fontWeight: '800' },
  modeTitleActive: { color: '#5145C8' },
  modeDesc: { color: '#6E748B', fontSize: 11, marginTop: 4, lineHeight: 15 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  statusOk: { backgroundColor: '#ECFDF5' },
  statusDown: { backgroundColor: '#FFF1F0' },
  statusText: { fontSize: 13, fontWeight: '800' },
  statusTextOk: { color: '#14805C' },
  statusTextDown: { color: '#C81E1E' },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0EEFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  testBtnText: { color: '#5145C8', fontSize: 12, fontWeight: '800' },
  kvGrid: { gap: 8 },
  infoLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#F2F3F8',
    gap: 12,
  },
  infoLabel: { color: '#7A8096', fontSize: 12, fontWeight: '700' },
  infoValue: { color: '#211F3D', fontSize: 12, fontWeight: '700', flex: 1, textAlign: 'right' },
  errorText: { color: '#B91C1C', fontSize: 12, marginTop: 10, lineHeight: 17 },
  exportRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  csvBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#F0EEFF',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  csvBtnText: { color: '#5145C8', fontSize: 12, fontWeight: '800' },
  sheetsBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#14805C',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sheetsBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F2F3F8',
  },
  memberName: { color: '#211F3D', fontSize: 13, fontWeight: '800' },
  memberEmail: { color: '#7A8096', fontSize: 11, marginTop: 2 },
  roleToggle: { backgroundColor: '#F3F4F9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  roleToggleAdmin: { backgroundColor: '#FEF3C7' },
  roleToggleText: { color: '#454962', fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  roleToggleTextAdmin: { color: '#92400E' },
  activeToggle: { backgroundColor: '#ECFDF5', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  inactiveToggle: { backgroundColor: '#FFF1F0' },
  activeToggleText: { color: '#14805C', fontSize: 11, fontWeight: '800' },
  inactiveToggleText: { color: '#C81E1E' },
  inputHint: { color: '#6E748B', fontSize: 12, marginBottom: 10, lineHeight: 17 },
  input: {
    minHeight: 46,
    backgroundColor: '#F8F9FD',
    borderColor: '#DCE0EC',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: '#211F3D',
    fontSize: 13,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#5145C8',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    paddingHorizontal: 14,
    minHeight: 44,
    backgroundColor: '#F2F3F8',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#454962', fontSize: 13, fontWeight: '700' },
});
