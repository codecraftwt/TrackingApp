import React from 'react';
import {View, Text, StyleSheet, ActivityIndicator} from 'react-native';
import {Location} from '../services/locationService';

interface LocationInfoProps {
  location: Location | null;
}

const LocationInfo: React.FC<LocationInfoProps> = ({location}) => {
  if (!location) {
    return null;
  }

  const formatCoordinate = (coord: number) => coord.toFixed(6);
  const formatSpeed = (speed?: number) => {
    if (!speed) return 'N/A';
    return `${(speed * 3.6).toFixed(1)} km/h`; // Convert m/s to km/h
  };
  const formatAccuracy = (accuracy?: number) => {
    if (!accuracy) return 'N/A';
    return `${accuracy.toFixed(0)} m`;
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Current Location</Text>
      
      {/* Road Name - Prominently Displayed */}
      <View style={styles.addressContainer}>
        {location.road ? (
          <View>
            <Text style={styles.roadText} numberOfLines={1}>
              🛣️ {location.road}
            </Text>
            {location.area && (
              <Text style={styles.areaText} numberOfLines={1}>
                📍 {location.area}
              </Text>
            )}
            {location.address && location.address !== location.road && (
              <Text style={styles.addressText} numberOfLines={1}>
                {location.address}
              </Text>
            )}
          </View>
        ) : location.address ? (
          <Text style={styles.addressText} numberOfLines={2}>
            {location.address}
          </Text>
        ) : (
          <Text style={styles.addressTextPlaceholder}>Loading address...</Text>
        )}
      </View>

      {/* Additional Details */}
      <View style={styles.detailsContainer}>
        <View style={styles.row}>
          <Text style={styles.label}>Accuracy:</Text>
          <Text style={styles.value}>{formatAccuracy(location.accuracy)}</Text>
        </View>
        {location.speed !== undefined && location.speed > 0 && (
          <View style={styles.row}>
            <Text style={styles.label}>Speed:</Text>
            <Text style={styles.value}>{formatSpeed(location.speed)}</Text>
          </View>
        )}
        <View style={styles.coordinatesContainer}>
          <Text style={styles.coordinateLabel}>
            {formatCoordinate(location.latitude)}, {formatCoordinate(location.longitude)}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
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
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  addressContainer: {
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  roadText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#007AFF',
    lineHeight: 24,
    marginBottom: 4,
  },
  areaText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
    lineHeight: 20,
    marginBottom: 2,
  },
  addressText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
    lineHeight: 20,
  },
  addressTextPlaceholder: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
  },
  detailsContainer: {
    marginTop: 4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  value: {
    fontSize: 13,
    color: '#333',
    fontWeight: '600',
  },
  coordinatesContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  coordinateLabel: {
    fontSize: 11,
    color: '#999',
    fontFamily: 'monospace',
    textAlign: 'center',
  },
});

export default LocationInfo;

