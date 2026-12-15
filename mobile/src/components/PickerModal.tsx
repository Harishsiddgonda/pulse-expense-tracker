import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type PickerOption = string | { label: string; value: string };

export function PickerModal({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PickerOption[];
  value: string;
  onSelect: (selected: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
            {options.map((opt) => {
              const itemValue = typeof opt === 'string' ? opt : opt.value;
              const itemLabel = typeof opt === 'string' ? opt : opt.label;
              const active = value === itemValue;
              return (
                <Pressable
                  key={itemValue}
                  onPress={() => {
                    onSelect(itemValue);
                    onClose();
                  }}
                  style={styles.option}
                >
                  <Text style={[styles.optionText, active && styles.optionActive]}>{itemLabel}</Text>
                  {active ? <Ionicons name="checkmark-circle" size={21} color="#5145C8" /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,18,44,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  handle: { width: 40, height: 4, borderRadius: 3, backgroundColor: '#D6D9E4', alignSelf: 'center', marginBottom: 14 },
  title: { color: '#211F3D', fontSize: 17, fontWeight: '800', marginBottom: 10 },
  option: {
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionText: { color: '#454962', fontSize: 14, fontWeight: '600' },
  optionActive: { color: '#5145C8', fontWeight: '800' },
});
