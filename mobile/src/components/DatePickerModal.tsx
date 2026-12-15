import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getLocalDateString, isValidDateString } from '../constants';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function DatePickerModal({
  visible,
  title = 'Select date',
  value,
  allowClear = false,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  value: string;
  allowClear?: boolean;
  onSelect: (dateStr: string) => void;
  onClose: () => void;
}) {
  const initialDate = useMemo(() => {
    if (isValidDateString(value)) {
      const [y, m, d] = value.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  }, [value]);

  const [cursorYear, setCursorYear] = useState(initialDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (visible) {
      setCursorYear(initialDate.getFullYear());
      setCursorMonth(initialDate.getMonth());
    }
  }, [visible, initialDate]);

  const monthLabel = useMemo(() => {
    return new Date(cursorYear, cursorMonth, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }, [cursorYear, cursorMonth]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(cursorYear, cursorMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateStr: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${cursorYear}-${String(cursorMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateStr });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [cursorYear, cursorMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const todayStr = getLocalDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterday);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color="#555B73" />
            </Pressable>
          </View>

          <View style={styles.quickRow}>
            <Pressable
              onPress={() => {
                onSelect(todayStr);
                onClose();
              }}
              style={[styles.quickBtn, value === todayStr && styles.quickBtnActive]}
            >
              <Text style={[styles.quickText, value === todayStr && styles.quickTextActive]}>Today</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onSelect(yesterdayStr);
                onClose();
              }}
              style={[styles.quickBtn, value === yesterdayStr && styles.quickBtnActive]}
            >
              <Text style={[styles.quickText, value === yesterdayStr && styles.quickTextActive]}>Yesterday</Text>
            </Pressable>
            {allowClear ? (
              <Pressable
                onPress={() => {
                  onSelect('');
                  onClose();
                }}
                style={styles.quickBtn}
              >
                <Text style={styles.clearText}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.monthNav}>
            <Pressable onPress={() => shiftMonth(-1)} style={styles.navArrow} hitSlop={8}>
              <Ionicons name="chevron-back" size={20} color="#393B54" />
            </Pressable>
            <Text style={styles.monthTitle}>{monthLabel}</Text>
            <Pressable onPress={() => shiftMonth(1)} style={styles.navArrow} hitSlop={8}>
              <Ionicons name="chevron-forward" size={20} color="#393B54" />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekday}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }
              const selected = cell.dateStr === value;
              const isToday = cell.dateStr === todayStr;
              return (
                <Pressable
                  key={cell.dateStr}
                  onPress={() => {
                    onSelect(cell.dateStr!);
                    onClose();
                  }}
                  style={[styles.dayCell, isToday && !selected && styles.todayCell, selected && styles.selectedCell]}
                >
                  <Text style={[styles.dayText, isToday && !selected && styles.todayText, selected && styles.selectedText]}>
                    {cell.day}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,18,44,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 6,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { color: '#211F3D', fontSize: 17, fontWeight: '800' },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  quickBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F3F4F9',
  },
  quickBtnActive: { backgroundColor: '#EEEAFE' },
  quickText: { color: '#555B73', fontSize: 12, fontWeight: '700' },
  quickTextActive: { color: '#5145C8' },
  clearText: { color: '#C81E1E', fontSize: 12, fontWeight: '700' },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F4F5FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { color: '#211F3D', fontSize: 15, fontWeight: '800' },
  weekRow: { flexDirection: 'row', marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center', color: '#8E94A8', fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  todayCell: { borderWidth: 1, borderColor: '#5145C8' },
  selectedCell: { backgroundColor: '#5145C8' },
  dayText: { color: '#2D2E49', fontSize: 13, fontWeight: '600' },
  todayText: { color: '#5145C8', fontWeight: '800' },
  selectedText: { color: '#FFFFFF', fontWeight: '800' },
});
