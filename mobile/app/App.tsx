import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { getWeather } from './src/api/client';
import type { StationSummary } from './src/api/types';
import { FadeIn } from './src/components/anim';
import { SkyBackground } from './src/components/sky';
import { LocationProvider, useLocation } from './src/location';
import { ProfileProvider } from './src/profile';
import { initPush } from './src/push';
import AlertsScreen from './src/screens/AlertsScreen';
import LocationScreen from './src/screens/LocationScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import OverviewScreen from './src/screens/OverviewScreen';
import PlannerScreen from './src/screens/PlannerScreen';
import RouteScreen from './src/screens/RouteScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import StationDetailScreen from './src/screens/StationDetailScreen';
import WeatherScreen from './src/screens/WeatherScreen';
import { KEYS, readJSON } from './src/storage';
import { glass, skyFor, text } from './src/theme';
import type { SkyKind } from './src/theme';

type Tab = 'overview' | 'weather' | 'planner' | 'route' | 'alerts';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'overview', label: 'Không khí', icon: '🌫️' },
  { id: 'weather', label: 'Thời tiết', icon: '⛅' },
  { id: 'planner', label: 'Chọn giờ', icon: '🏃' },
  { id: 'route', label: 'Đường đi', icon: '🛵' },
  { id: 'alerts', label: 'Cảnh báo', icon: '🔔' },
];

function TabBar({ tab, onSelect, bottom }: { tab: Tab; onSelect: (t: Tab) => void; bottom: number }) {
  const [width, setWidth] = useState(0);
  const index = TABS.findIndex(t => t.id === tab);
  const x = useRef(new Animated.Value(0)).current;
  const tabWidth = width / TABS.length;

  useEffect(() => {
    Animated.spring(x, { toValue: index * tabWidth, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
  }, [index, tabWidth, x]);

  return (
    <View style={[styles.tabBar, { bottom: bottom + 10 }]} onLayout={e => setWidth(e.nativeEvent.layout.width - 12)}>
      {width > 0 ? (
        <Animated.View style={[styles.indicator, { width: tabWidth, transform: [{ translateX: x }] }]} />
      ) : null}
      {TABS.map(t => {
        const active = t.id === tab;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(t.id)}
            style={styles.tab}>
            <Text style={[styles.tabIcon, active && styles.tabIconOn]}>{t.icon}</Text>
            <Text style={[styles.tabLabel, active && styles.tabLabelOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Main() {
  const insets = useSafeAreaInsets();
  const { place } = useLocation();
  const [tab, setTab] = useState<Tab>('overview');
  const [station, setStation] = useState<StationSummary | null>(null);
  const [pickingPlace, setPickingPlace] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [sky, setSky] = useState<SkyKind>('clear-day');

  useEffect(() => {
    readJSON<boolean>(KEYS.onboarded, false).then(done => {
      if (!done) {
        setOnboarded(false);
      }
    });
  }, []);

  // US7.2: tapping a push notification opens the alerts tab
  useEffect(
    () =>
      initPush(() => {
        setStation(null);
        setSettingsOpen(false);
        setTab('alerts');
      }),
    [],
  );

  // The whole app sits under a sky that follows the current weather and time of day
  useEffect(() => {
    getWeather(place.lat, place.lon).then(
      w => setSky(skyFor(w.current.weatherCode, w.fetchedAt)),
      // No weather for this place: still pick day or night from the clock
      () => setSky(skyFor(null, new Date().toISOString())),
    );
  }, [place]);

  // Android back button closes the station detail or place picker instead of the app
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pickingPlace) {
        setPickingPlace(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (station) {
        setStation(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [station, pickingPlace, settingsOpen]);

  const selectTab = (id: Tab) => {
    setStation(null);
    setPickingPlace(false);
    setSettingsOpen(false);
    setTab(id);
  };

  const screenKey = !onboarded ? 'onboarding' : pickingPlace ? 'place' : settingsOpen ? 'settings' : station ? `station-${station.id}` : tab;

  return (
    <View style={styles.root}>
      <SkyBackground kind={sky} />
      <View style={[styles.content, { paddingTop: insets.top }]}>
        <FadeIn key={screenKey} style={styles.content}>
          {!onboarded ? (
            <OnboardingScreen onDone={() => setOnboarded(true)} />
          ) : pickingPlace ? (
            <LocationScreen onDone={() => setPickingPlace(false)} />
          ) : settingsOpen ? (
            <SettingsScreen onDone={() => setSettingsOpen(false)} />
          ) : station ? (
            <StationDetailScreen station={station} onBack={() => setStation(null)} />
          ) : tab === 'overview' ? (
            <OverviewScreen
              onOpen={setStation}
              onPickPlace={() => setPickingPlace(true)}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenPlanner={() => selectTab('planner')}
              onOpenWeather={() => selectTab('weather')}
            />
          ) : tab === 'weather' ? (
            <WeatherScreen
              onPickPlace={() => setPickingPlace(true)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          ) : tab === 'planner' ? (
            <PlannerScreen />
          ) : tab === 'route' ? (
            <RouteScreen />
          ) : (
            <AlertsScreen />
          )}
        </FadeIn>
      </View>
      {onboarded ? <TabBar tab={tab} onSelect={selectTab} bottom={insets.bottom} /> : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <LocationProvider>
        <ProfileProvider>
          <Main />
        </ProfileProvider>
      </LocationProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1530' },
  content: { flex: 1 },
  tabBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    padding: 6,
    borderRadius: 28,
    backgroundColor: '#0E1A34',
    backgroundImage: 'linear-gradient(180deg, #182A50 0%, #0C162E 100%)',
    // Cards with shadows are drawn on raised layers on Android; keep the tab bar above them
    zIndex: 10,
    elevation: 24,
    borderWidth: 1,
    borderColor: glass.border,
    boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
  },
  indicator: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 6,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  tabIcon: { fontSize: 20, opacity: 0.7 },
  tabIconOn: { opacity: 1, transform: [{ scale: 1.12 }] },
  tabLabel: { fontSize: 11, color: text.faint, marginTop: 2, fontWeight: '600' },
  tabLabelOn: { color: text.primary, fontWeight: '800' },
});
