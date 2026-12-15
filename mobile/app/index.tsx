import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  api,
  canModifyExpense,
  getActiveStorageMode,
  getAuthUser,
  hydrateClientConfig,
  setOnUnauthorized,
} from '../src/api';
import {
  CATEGORIES,
  PAYMENT_COLORS,
  PAYMENT_TYPES,
  SORT_OPTIONS,
  formatDisplayDate,
  formatMoney,
} from '../src/constants';
import { computeDashboardData, filterAndSortExpenses } from '../src/utils/calculations';
import { exportExpensesCsv } from '../src/utils/exportCsv';
import type { AuthSession, Expense, SortOrder, StorageMode, User } from '../src/types';
import {
  EmptyState,
  FeedbackBanner,
  FilterChip,
  NavButton,
  Panel,
  StatCard,
} from '../src/components/Common';
import { AuthScreen } from '../src/components/AuthScreen';
import { ExpenseCard } from '../src/components/ExpenseCard';
import { ExpenseFormModal } from '../src/components/ExpenseFormModal';
import { ExpenseDetailModal } from '../src/components/ExpenseDetailModal';
import { ProjectDetailModal } from '../src/components/ProjectDetailModal';
import { PickerModal } from '../src/components/PickerModal';
import { DatePickerModal } from '../src/components/DatePickerModal';
import { SettingsView } from '../src/components/SettingsView';

type Tab = 'Dashboard' | 'All Expenses' | 'Projects' | 'Settings';

export default function HomeScreen() {
  const [configReady, setConfigReady] = useState(false);
  const [storageMode, setModeState] = useState<StorageMode>(getActiveStorageMode());
  const [authUser, setAuthUser] = useState<User | null>(getAuthUser());

  const [items, setItems] = useState<Expense[]>([]);
  const [tab, setTab] = useState<Tab>('Dashboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [defaultProjectForForm, setDefaultProjectForForm] = useState<string | undefined>(undefined);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [onlyMine, setOnlyMine] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [sortPickerOpen, setSortPickerOpen] = useState(false);
  const [dateFilterTarget, setDateFilterTarget] = useState<'from' | 'to' | null>(null);

  const loadExpenses = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const cfg = await hydrateClientConfig();
      setModeState(cfg.storageMode);
      setAuthUser(cfg.user);
      setConfigReady(true);

      if (cfg.storageMode === 'server' && !cfg.token) {
        setItems([]);
        setError('');
        return;
      }

      const rows = await api.listExpenses();
      setItems(rows);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load expenses.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthUser(null);
      setItems([]);
    });
    return () => setOnUnauthorized(null);
  }, []);

  useEffect(() => {
    loadExpenses(true);
  }, [loadExpenses]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && getActiveStorageMode() === 'server' && getAuthUser()) {
        loadExpenses(false);
      }
    });
    return () => subscription.remove();
  }, [loadExpenses]);

  useEffect(() => {
    if (!successMsg) return;
    const timer = setTimeout(() => setSuccessMsg(''), 4500);
    return () => clearTimeout(timer);
  }, [successMsg]);

  const dashboard = useMemo(() => computeDashboardData(items), [items]);

  const projects = useMemo(
    () => Array.from(new Set(items.map((e) => e.project).filter(Boolean))).sort(),
    [items],
  );

  const knownPayers = useMemo(
    () => Array.from(new Set(items.map((e) => e.paidBy).filter(Boolean))).sort(),
    [items],
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortExpenses(items, {
        search,
        project: projectFilter,
        category: categoryFilter,
        paymentType: paymentFilter,
        fromDate,
        toDate,
        createdById: onlyMine && authUser ? String(authUser.id) : undefined,
        sort: sortOrder,
      }),
    [items, search, projectFilter, categoryFilter, paymentFilter, fromDate, toDate, onlyMine, authUser, sortOrder],
  );

  const filteredTotal = useMemo(
    () => filteredItems.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [filteredItems],
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    projectFilter !== 'All' ||
    categoryFilter !== 'All' ||
    paymentFilter !== 'All' ||
    onlyMine ||
    fromDate !== '' ||
    toDate !== '' ||
    sortOrder !== 'newest';

  const resetFilters = () => {
    setSearch('');
    setProjectFilter('All');
    setCategoryFilter('All');
    setPaymentFilter('All');
    setOnlyMine(false);
    setFromDate('');
    setToDate('');
    setSortOrder('newest');
  };

  const openCreate = (presetProject?: string) => {
    setEditing(null);
    setDefaultProjectForForm(presetProject);
    setFormOpen(true);
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setDefaultProjectForForm(undefined);
    setFormOpen(true);
  };

  const handleSaved = async (mode: 'created' | 'updated', saved: Expense) => {
    setFormOpen(false);
    setEditing(null);
    setDefaultProjectForForm(undefined);
    await loadExpenses();
    setSuccessMsg(
      mode === 'created'
        ? `Added ${formatMoney(saved.amount)} expense for ${saved.project}.`
        : `Updated ${saved.project} expense (${formatMoney(saved.amount)}).`,
    );
  };

  const executeDeleteExpense = async (expense: Expense) => {
    try {
      await api.deleteExpense(expense.id);
      await loadExpenses();
      setSuccessMsg(`Deleted ${expense.project} expense.`);
    } catch (e) {
      Alert.alert('Delete failed', e instanceof Error ? e.message : 'Unable to delete this expense.');
    }
  };

  const confirmDeleteExpense = (expense: Expense) => {
    const prompt = `Permanently delete the ${formatMoney(Number(expense.amount))} expense for ${expense.project}?`;
    if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
      if (globalThis.confirm(`Delete expense?\n\n${prompt}`)) {
        executeDeleteExpense(expense);
      }
      return;
    }
    Alert.alert('Delete expense?', prompt, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => executeDeleteExpense(expense),
      },
    ]);
  };

  const handleExportFiltered = async () => {
    try {
      await exportExpensesCsv(filteredItems, projectFilter === 'All' ? 'filtered' : projectFilter);
    } catch (err) {
      Alert.alert('Export failed', err instanceof Error ? err.message : 'Unable to export CSV.');
    }
  };

  const refresh = () => {
    setRefreshing(true);
    loadExpenses();
  };

  const handleAuthenticated = async (session: AuthSession) => {
    setAuthUser(session.user);
    setModeState('server');
    setTab('Dashboard');
    await loadExpenses(true);
  };

  const handleSwitchToOffline = async () => {
    setModeState('local');
    setAuthUser(null);
    setTab('Dashboard');
    await loadExpenses(true);
  };

  if (configReady && storageMode === 'server' && !authUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} onSwitchToOffline={handleSwitchToOffline} />;
  }

  const currentSortLabel = SORT_OPTIONS.find((s) => s.value === sortOrder)?.label || 'Newest first';
  const checkCanModify = (exp: Expense) => canModifyExpense(exp, authUser, storageMode);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.headerWrap}>
        <LinearGradient
          colors={['#252058', '#4E42C4', '#7264E6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerTop}>
            <View style={styles.brandRow}>
              <View style={styles.logo}>
                <Ionicons name="wallet" size={21} color="#5145C8" />
              </View>
              <View>
                <Text style={styles.brand}>PULSE</Text>
                <Text style={styles.brandSub}>SMART EXPENSE TRACKER · RSR TECHNOLOGIES</Text>
              </View>
            </View>
            <Pressable onPress={() => openCreate()} style={styles.headerAdd}>
              <Ionicons name="add" color="#252058" size={18} />
              <Text style={styles.headerAddText}>Add Expense</Text>
            </Pressable>
          </View>
          <View style={styles.headerBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Business expenses, clearly tracked.</Text>
              <Text style={styles.headerCaption}>
                {storageMode === 'server' && authUser
                  ? `Signed in as ${authUser.name} (${authUser.role})`
                  : 'On-device SQLite · Offline-ready'}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      {error && tab !== 'Settings' ? (
        <FeedbackBanner
          type="error"
          title="Backend connection error"
          message={error}
          onRetry={() => loadExpenses(true)}
        />
      ) : null}

      {successMsg ? (
        <FeedbackBanner
          type="success"
          title="Saved"
          message={successMsg}
          onDismiss={() => setSuccessMsg('')}
        />
      ) : null}

      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#5145C8" />}
        keyboardShouldPersistTaps="handled"
      >
        {loading && tab !== 'Settings' ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#5145C8" />
            <Text style={styles.loadingText}>Loading expense records...</Text>
          </View>
        ) : tab === 'Dashboard' ? (
          <>
            <View style={styles.sectionHead}>
              <View>
                <Text style={styles.eyebrow}>FINANCIAL OVERVIEW</Text>
                <Text style={styles.sectionTitle}>Dashboard</Text>
              </View>
              <Text style={styles.updatedText}>{dashboard.count} records</Text>
            </View>

            <View style={styles.statsGrid}>
              <StatCard
                label="Overall Expenses"
                value={formatMoney(dashboard.total)}
                note="All recorded spending"
                icon="wallet-outline"
                tone="purple"
              />
              <StatCard
                label="This Month"
                value={formatMoney(dashboard.thisMonth)}
                note="Current calendar month"
                icon="calendar-outline"
                tone="mint"
              />
              <StatCard
                label="This Week"
                value={formatMoney(dashboard.thisWeek)}
                note="Since Monday"
                icon="trending-up-outline"
                tone="orange"
              />
              <StatCard
                label="Transactions"
                value={String(dashboard.count)}
                note="Total saved entries"
                icon="receipt-outline"
                tone="blue"
              />
              <StatCard
                label="Total Projects"
                value={String(dashboard.projectCount)}
                note="Active cost centers"
                icon="briefcase-outline"
                tone="teal"
              />
              <StatCard
                label="Average Expense"
                value={formatMoney(dashboard.averageAmount)}
                note="Per transaction"
                icon="analytics-outline"
                tone="rose"
              />
            </View>

            <Panel
              title="Project-Wise Expenses"
              subtitle="Share of overall spending by project"
              action={dashboard.projectCount ? 'View all ›' : undefined}
              onActionPress={dashboard.projectCount ? () => setTab('Projects') : undefined}
            >
              {dashboard.byProject.length ? (
                dashboard.byProject.slice(0, 6).map((p) => (
                  <Pressable
                    key={p.project}
                    onPress={() => setSelectedProject(p.project)}
                    style={styles.breakdownRow}
                  >
                    <View style={styles.breakdownTop}>
                      <Text style={styles.breakdownName} numberOfLines={1}>
                        {p.project}
                      </Text>
                      <Text style={styles.breakdownValue}>
                        {formatMoney(p.total)} · {p.percentage.toFixed(1)}%
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.max(3, p.percentage)}%` }]} />
                    </View>
                    <Text style={styles.breakdownHint}>
                      {p.count} transaction{p.count === 1 ? '' : 's'} · Tap to view project summary
                    </Text>
                  </Pressable>
                ))
              ) : (
                <EmptyState
                  title="No project expenses yet"
                  text="Add your first expense to track project-wise budgets."
                />
              )}
            </Panel>

            <Panel title="Payment Method Breakdown" subtitle="Totals across all supported payment modes">
              {dashboard.byPaymentType.map((p, index) => {
                const color = PAYMENT_COLORS[p.type] || '#5145C8';
                return (
                  <View
                    key={p.type}
                    style={[styles.paymentRow, index === 0 && { borderTopWidth: 0, paddingTop: 2 }]}
                  >
                    <View style={styles.paymentLabel}>
                      <View style={[styles.paymentDot, { backgroundColor: color }]} />
                      <View>
                        <Text style={styles.paymentName}>{p.type}</Text>
                        <Text style={styles.paymentCount}>
                          {p.count} txn{p.count === 1 ? '' : 's'} ({p.percentage.toFixed(1)}%)
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.paymentAmount, p.total === 0 && styles.paymentZero]}>
                      {formatMoney(p.total)}
                    </Text>
                  </View>
                );
              })}
            </Panel>

            <Panel
              title="Recent Transactions"
              subtitle="Tap any transaction for complete details"
              action={items.length ? 'See all ›' : undefined}
              onActionPress={items.length ? () => setTab('All Expenses') : undefined}
            >
              {dashboard.recent.length ? (
                dashboard.recent.map((expense) => (
                  <ExpenseCard
                    key={String(expense.id)}
                    expense={expense}
                    canModify={checkCanModify(expense)}
                    onPress={() => setSelectedExpense(expense)}
                    onEdit={() => openEdit(expense)}
                    onDelete={() => confirmDeleteExpense(expense)}
                  />
                ))
              ) : (
                <EmptyState
                  title="Nothing recorded yet"
                  text="Tap Add Expense to record your first business transaction."
                />
              )}
            </Panel>
          </>
        ) : tab === 'All Expenses' ? (
          <>
            <View style={styles.sectionHead}>
              <View>
                <Text style={styles.eyebrow}>TRANSACTION REGISTER</Text>
                <Text style={styles.sectionTitle}>All Expenses</Text>
              </View>
              <View style={styles.headActions}>
                {filteredItems.length > 0 ? (
                  <Pressable style={styles.exportChipBtn} onPress={handleExportFiltered}>
                    <Ionicons name="download-outline" color="#5145C8" size={16} />
                    <Text style={styles.exportChipText}>CSV</Text>
                  </Pressable>
                ) : null}
                <Pressable style={styles.smallAdd} onPress={() => openCreate()}>
                  <Ionicons name="add" color="#FFFFFF" size={17} />
                  <Text style={styles.smallAddText}>Add</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Ionicons name="search" color="#8A91A6" size={18} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search project, payer, description..."
                  placeholderTextColor="#9AA1B2"
                  style={styles.searchInput}
                />
                {search ? (
                  <Pressable onPress={() => setSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color="#9AA1B2" />
                  </Pressable>
                ) : null}
              </View>
              <Pressable onPress={() => setSortPickerOpen(true)} style={styles.sortBtn}>
                <Ionicons name="swap-vertical" size={17} color="#5145C8" />
                <Text style={styles.sortBtnText} numberOfLines={1}>
                  {sortOrder === 'newest' ? 'Newest' : sortOrder === 'oldest' ? 'Oldest' : sortOrder === 'highest' ? 'High ₹' : 'Low ₹'}
                </Text>
              </Pressable>
            </View>

            {storageMode === 'server' && authUser ? (
              <View style={styles.scopeRow}>
                <FilterChip label="All Team Expenses" active={!onlyMine} onPress={() => setOnlyMine(false)} />
                <FilterChip label="Added by Me" active={onlyMine} onPress={() => setOnlyMine(true)} />
              </View>
            ) : null}

            <Text style={styles.filterLabel}>PROJECT</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
              {['All', ...projects].map((name) => (
                <FilterChip
                  key={name}
                  label={name}
                  active={projectFilter === name}
                  onPress={() => setProjectFilter(name)}
                />
              ))}
            </ScrollView>

            <Text style={styles.filterLabel}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
              {['All', ...CATEGORIES].map((name) => (
                <FilterChip
                  key={name}
                  label={name}
                  active={categoryFilter === name}
                  onPress={() => setCategoryFilter(name)}
                />
              ))}
            </ScrollView>

            <Text style={styles.filterLabel}>PAYMENT TYPE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
              {['All', ...PAYMENT_TYPES].map((name) => (
                <FilterChip
                  key={name}
                  label={name}
                  active={paymentFilter === name}
                  onPress={() => setPaymentFilter(name)}
                />
              ))}
            </ScrollView>

            <Text style={styles.filterLabel}>DATE RANGE</Text>
            <View style={styles.dateFilterRow}>
              <Pressable onPress={() => setDateFilterTarget('from')} style={styles.dateFilterBtn}>
                <Ionicons name="calendar-outline" size={16} color="#5145C8" />
                <Text style={styles.dateFilterText} numberOfLines={1}>
                  {fromDate ? `From: ${formatDisplayDate(fromDate)}` : 'From date'}
                </Text>
              </Pressable>
              <Pressable onPress={() => setDateFilterTarget('to')} style={styles.dateFilterBtn}>
                <Ionicons name="calendar-outline" size={16} color="#5145C8" />
                <Text style={styles.dateFilterText} numberOfLines={1}>
                  {toDate ? `To: ${formatDisplayDate(toDate)}` : 'To date'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.listSummary}>
              <View>
                <Text style={styles.listSummaryText}>
                  {filteredItems.length} transaction{filteredItems.length === 1 ? '' : 's'} · {currentSortLabel}
                </Text>
                {hasActiveFilters ? (
                  <Pressable onPress={resetFilters}>
                    <Text style={styles.clearFiltersText}>Clear all filters</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.listSummaryAmount}>{formatMoney(filteredTotal)}</Text>
            </View>

            {filteredItems.map((expense) => (
              <ExpenseCard
                key={String(expense.id)}
                expense={expense}
                canModify={checkCanModify(expense)}
                onPress={() => setSelectedExpense(expense)}
                onEdit={() => openEdit(expense)}
                onDelete={() => confirmDeleteExpense(expense)}
              />
            ))}

            {!filteredItems.length ? (
              <EmptyState
                title="No matching expenses"
                text="Try clearing or adjusting your search, category, payment type, or date range filters."
              />
            ) : null}
          </>
        ) : tab === 'Projects' ? (
          <>
            <View style={styles.sectionHead}>
              <View>
                <Text style={styles.eyebrow}>PROJECT COST TRACKING</Text>
                <Text style={styles.sectionTitle}>Projects</Text>
              </View>
              <Text style={styles.updatedText}>{dashboard.projectCount} active</Text>
            </View>

            {dashboard.byProject.map((project) => (
              <Pressable
                key={project.project}
                onPress={() => setSelectedProject(project.project)}
                style={styles.projectCard}
              >
                <View style={styles.projectTop}>
                  <View style={styles.projectIcon}>
                    <Ionicons name="briefcase-outline" size={21} color="#5145C8" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.projectName} numberOfLines={1}>
                      {project.project}
                    </Text>
                    <Text style={styles.projectMeta}>
                      {project.count} transaction{project.count === 1 ? '' : 's'} · {project.percentage.toFixed(1)}% of total
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.projectAmount}>{formatMoney(project.total)}</Text>
                    <Text style={styles.projectView}>Summary ›</Text>
                  </View>
                </View>
                <View style={styles.projectBarTrack}>
                  <View style={[styles.projectBarFill, { width: `${Math.max(3, project.percentage)}%` }]} />
                </View>
              </Pressable>
            ))}

            {!dashboard.byProject.length ? (
              <EmptyState
                title="No projects yet"
                text="Projects appear automatically when you add your first expense."
              />
            ) : null}
          </>
        ) : (
          <SettingsView
            expenses={items}
            onEndpointUpdated={() => loadExpenses(true)}
            onSignedOut={() => {
              setAuthUser(null);
              setItems([]);
            }}
          />
        )}
      </ScrollView>

      <View style={styles.bottomNav}>
        <NavButton
          label="Dashboard"
          icon="grid-outline"
          activeIcon="grid"
          active={tab === 'Dashboard'}
          onPress={() => setTab('Dashboard')}
        />
        <NavButton
          label="Expenses"
          icon="receipt-outline"
          activeIcon="receipt"
          active={tab === 'All Expenses'}
          onPress={() => setTab('All Expenses')}
        />
        <Pressable onPress={() => openCreate()} style={styles.navAdd} accessibilityLabel="Add Expense">
          <Ionicons name="add" size={27} color="#FFFFFF" />
        </Pressable>
        <NavButton
          label="Projects"
          icon="briefcase-outline"
          activeIcon="briefcase"
          active={tab === 'Projects'}
          onPress={() => setTab('Projects')}
        />
        <NavButton
          label="Settings"
          icon="settings-outline"
          activeIcon="settings"
          active={tab === 'Settings'}
          onPress={() => setTab('Settings')}
        />
      </View>

      <ExpenseFormModal
        visible={formOpen}
        editing={editing}
        defaultProject={defaultProjectForForm}
        defaultPaidBy={authUser?.name}
        existingProjects={projects}
        knownPayers={knownPayers}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
          setDefaultProjectForForm(undefined);
        }}
        onSaved={handleSaved}
      />

      <ExpenseDetailModal
        expense={selectedExpense}
        canModify={selectedExpense ? checkCanModify(selectedExpense) : false}
        onClose={() => setSelectedExpense(null)}
        onEdit={openEdit}
        onDelete={confirmDeleteExpense}
      />

      <ProjectDetailModal
        projectName={selectedProject}
        expenses={items}
        overallTotal={dashboard.total}
        canModifyExpense={checkCanModify}
        onClose={() => setSelectedProject(null)}
        onAddExpense={(proj) => openCreate(proj)}
        onSelectExpense={(exp) => {
          setSelectedProject(null);
          setSelectedExpense(exp);
        }}
        onEditExpense={(exp) => {
          setSelectedProject(null);
          openEdit(exp);
        }}
        onDeleteExpense={confirmDeleteExpense}
        onFilterInAllExpenses={(proj) => {
          setProjectFilter(proj);
          setTab('All Expenses');
        }}
      />

      <PickerModal
        visible={sortPickerOpen}
        title="Sort Transactions"
        options={SORT_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
        value={sortOrder}
        onSelect={(val) => setSortOrder(val as SortOrder)}
        onClose={() => setSortPickerOpen(false)}
      />

      <DatePickerModal
        visible={dateFilterTarget !== null}
        title={dateFilterTarget === 'from' ? 'Filter From Date' : 'Filter To Date'}
        value={dateFilterTarget === 'from' ? fromDate : toDate}
        allowClear
        onSelect={(selected) => {
          if (dateFilterTarget === 'from') {
            setFromDate(selected);
            if (selected && toDate && selected > toDate) {
              setToDate(selected);
            }
          } else if (dateFilterTarget === 'to') {
            setToDate(selected);
            if (selected && fromDate && selected < fromDate) {
              setFromDate(selected);
            }
          }
        }}
        onClose={() => setDateFilterTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F6FB' },
  headerWrap: { backgroundColor: '#4E42C4' },
  header: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 2 },
  brandSub: { color: '#D8D5FF', fontSize: 9, fontWeight: '800', letterSpacing: 0.6, marginTop: 2 },
  headerAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFD66B',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
  },
  headerAddText: { color: '#252058', fontSize: 12, fontWeight: '900' },
  headerBottomRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 16 },
  headerTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  headerCaption: { color: '#DCD9FF', fontSize: 12, marginTop: 4 },
  mainScroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 28 },
  loading: { paddingVertical: 80, alignItems: 'center', gap: 12 },
  loadingText: { color: '#7D8398', fontSize: 13, fontWeight: '600' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 14 },
  eyebrow: { color: '#7D75CB', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  sectionTitle: { color: '#211F3D', fontSize: 24, fontWeight: '900', marginTop: 2 },
  updatedText: { color: '#7D8398', fontSize: 12, fontWeight: '700', paddingBottom: 4 },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exportChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0EEFF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  exportChipText: { color: '#5145C8', fontSize: 12, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  breakdownRow: { marginBottom: 14 },
  breakdownTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  breakdownName: { color: '#393B54', fontSize: 13, fontWeight: '800', flex: 1 },
  breakdownValue: { color: '#211F3D', fontSize: 13, fontWeight: '800' },
  barTrack: { height: 8, backgroundColor: '#F0EFF8', borderRadius: 9, marginTop: 7, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#5145C8', borderRadius: 9 },
  breakdownHint: { color: '#8E94A8', fontSize: 11, marginTop: 4 },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F2F7',
  },
  paymentLabel: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paymentDot: { width: 10, height: 10, borderRadius: 5 },
  paymentName: { color: '#393B54', fontSize: 13, fontWeight: '700' },
  paymentCount: { color: '#8E94A8', fontSize: 11, marginTop: 1 },
  paymentAmount: { color: '#211F3D', fontSize: 14, fontWeight: '800' },
  paymentZero: { color: '#9BA1B4', fontWeight: '600' },
  bottomNav: {
    height: 66,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E9ECF5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  navAdd: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#5145C8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -20,
    borderWidth: 4,
    borderColor: '#F5F6FB',
    shadowColor: '#5145C8',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  smallAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#5145C8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  smallAddText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE0EC',
    paddingHorizontal: 12,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, color: '#211F3D', fontSize: 13 },
  sortBtn: {
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE0EC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sortBtnText: { color: '#5145C8', fontSize: 12, fontWeight: '800' },
  scopeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  filterLabel: { color: '#7D8398', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 14, marginBottom: 8 },
  chipList: { gap: 8, paddingRight: 8 },
  dateFilterRow: { flexDirection: 'row', gap: 10 },
  dateFilterBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE0EC',
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dateFilterText: { color: '#393B54', fontSize: 12, fontWeight: '700', flex: 1 },
  listSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E9ECF5',
  },
  listSummaryText: { color: '#6E748B', fontSize: 12, fontWeight: '700' },
  clearFiltersText: { color: '#5145C8', fontSize: 12, fontWeight: '800', marginTop: 3 },
  listSummaryAmount: { color: '#211F3D', fontSize: 16, fontWeight: '900' },
  projectCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E9ECF5',
  },
  projectTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  projectIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#F0EEFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectName: { color: '#211F3D', fontSize: 15, fontWeight: '800' },
  projectMeta: { color: '#7D8398', fontSize: 12, marginTop: 3 },
  projectAmount: { color: '#211F3D', fontSize: 15, fontWeight: '900' },
  projectView: { color: '#5145C8', fontSize: 12, marginTop: 3, fontWeight: '800' },
  projectBarTrack: { height: 7, backgroundColor: '#F0EFF8', borderRadius: 6, marginTop: 12, overflow: 'hidden' },
  projectBarFill: { height: 7, backgroundColor: '#5145C8', borderRadius: 6 },
});
