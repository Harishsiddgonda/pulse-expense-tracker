import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api, getActiveApiUrl, setCustomApiUrl, setStorageMode } from '../api';
import type { AuthSession } from '../types';

export function AuthScreen({
  onAuthenticated,
  onSwitchToOffline,
}: {
  onAuthenticated: (session: AuthSession) => void;
  onSwitchToOffline: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [serverOpen, setServerOpen] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(getActiveApiUrl());
  const [savingUrl, setSavingUrl] = useState(false);

  const handleSaveServerUrl = async () => {
    setSavingUrl(true);
    setError('');
    try {
      const updated = await setCustomApiUrl(serverUrlInput);
      setServerUrlInput(updated);
      await api.health();
      Alert.alert('Server connected', `Connected to ${updated}`);
      setServerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach server URL.');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'register' && !name.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const session =
        mode === 'login'
          ? await api.login(cleanEmail, password)
          : await api.register(name.trim(), cleanEmail, password);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseOffline = async () => {
    await setStorageMode('local');
    onSwitchToOffline();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={['#252058', '#4E42C4', '#7264E6']} style={styles.hero}>
            <View style={styles.logoBox}>
              <Ionicons name="wallet" size={26} color="#5145C8" />
            </View>
            <Text style={styles.brand}>PULSE</Text>
            <Text style={styles.brandSub}>SMART EXPENSE TRACKER · RSR TECHNOLOGIES</Text>
            <Text style={styles.heroTitle}>Multi-User Team Sign In</Text>
            <Text style={styles.heroDesc}>
              Sign in to sync expenses, receipts, and Google Sheets across your team.
            </Text>
          </LinearGradient>

          <View style={styles.card}>
            <View style={styles.tabs}>
              <Pressable
                onPress={() => {
                  setMode('login');
                  setError('');
                }}
                style={[styles.tab, mode === 'login' && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Sign In</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMode('register');
                  setError('');
                }}
                style={[styles.tab, mode === 'register' && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Create Account</Text>
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#B91C1C" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {mode === 'register' ? (
              <View style={styles.field}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Harish Kumar"
                  placeholderTextColor="#9AA1B2"
                  style={styles.input}
                />
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.label}>Work Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="name@rsrtechnologies.com"
                placeholderTextColor="#9AA1B2"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="Minimum 6 characters"
                placeholderTextColor="#9AA1B2"
                style={styles.input}
              />
            </View>

            {mode === 'register' ? (
              <Text style={styles.roleHint}>
                First registered account on a new server becomes Admin; subsequent accounts start as Employees.
              </Text>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name={mode === 'login' ? 'log-in-outline' : 'person-add-outline'} size={20} color="#FFFFFF" />
                  <Text style={styles.submitText}>{mode === 'login' ? 'Sign In' : 'Create Account'}</Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.serverCard}>
            <Pressable onPress={() => setServerOpen((v) => !v)} style={styles.serverHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.serverTitle}>Backend Server URL</Text>
                <Text style={styles.serverUrl} numberOfLines={1}>
                  {getActiveApiUrl()}
                </Text>
              </View>
              <Text style={styles.serverToggle}>{serverOpen ? 'Hide' : 'Change'}</Text>
            </Pressable>

            {serverOpen ? (
              <View style={styles.serverEditor}>
                <TextInput
                  value={serverUrlInput}
                  onChangeText={setServerUrlInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="https://your-pulse-api.onrender.com/api"
                  placeholderTextColor="#9AA1B2"
                  style={styles.input}
                />
                <Pressable onPress={handleSaveServerUrl} disabled={savingUrl} style={styles.testBtn}>
                  <Text style={styles.testBtnText}>{savingUrl ? 'Connecting...' : 'Save & Test Server'}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <Pressable onPress={handleUseOffline} style={styles.offlineBtn}>
            <Ionicons name="phone-portrait-outline" size={17} color="#5145C8" />
            <Text style={styles.offlineText}>Continue Offline (On-Device SQLite Only)</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F6FB' },
  scroll: { paddingBottom: 36 },
  hero: {
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 30,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    alignItems: 'center',
  },
  logoBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 3 },
  brandSub: { color: '#D8D5FF', fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 3 },
  heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 18 },
  heroDesc: { color: '#E0DEFF', fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 17 },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: -14,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E9ECF5',
    shadowColor: '#252058',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  tabs: { flexDirection: 'row', backgroundColor: '#F2F3F9', borderRadius: 12, padding: 4, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabActive: { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
  tabText: { color: '#6E748B', fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: '#5145C8', fontWeight: '800' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF1F0',
    borderColor: '#F5CBC8',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  errorText: { color: '#991B1B', fontSize: 12, fontWeight: '600', flex: 1 },
  field: { marginBottom: 14 },
  label: { color: '#393B54', fontSize: 12, fontWeight: '800', marginBottom: 6 },
  input: {
    minHeight: 46,
    backgroundColor: '#F8F9FD',
    borderColor: '#DCE0EC',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: '#211F3D',
    fontSize: 14,
  },
  roleHint: { color: '#6E748B', fontSize: 11, lineHeight: 16, marginBottom: 12 },
  submitBtn: {
    minHeight: 48,
    backgroundColor: '#5145C8',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  serverCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E9ECF5',
  },
  serverHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  serverTitle: { color: '#211F3D', fontSize: 13, fontWeight: '800' },
  serverUrl: { color: '#6E748B', fontSize: 11, marginTop: 2 },
  serverToggle: { color: '#5145C8', fontSize: 12, fontWeight: '800' },
  serverEditor: { marginTop: 12, gap: 10 },
  testBtn: {
    minHeight: 42,
    backgroundColor: '#F0EEFF',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: { color: '#5145C8', fontSize: 13, fontWeight: '800' },
  offlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    paddingVertical: 10,
  },
  offlineText: { color: '#5145C8', fontSize: 13, fontWeight: '800' },
});
