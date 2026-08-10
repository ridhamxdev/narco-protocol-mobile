/**
 * Bottom tab bar — 5 tabs, matches the web sidebar order exactly:
 * Today, Calendar, Pipeline, Progress, Settings.
 */
import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crosshair, CalendarDays, Briefcase, TrendingUp, Settings2 } from 'lucide-react-native';
import { colors, spacing, TAB_BAR_BASE } from '../../theme/tokens';

export default function TabsLayout() {
  // The bar has to grow by the bottom inset, otherwise the home indicator /
  // gesture pill sits on top of the labels on modern iOS and Android devices.
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(spacing.sm, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.goldhi,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: {
          backgroundColor: colors.panel,
          borderTopColor: colors.line,
          borderTopWidth: 1,
          height: TAB_BAR_BASE + bottomPad,
          paddingTop: spacing.xs,
          paddingBottom: bottomPad,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, size }) => <Crosshair color={color} size={size ?? 22} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size ?? 22} />,
        }}
      />
      <Tabs.Screen
        name="pipeline"
        options={{
          title: 'Pipeline',
          tabBarIcon: ({ color, size }) => <Briefcase color={color} size={size ?? 22} />,
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarIcon: ({ color, size }) => <TrendingUp color={color} size={size ?? 22} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings2 color={color} size={size ?? 22} />,
        }}
      />
    </Tabs>
  );
}
