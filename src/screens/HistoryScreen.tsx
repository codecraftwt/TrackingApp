/**
 * History Screen
 * Displays all tracking session history with start/stop times
 */

import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import LocationHistoryService, {TrackingSession} from '../services/locationHistoryService';
import {useAuth} from '../context/AuthContext';

interface HistoryScreenProps {
  onBack: () => void;
  onViewSession?: (session: TrackingSession) => void;
  currentSessionId?: string; // Current active session ID
  isTracking?: boolean; // Whether tracking is currently active
}

const HistoryScreen: React.FC<HistoryScreenProps> = ({onBack, onViewSession, currentSessionId, isTracking}) => {
  const {user} = useAuth();
  const [sessions, setSessions] = useState<TrackingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    if (!user?.uid) return;

    try {
      setLoading(true);
      console.log('Loading all tracking sessions from Firestore...');
      const userSessions = await LocationHistoryService.getUserTrackingSessions(user.uid);
      console.log(`Loaded ${userSessions.length} sessions`);
      setSessions(userSessions);
    } catch (error: any) {
      console.error('Error loading sessions:', error);
      Alert.alert(
        'Error',
        error.message || 'Failed to load tracking history. Please check your internet connection and try again.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadSessions();
  };

  const handleDeleteSession = (sessionId: string) => {
    Alert.alert(
      'Delete Session',
      'Are you sure you want to delete this tracking session?',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await LocationHistoryService.deleteTrackingSession(sessionId);
              loadSessions();
            } catch (error: any) {
              Alert.alert('Error', 'Failed to delete session');
            }
          },
        },
      ],
    );
  };

  const formatDate = (date: Date): string => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatDateTime = (date: Date): string => {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (seconds?: number): string => {
    if (!seconds) return 'N/A';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
  };

  const formatDistance = (meters?: number): string => {
    if (!meters) return 'N/A';
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(2)} km`;
  };

  const renderSessionItem = ({item}: {item: TrackingSession}) => {
    // A session is only active if:
    // 1. It has no endTime
    // 2. It matches the current session ID (if tracking is active)
    // 3. It's recent (started within last 24 hours) - to avoid marking old incomplete sessions as active
    const now = new Date().getTime();
    const sessionAge = now - item.startTime.getTime();
    const isRecentSession = sessionAge < 24 * 60 * 60 * 1000; // 24 hours
    const isCurrentActiveSession = isTracking && currentSessionId && item.id === currentSessionId;
    const isActive = !item.endTime && (isCurrentActiveSession || isRecentSession);
    
    // Calculate duration:
    // - For active sessions: current time - start time
    // - For completed sessions: use stored duration, or calculate from endTime - startTime
    let duration: number | undefined;
    if (isActive) {
      duration = Math.floor((now - item.startTime.getTime()) / 1000);
    } else if (item.endTime) {
      // For completed sessions, use stored duration if available, otherwise calculate
      if (item.duration) {
        duration = item.duration;
      } else {
        duration = Math.floor((item.endTime.getTime() - item.startTime.getTime()) / 1000);
      }
    } else {
      // Session has no endTime but is not active (old incomplete session)
      // Calculate duration from start to now, but don't mark as active
      duration = Math.floor((now - item.startTime.getTime()) / 1000);
    }

    return (
      <TouchableOpacity
        style={[styles.sessionItem, isActive && styles.activeSession]}
        onPress={() => onViewSession && onViewSession(item)}
        activeOpacity={0.7}>
        <View style={styles.sessionHeader}>
          <View style={styles.sessionHeaderLeft}>
            <View style={[styles.statusIndicator, isActive && styles.statusActive]} />
            <Text style={styles.sessionTitle}>
              {isActive ? 'Active Session' : 'Completed Session'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => handleDeleteSession(item.id)}
            style={styles.deleteButton}>
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sessionDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>📍 Start:</Text>
            <Text style={styles.detailValue}>{formatDateTime(item.startTime)}</Text>
          </View>

          {item.endTime ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>🏁 End:</Text>
              <Text style={styles.detailValue}>{formatDateTime(item.endTime)}</Text>
            </View>
          ) : (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>🏁 Status:</Text>
              <Text style={[styles.detailValue, styles.activeText]}>In Progress</Text>
            </View>
          )}

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>⏱️ Duration:</Text>
            <Text style={styles.detailValue}>{formatDuration(duration)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>📏 Distance:</Text>
            <Text style={styles.detailValue}>{formatDistance(item.totalDistance)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>📍 Points:</Text>
            <Text style={styles.detailValue}>{item.locations.length} locations</Text>
          </View>

          <Text style={styles.timeAgo}>{formatDate(item.startTime)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={onBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Tracking History</Text>
            <View style={styles.placeholder} />
          </View>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.loadingText}>Loading history...</Text>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tracking History</Text>
          <View style={styles.placeholder} />
        </View>

        {sessions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyText}>No tracking history yet</Text>
            <Text style={styles.emptySubtext}>
              Start tracking to see your sessions here
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.statsContainer}>
              <Text style={styles.statsText}>
                📊 Total Sessions: {sessions.length}
              </Text>
            </View>
            <FlatList
              data={sessions}
              renderItem={renderSessionItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
              }
              initialNumToRender={20}
              maxToRenderPerBatch={20}
              windowSize={10}
              removeClippedSubviews={true}
            />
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    paddingVertical: 8,
    paddingRight: 12,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    textAlign: 'center',
  },
  placeholder: {
    width: 60,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  statsContainer: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  statsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  listContent: {
    padding: 16,
  },
  sessionItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  activeSession: {
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sessionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#999',
    marginRight: 8,
  },
  statusActive: {
    backgroundColor: '#4CAF50',
  },
  sessionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  deleteButton: {
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  deleteButtonText: {
    color: '#ff3b30',
    fontSize: 14,
    fontWeight: '600',
  },
  sessionDetails: {
    marginTop: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  detailValue: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
    flex: 2,
    textAlign: 'right',
  },
  activeText: {
    color: '#4CAF50',
    fontWeight: '600',
  },
  timeAgo: {
    fontSize: 12,
    color: '#999',
    marginTop: 8,
    fontStyle: 'italic',
  },
});

export default HistoryScreen;

