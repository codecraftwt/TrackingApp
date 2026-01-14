import React from 'react';
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';

interface TrackingControlsProps {
  isTracking: boolean;
  onStartTracking: () => void;
  onStopTracking: () => void;
  onClearHistory?: () => void;
  isLoading?: boolean;
  locationCount?: number;
  hasHistory?: boolean;
}

const TrackingControls: React.FC<TrackingControlsProps> = ({
  isTracking,
  onStartTracking,
  onStopTracking,
  onClearHistory,
  isLoading = false,
  locationCount = 0,
  hasHistory = false,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.infoContainer}>
        <Text style={styles.infoText}>
          {isTracking
            ? `🟢 Tracking... ${locationCount} points`
            : hasHistory
            ? `📍 ${locationCount} locations tracked`
            : 'Ready to track'}
        </Text>
      </View>

      <View style={styles.buttonRow}>
        {hasHistory && !isTracking && onClearHistory && (
          <TouchableOpacity
            style={[styles.button, styles.clearButton]}
            onPress={onClearHistory}>
            <Text style={styles.buttonText}>Clear History</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[
            styles.button,
            isTracking ? styles.stopButton : styles.startButton,
            isLoading && styles.buttonDisabled,
            hasHistory && !isTracking && onClearHistory && styles.buttonWithClear,
          ]}
          onPress={isTracking ? onStopTracking : onStartTracking}
          disabled={isLoading}>
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {isTracking ? 'Stop Tracking' : 'Start Tracking'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: 20,
    paddingBottom: 40,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  infoContainer: {
    marginBottom: 15,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    flex: 1,
  },
  buttonWithClear: {
    flex: 1,
  },
  clearButton: {
    backgroundColor: '#9E9E9E',
    flex: 0.6,
  },
  startButton: {
    backgroundColor: '#4CAF50',
  },
  stopButton: {
    backgroundColor: '#F44336',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default TrackingControls;

