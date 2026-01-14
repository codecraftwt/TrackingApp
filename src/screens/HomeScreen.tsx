/**
 * Home Screen
 * Main tracking screen (existing app functionality)
 */

import React, {useState, useCallback} from 'react';
import {
  View,
  StyleSheet,
  StatusBar,
  useColorScheme,
  TouchableOpacity,
  Text,
  Alert,
  Platform,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import TrackingMap from '../components/TrackingMap';
import TrackingControls from '../components/TrackingControls';
import LocationInfo from '../components/LocationInfo';
import HistoryScreen from './HistoryScreen';
import {Location} from '../services/locationService';
import {TrackingSession} from '../services/locationHistoryService';
import LocationHistoryService from '../services/locationHistoryService';
import {useAuth} from '../context/AuthContext';
import {logoutUser} from '../services/authService';

const HomeScreen: React.FC = () => {
  const isDarkMode = useColorScheme() === 'dark';
  const {user, refreshUser} = useAuth();
  const [isTracking, setIsTracking] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  const [locationCount, setLocationCount] = useState(0);
  const [clearHistoryKey, setClearHistoryKey] = useState(0);
  const [sessionId, setSessionId] = useState<string>('');
  const [showHistory, setShowHistory] = useState(false);
  const [selectedSession, setSelectedSession] = useState<TrackingSession | null>(null);
  const [historicalPath, setHistoricalPath] = useState<Location[]>([]);
  const [historicalSessionName, setHistoricalSessionName] = useState<string>('');
  const [loadingHistoricalSession, setLoadingHistoricalSession] = useState(false);

  const handleStartTracking = useCallback(() => {
    // Reset tracking-related state when starting a new tracking session
    setLocationCount(0);
    setIsTracking(true);
  }, []);

  const handleStopTracking = useCallback(() => {
    setIsTracking(false);
  }, []);

  const handleClearHistory = useCallback(() => {
    setClearHistoryKey((prev) => prev + 1);
    setLocationCount(0);
    setSessionId(''); // Reset session ID when clearing history
    setHistoricalPath([]); // Clear historical path
    setHistoricalSessionName(''); // Clear historical session name
  }, []);

  const handleViewHistoricalSession = useCallback(async (session: TrackingSession) => {
    try {
      setLoadingHistoricalSession(true);
      setShowHistory(false);
      
      // Load full session details
      const fullSession = await LocationHistoryService.getTrackingSession(session.id);
      
      if (fullSession && fullSession.locations.length > 0) {
        // Sort locations by timestamp to ensure correct path order
        const sortedLocations = [...fullSession.locations].sort((a, b) => 
          (a.timestamp || 0) - (b.timestamp || 0)
        );
        
        // Filter out any invalid locations (missing lat/lng)
        const validLocations = sortedLocations.filter(
          loc => loc.latitude != null && loc.longitude != null && 
                 !isNaN(loc.latitude) && !isNaN(loc.longitude) &&
                 loc.latitude !== 0 && loc.longitude !== 0
        );
        
        if (validLocations.length > 0) {
          setHistoricalPath(validLocations);
          
          // Create session name with date/time
          const startDate = fullSession.startTime.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          setHistoricalSessionName(`Session ${startDate}`);
          setLocationCount(validLocations.length);
        } else {
          Alert.alert('Error', 'No valid location data found for this session');
        }
      } else {
        Alert.alert('Error', 'No location data found for this session');
      }
    } catch (error: any) {
      console.error('Error loading historical session:', error);
      Alert.alert('Error', 'Failed to load historical session');
    } finally {
      setLoadingHistoricalSession(false);
    }
  }, []);

  const handleLocationUpdate = useCallback((location: Location) => {
    setCurrentLocation(location);
  }, []);

  const handlePathCountChange = useCallback((count: number) => {
    // Always sync the UI counter with the actual tracked path length
    setLocationCount(count);
  }, []);

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            try {
              await logoutUser();
              await refreshUser();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Logout failed');
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={isDarkMode ? '#000' : '#fff'}
        translucent={Platform.OS === 'android'}
      />
      <SafeAreaView style={styles.container} edges={['top']}>
        {showHistory ? (
          <HistoryScreen
            onBack={() => setShowHistory(false)}
            onViewSession={handleViewHistoricalSession}
            currentSessionId={sessionId}
            isTracking={isTracking}
          />
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.userInfo}>
                <Text style={styles.welcomeText} numberOfLines={1}>
                  Welcome, {user?.displayName || user?.email || 'User'}!
                </Text>
              </View>
              <View style={styles.headerButtons}>
                <TouchableOpacity
                  style={styles.historyButton}
                  onPress={() => setShowHistory(true)}
                  activeOpacity={0.7}>
                  <Text style={styles.historyButtonText}>📜 History</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.logoutButton}
                  onPress={handleLogout}
                  activeOpacity={0.7}>
                  <Text style={styles.logoutText}>Logout</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.mapContainer}>
              <TrackingMap
                isTracking={isTracking}
                onLocationUpdate={handleLocationUpdate}
                clearHistoryKey={clearHistoryKey}
                onPathCountChange={handlePathCountChange}
                userId={user?.uid}
                sessionId={sessionId}
                onSessionIdChange={setSessionId}
                historicalPath={historicalPath.length > 0 ? historicalPath : undefined}
                historicalSessionName={historicalSessionName}
              />
              {currentLocation && !historicalPath.length && (
                <LocationInfo location={currentLocation} />
              )}
              {historicalPath.length > 0 && (
                <View style={styles.historicalSessionInfo}>
                  <Text style={styles.historicalSessionTitle}>
                    📜 {historicalSessionName}
                  </Text>
                  <Text style={styles.historicalSessionDetails}>
                    {historicalPath.length} locations • Tap "Clear History" to view current location
                  </Text>
                </View>
              )}
              <TrackingControls
                isTracking={isTracking}
                onStartTracking={handleStartTracking}
                onStopTracking={handleStopTracking}
                onClearHistory={handleClearHistory}
                locationCount={locationCount}
                hasHistory={locationCount > 0}
                isLoading={loadingHistoricalSession}
              />
            </View>
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    minHeight: 56,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {width: 0, height: 1},
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  userInfo: {
    flex: 1,
    marginRight: 12,
  },
  welcomeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  logoutButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#ff3b30',
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  mapContainer: {
    flex: 1,
  },
  historicalSessionInfo: {
    position: 'absolute',
    top: 50,
    left: 15,
    right: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    padding: 15,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  historicalSessionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  historicalSessionDetails: {
    fontSize: 14,
    color: '#666',
  },
});

export default HomeScreen;

