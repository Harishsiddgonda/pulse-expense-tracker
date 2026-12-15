import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '../constants';
import { compareExpensesByDateDesc } from '../utils/calculations';
import type { Expense } from '../types';
import { EmptyState, Panel } from './Common';
import { ExpenseCard } from './ExpenseCard';

export function ProjectDetailModal({
  projectName,
  expenses,
  overallTotal,
  canModifyExpense = () => true,
  onClose,
  onAddExpense,
  onSelectExpense,
  onEditExpense,
  onDeleteExpense,
  onFilterInAllExpenses,
}: {
  projectName: string | null;
  expenses: Expense[];
  overallTotal: number;
  canModifyExpense?: (expense: Expense) => boolean;
  onClose: () => void;
  onAddExpense: (project: string) => void;
  onSelectExpense: (expense: Expense) => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expense: Expense) => void;
  onFilterInAllExpenses: (project: string) => void;
}) {
  const projectExpenses = useMemo(() => {
    if (!projectName) return [];
    return expenses.filter((e) => e.project === projectName).sort(compareExpensesByDateDesc);
  }, [expenses, projectName]);

  const projectTotal = useMemo(
    () => projectExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [projectExpenses],
  );

  const sharePercent = overallTotal > 0 ? (projectTotal / overallTotal) * 100 : 0;
  const average = projectExpenses.length > 0 ? projectTotal / projectExpenses.length : 0;

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const item of projectExpenses) {
      const entry = map.get(item.category) || { total: 0, count: 0 };
      entry.total += Number(item.amount || 0);
      entry.count += 1;
      map.set(item.category, entry);
    }
    return Array.from(map.entries())
      .map(([category, stats]) => ({ category, ...stats }))
      .sort((a, b) => b.total - a.total);
  }, [projectExpenses]);

  if (!projectName) return null;

  return (
    <Modal visible={!!projectName} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={22} color="#211F3D" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {projectName}
            </Text>
            <Text style={styles.headerSubtitle}>Project Expense Summary</Text>
          </View>
          <Pressable
            onPress={() => {
              onClose();
              onAddExpense(projectName);
            }}
            style={styles.addBtn}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryEyebrow}>TOTAL PROJECT SPENDING</Text>
            <Text style={styles.summaryTotal}>{formatMoney(projectTotal)}</Text>
            <View style={styles.summaryStats}>
              <View style={styles.statPill}>
                <Text style={styles.statPillLabel}>Transactions</Text>
                <Text style={styles.statPillVal}>{projectExpenses.length}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statPillLabel}>Average</Text>
                <Text style={styles.statPillVal}>{formatMoney(average)}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statPillLabel}>Overall Share</Text>
                <Text style={styles.statPillVal}>{sharePercent.toFixed(1)}%</Text>
              </View>
            </View>
          </View>

          <Panel title="Category Summary" subtitle="Breakdown for this project">
            {categoryBreakdown.length ? (
              categoryBreakdown.map((item) => {
                const pct = projectTotal > 0 ? (item.total / projectTotal) * 100 : 0;
                return (
                  <View key={item.category} style={styles.catRow}>
                    <View style={styles.catTop}>
                      <Text style={styles.catName}>{item.category}</Text>
                      <Text style={styles.catAmount}>
                        {formatMoney(item.total)} ({pct.toFixed(0)}%)
                      </Text>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${Math.max(3, pct)}%` }]} />
                    </View>
                  </View>
                );
              })
            ) : (
              <EmptyState title="No expenses recorded" text="Add an expense to this project to see category totals." />
            )}
          </Panel>

          <Panel
            title="Transaction History"
            subtitle={`${projectExpenses.length} expense${projectExpenses.length === 1 ? '' : 's'} in ${projectName}`}
            action="Open in All Expenses ›"
            onActionPress={() => {
              onClose();
              onFilterInAllExpenses(projectName);
            }}
          >
            {projectExpenses.length ? (
              projectExpenses.map((expense) => (
                <ExpenseCard
                  key={String(expense.id)}
                  expense={expense}
                  canModify={canModifyExpense(expense)}
                  onPress={() => onSelectExpense(expense)}
                  onEdit={() => onEditExpense(expense)}
                  onDelete={() => onDeleteExpense(expense)}
                />
              ))
            ) : (
              <EmptyState title="No transactions yet" text="Tap Add to log the first expense for this project." />
            )}
          </Panel>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F6FB' },
  header: {
    minHeight: 64,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECF5',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F2F1FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#211F3D', fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: '#8E94A8', fontSize: 12, marginTop: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#5145C8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 32 },
  summaryCard: {
    backgroundColor: '#2E2873',
    borderRadius: 20,
    padding: 18,
  },
  summaryEyebrow: { color: '#C6C1FC', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  summaryTotal: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 6 },
  summaryStats: { flexDirection: 'row', gap: 8, marginTop: 16 },
  statPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 10,
  },
  statPillLabel: { color: '#D3CFFE', fontSize: 10, fontWeight: '700' },
  statPillVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginTop: 3 },
  catRow: { marginBottom: 12 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  catName: { color: '#393B54', fontSize: 13, fontWeight: '700' },
  catAmount: { color: '#211F3D', fontSize: 13, fontWeight: '800' },
  track: { height: 7, backgroundColor: '#F0EFF8', borderRadius: 6, overflow: 'hidden' },
  fill: { height: 7, backgroundColor: '#5145C8', borderRadius: 6 },
});
