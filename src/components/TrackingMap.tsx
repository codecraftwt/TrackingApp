import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View, ActivityIndicator, Platform, AppState} from 'react-native';
import MapView, {
  Marker,
  Polyline,
  Circle,
  PROVIDER_GOOGLE,
  Region,
} from 'react-native-maps';
import LocationService, {Location} from '../services/locationService';
import GeocodingService from '../services/geocodingService';
import LocationHistoryService from '../services/locationHistoryService';

interface TrackingMapProps {
  isTracking: boolean;
  onLocationUpdate?: (location: Location) => void;
  clearHistoryKey?: number;
  onPathCountChange?: (count: number) => void;
  userId?: string;
  sessionId?: string;
  onSessionIdChange?: (sessionId: string) => void;
  historicalPath?: Location[];
  historicalSessionName?: string;
}

// Helper function to calculate bearing between two points
const calculateBearing = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const λ1 = lon1 * Math.PI / 180;
  const λ2 = lon2 * Math.PI / 180;
  
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) -
            Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const θ = Math.atan2(y, x);
  
  return (θ * 180 / Math.PI + 360) % 360;
};

// Helper function to calculate perpendicular distance from point to line
const perpendicularDistance = (point: {latitude: number, longitude: number}, 
                              lineStart: {latitude: number, longitude: number}, 
                              lineEnd: {latitude: number, longitude: number}): number => {
  if (lineStart.latitude === lineEnd.latitude && lineStart.longitude === lineEnd.longitude) {
    // Line is actually a point
    const dx = lineStart.longitude - point.longitude;
    const dy = lineStart.latitude - point.latitude;
    return Math.sqrt(dx * dx + dy * dy);
  }
  
  // Calculate area of triangle formed by the three points
  const area = Math.abs(
    (lineEnd.longitude - lineStart.longitude) * (lineStart.latitude - point.latitude) -
    (lineStart.longitude - point.longitude) * (lineEnd.latitude - lineStart.latitude)
  );
  
  // Calculate length of the line segment
  const lineLength = Math.sqrt(
    Math.pow(lineEnd.longitude - lineStart.longitude, 2) +
    Math.pow(lineEnd.latitude - lineStart.latitude, 2)
  );
  
  return area / lineLength;
};

// Douglas-Peucker path simplification algorithm
const simplifyPath = (points: Location[], tolerance: number): Location[] => {
  if (points.length <= 2) return points;
  
  // Find the point with the maximum distance from line between start and end
  let maxDistance = 0;
  let maxIndex = 0;
  const start = points[0];
  const end = points[points.length - 1];
  
  for (let i = 1; i < points.length - 1; i++) {
    const distance = perpendicularDistance(
      points[i],
      start,
      end
    );
    
    if (distance > maxDistance) {
      maxDistance = distance;
      maxIndex = i;
    }
  }
  
  // If max distance is greater than tolerance, recursively simplify
  if (maxDistance > tolerance) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), tolerance);
    const right = simplifyPath(points.slice(maxIndex), tolerance);
    
    // Concatenate and remove duplicate (the maxIndex point will be in both)
    return left.slice(0, left.length - 1).concat(right);
  } else {
    // All points are within tolerance, return just the endpoints
    return [points[0], points[points.length - 1]];
  }
};

// ==================== KALMAN FILTER IMPLEMENTATION ====================

class KalmanFilter {
  private Q: number; // Process noise covariance
  private R: number; // Measurement noise covariance
  private P: number; // Estimation error covariance
  private X: number; // Estimated value
  private K: number; // Kalman gain
  
  constructor(initialValue: number, initialError: number = 1, processNoise: number = 0.1, measurementNoise: number = 1) {
    this.Q = processNoise;
    this.R = measurementNoise;
    this.P = initialError;
    this.X = initialValue;
    this.K = 0;
  }
  
  update(measurement: number, measurementNoise?: number): number {
    // Prediction update
    this.P = this.P + this.Q;
    
    // Measurement update
    const R = measurementNoise !== undefined ? measurementNoise : this.R;
    this.K = this.P / (this.P + R);
    this.X = this.X + this.K * (measurement - this.X);
    this.P = (1 - this.K) * this.P;
    
    return this.X;
  }
  
  get value(): number {
    return this.X;
  }
  
  reset(value: number, error: number = 1): void {
    this.P = error;
    this.X = value;
    this.K = 0;
  }
  
  // Set process noise dynamically
  setProcessNoise(noise: number): void {
    this.Q = noise;
  }
}

// ==================== ENHANCED GPS KALMAN FILTER ====================

class EnhancedGPSKalmanFilter {
  private latFilter: KalmanFilter;
  private lonFilter: KalmanFilter;
  private lastUpdateTime: number;
  private stationaryMode: boolean;
  private lastKnownGoodLocation: {latitude: number; longitude: number} | null;
  
  constructor(initialLat: number, initialLon: number) {
    // Initialize with very low process noise for stationary mode
    this.latFilter = new KalmanFilter(initialLat, 0.000001, 0.00000001, 0.00001);
    this.lonFilter = new KalmanFilter(initialLon, 0.000001, 0.00000001, 0.00001);
    this.lastUpdateTime = Date.now();
    this.stationaryMode = true;
    this.lastKnownGoodLocation = {latitude: initialLat, longitude: initialLon};
  }
  
  update(latitude: number, longitude: number, accuracy: number, speed: number = 0, isStationary: boolean = false): {latitude: number; longitude: number} {
    const now = Date.now();
    const dt = (now - this.lastUpdateTime) / 1000;
    this.lastUpdateTime = now;
    
    // Adjust process noise based on movement state
    let processNoise: number;
    
    if (isStationary || !this.stationaryMode && speed < 0.5) {
      // User is stationary or moving very slowly
      processNoise = 0.00000001; // Very low process noise
      this.stationaryMode = true;
    } else if (speed > 2) {
      // User is moving fast
      processNoise = 0.0001; // Higher process noise to adapt quickly
      this.stationaryMode = false;
    } else {
      // User is moving moderately
      processNoise = 0.00001;
      this.stationaryMode = false;
    }
    
    // Update process noise
    this.latFilter.setProcessNoise(processNoise);
    this.lonFilter.setProcessNoise(processNoise);
    
    // Adjust measurement noise based on accuracy
    // 1 meter ≈ 0.000009 degrees
    const accuracyInDegrees = accuracy * 0.000009;
    let measurementNoise = accuracyInDegrees;
    
    // Penalize poor accuracy readings
    if (accuracy > 30) measurementNoise *= 2;
    if (accuracy > 50) measurementNoise *= 3;
    
    // Update filters with new measurements
    const filteredLat = this.latFilter.update(latitude, measurementNoise);
    const filteredLon = this.lonFilter.update(longitude, measurementNoise);
    
    // When in stationary mode, blend towards last known good location
    if (this.stationaryMode && this.lastKnownGoodLocation) {
      const blendFactor = 0.8; // 80% weight to last known good location
      const blendedLat = filteredLat * (1 - blendFactor) + this.lastKnownGoodLocation.latitude * blendFactor;
      const blendedLon = filteredLon * (1 - blendFactor) + this.lastKnownGoodLocation.longitude * blendFactor;
      
      return {
        latitude: blendedLat,
        longitude: blendedLon
      };
    } else {
      // Update last known good location when moving
      this.lastKnownGoodLocation = {latitude: filteredLat, longitude: filteredLon};
      return {
        latitude: filteredLat,
        longitude: filteredLon
      };
    }
  }
  
  reset(latitude: number, longitude: number): void {
    this.latFilter.reset(latitude);
    this.lonFilter.reset(longitude);
    this.lastUpdateTime = Date.now();
    this.lastKnownGoodLocation = {latitude, longitude};
    this.stationaryMode = true;
  }
  
  getValues(): {latitude: number; longitude: number} {
    if (this.lastKnownGoodLocation) {
      return this.lastKnownGoodLocation;
    }
    return {
      latitude: this.latFilter.value,
      longitude: this.lonFilter.value
    };
  }
}

// ==================== MOVEMENT DETECTOR ====================

class MovementDetector {
  private movementHistory: Array<{location: Location; timestamp: number; distance: number}> = [];
  private stationarySamples: number = 0;
  private movingSamples: number = 0;
  private isCurrentlyMoving: boolean = false;
  private lastStationaryLocation: Location | null = null;
  private movementStartTime: number | null = null;
  
  // Configuration
  private readonly REQUIRED_STATIONARY_SAMPLES = 3;
  private readonly REQUIRED_MOVING_SAMPLES = 2;
  private readonly STATIONARY_DISTANCE_THRESHOLD = 5; // meters
  private readonly MOVEMENT_DISTANCE_THRESHOLD = 10; // meters
  private readonly MIN_SPEED_FOR_MOVEMENT = 0.5; // m/s
  
  constructor() {}
  
  // Calculate distance between two coordinates
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
  
  // Detect movement with hysteresis
  detectMovement(newLocation: Location, previousLocation: Location | null): {isMoving: boolean; distance: number} {
    if (!previousLocation) {
      // First location, assume stationary
      this.lastStationaryLocation = newLocation;
      return {isMoving: false, distance: 0};
    }
    
    // Calculate distance from previous location
    const distance = this.calculateDistance(
      previousLocation.latitude,
      previousLocation.longitude,
      newLocation.latitude,
      newLocation.longitude
    );
    
    // Get speed from location or calculate from distance and time
    const speed = newLocation.speed || 0;
    const accuracy = newLocation.accuracy || 0;
    
    // Determine if this sample indicates movement
    const isSampleMoving = 
      (speed > this.MIN_SPEED_FOR_MOVEMENT) || 
      (distance > this.MOVEMENT_DISTANCE_THRESHOLD && accuracy < 20);
    
    const isSampleStationary = 
      distance < this.STATIONARY_DISTANCE_THRESHOLD && 
      speed < this.MIN_SPEED_FOR_MOVEMENT;
    
    // Add to history
    this.movementHistory.push({
      location: newLocation,
      timestamp: Date.now(),
      distance
    });
    
    // Keep only recent history
    if (this.movementHistory.length > 10) {
      this.movementHistory.shift();
    }
    
    // Update sample counters
    if (isSampleMoving) {
      this.movingSamples++;
      this.stationarySamples = 0;
    } else if (isSampleStationary) {
      this.stationarySamples++;
      this.movingSamples = 0;
    }
    
    // State transitions with hysteresis
    if (!this.isCurrentlyMoving) {
      // Currently stationary, check if should start moving
      if (this.movingSamples >= this.REQUIRED_MOVING_SAMPLES) {
        this.isCurrentlyMoving = true;
        this.movementStartTime = Date.now();
        console.log('🚶 User started moving');
      } else if (isSampleStationary && this.stationarySamples >= this.REQUIRED_STATIONARY_SAMPLES) {
        // Update stationary location
        this.lastStationaryLocation = newLocation;
      }
    } else {
      // Currently moving, check if should stop
      if (this.stationarySamples >= this.REQUIRED_STATIONARY_SAMPLES) {
        this.isCurrentlyMoving = false;
        this.lastStationaryLocation = newLocation;
        this.movementStartTime = null;
        console.log('⏸️ User stopped moving');
      }
    }
    
    return {
      isMoving: this.isCurrentlyMoving,
      distance
    };
  }
  
  getLastStationaryLocation(): Location | null {
    return this.lastStationaryLocation;
  }
  
  reset(): void {
    this.movementHistory = [];
    this.stationarySamples = 0;
    this.movingSamples = 0;
    this.isCurrentlyMoving = false;
    this.lastStationaryLocation = null;
    this.movementStartTime = null;
  }
  
  isUserMoving(): boolean {
    return this.isCurrentlyMoving;
  }
}

// ==================== PATH MANAGER ====================

class PathManager {
  private pathSegments: Location[][] = [];
  private currentSegment: Location[] = [];
  private lastAddedLocation: Location | null = null;
  
  constructor() {}
  
  // Add location to path with intelligent filtering
  addLocation(location: Location, isUserMoving: boolean, minDistance: number = 8): Location[] {
    // If we don't have a last added location, start a new segment
    if (!this.lastAddedLocation) {
      this.currentSegment = [location];
      this.lastAddedLocation = location;
      return this.getAllLocations();
    }
    
    // Calculate distance from last added point
    const distance = this.calculateDistance(
      this.lastAddedLocation.latitude,
      this.lastAddedLocation.longitude,
      location.latitude,
      location.longitude
    );
    
    if (isUserMoving) {
      // User is moving - add point if moved enough distance
      if (distance >= minDistance) {
        this.currentSegment.push(location);
        this.lastAddedLocation = location;
      }
    } else {
      // User is stationary
      if (this.currentSegment.length > 0) {
        // End current segment and start fresh
        this.pathSegments.push([...this.currentSegment]);
        this.currentSegment = [this.lastAddedLocation]; // Keep last good point as reference
      }
      // Don't add stationary points to avoid drift
    }
    
    return this.getAllLocations();
  }
  
  // End current segment (call when tracking stops or user changes state)
  endCurrentSegment(): void {
    if (this.currentSegment.length > 0) {
      this.pathSegments.push([...this.currentSegment]);
      this.currentSegment = [];
    }
  }
  
  // Get all locations from all segments
  getAllLocations(): Location[] {
    const allLocations: Location[] = [];
    this.pathSegments.forEach(segment => {
      allLocations.push(...segment);
    });
    if (this.currentSegment.length > 0) {
      allLocations.push(...this.currentSegment);
    }
    return allLocations;
  }
  
  // Get simplified path
  getSimplifiedPath(tolerance: number = 0.00002): Location[] {
    const allLocations = this.getAllLocations();
    if (allLocations.length <= 2) return allLocations;
    
    return simplifyPath(allLocations, tolerance);
  }
  
  // Clear all paths
  clear(): void {
    this.pathSegments = [];
    this.currentSegment = [];
    this.lastAddedLocation = null;
  }
  
  // Calculate distance between two coordinates (duplicate for convenience)
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}

// ==================== MAIN COMPONENT ====================

const TrackingMap: React.FC<TrackingMapProps> = ({
  isTracking,
  onLocationUpdate,
  clearHistoryKey,
  onPathCountChange,
  userId,
  sessionId,
  onSessionIdChange,
  historicalPath,
  historicalSessionName,
}) => {
  const isHistoricalMode = !!historicalPath && historicalPath.length > 0;
  const mapRef = useRef<MapView>(null);
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  const [trackingPath, setTrackingPath] = useState<Location[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [region, setRegion] = useState<Region | null>(null);
  
  // Refs
  const lastGeocodeTime = useRef<number>(0);
  const lastTrackedLocation = useRef<Location | null>(null);
  const initialTrackingLocation = useRef<Location | null>(null);
  const currentSessionIdRef = useRef<string | null>(sessionId || null);
  const lastStoredLocationTime = useRef<number>(0);
  const lastUpdateTime = useRef<number>(0);
  const appState = useRef(AppState.currentState);
  const lastForcedStoreTime = useRef<number>(0);
  
  // Enhanced refs
  const movementDetector = useRef<MovementDetector>(new MovementDetector());
  const pathManager = useRef<PathManager>(new PathManager());
  const enhancedKalmanFilter = useRef<EnhancedGPSKalmanFilter | null>(null);
  
  // Constants
  const GEOCODE_THROTTLE_MS = 3000;
  const STORE_LOCATION_INTERVAL_MS = 5000;
  const FORCE_STORE_INTERVAL_MS = 30000;
  const MAX_ACCEPTABLE_ACCURACY_METERS = 30;
  const MIN_MOVEMENT_DISTANCE_METERS = 8;
  const PATH_SIMPLIFICATION_TOLERANCE = 0.00003;

  // Helper function to calculate distance
  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  useEffect(() => {
    initializeLocation();

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        console.log('App has come to the foreground!');
        if (!isTracking) {
          LocationService.getCurrentPosition().then((location) => {
            if (location) {
              handleLocationUpdate(location, false);
            }
          });
        }
      } else if (
        appState.current === 'active' &&
        nextAppState.match(/inactive|background/)
      ) {
        console.log('App has gone to the background!');
      }
      appState.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (isTracking) {
      startTracking();
    } else {
      stopTracking();
      LocationService.getCurrentPosition().then((location) => {
        if (location) {
          handleLocationUpdate(location, false);
        }
      });
    }
  }, [isTracking]);

  useEffect(() => {
    if (sessionId) {
      currentSessionIdRef.current = sessionId;
    } else {
      currentSessionIdRef.current = null;
    }
  }, [sessionId]);

  useEffect(() => {
    if (clearHistoryKey && clearHistoryKey > 0 && !isHistoricalMode) {
      setTrackingPath([]);
      movementDetector.current.reset();
      pathManager.current.clear();
      if (enhancedKalmanFilter.current) {
        enhancedKalmanFilter.current.reset(0, 0);
      }
    }
  }, [clearHistoryKey, isHistoricalMode]);

  useEffect(() => {
    if (historicalPath && historicalPath.length > 0) {
      const sortedPath = [...historicalPath].sort((a, b) => 
        (a.timestamp || 0) - (b.timestamp || 0)
      );
      
      const validPath = sortedPath.filter(
        loc => loc.latitude != null && loc.longitude != null && 
               !isNaN(loc.latitude) && !isNaN(loc.longitude) &&
               loc.latitude !== 0 && loc.longitude !== 0
      );
      
      if (validPath.length > 0) {
        setTrackingPath(validPath);
        
        if (mapRef.current && validPath.length >= 2) {
          const coordinates = validPath.map((loc) => ({
            latitude: loc.latitude,
            longitude: loc.longitude,
          }));

          setTimeout(() => {
            mapRef.current?.fitToCoordinates(coordinates, {
              edgePadding: {
                top: 100,
                right: 50,
                bottom: 200,
                left: 50,
              },
              animated: true,
            });
          }, 500);
        } else if (mapRef.current && validPath.length === 1) {
          setTimeout(() => {
            mapRef.current?.animateToRegion({
              latitude: validPath[0].latitude,
              longitude: validPath[0].longitude,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            }, 500);
          }, 500);
        }
      } else {
        console.warn('No valid coordinates in historical path');
        setTrackingPath([]);
      }
    } else if (!historicalPath) {
      if (isHistoricalMode) {
        setTrackingPath([]);
      }
    }
  }, [historicalPath]);

  useEffect(() => {
    if (onPathCountChange) {
      onPathCountChange(trackingPath.length);
    }
  }, [trackingPath.length, onPathCountChange]);

  const fetchAddress = async (location: Location, retryCount: number = 0): Promise<Location> => {
    try {
      const geocodingResult = await GeocodingService.getAddressFromCoordinates(
        location.latitude,
        location.longitude,
      );
      if (geocodingResult) {
        return {
          ...location,
          address: geocodingResult.address,
          road: geocodingResult.road,
          area: geocodingResult.area,
        };
      } else if (retryCount < 2) {
        console.log(`Geocoding failed, retrying... (attempt ${retryCount + 1})`);
        await new Promise<void>((resolve) => setTimeout(resolve, 1000));
        return fetchAddress(location, retryCount + 1);
      }
    } catch (error) {
      console.error('Error fetching address:', error);
    }
    return location;
  };

  const initializeLocation = async () => {
    const hasPermission = await LocationService.requestPermissions();
    if (!hasPermission) {
      setIsLoading(false);
      return;
    }

    const maxLoadingTimeout = setTimeout(() => {
      console.warn('Location fetch taking too long, showing map anyway');
      setIsLoading(false);
    }, 35000);

    console.log('Fetching initial location...');
    let location = await LocationService.getCurrentPosition(false);
    
    if (location) {
      clearTimeout(maxLoadingTimeout);
      
      if (location.latitude === 0 && location.longitude === 0) {
        console.warn('Invalid location received (0,0), retrying...');
        setTimeout(async () => {
          const retryLocation = await LocationService.getCurrentPosition(false);
          if (retryLocation && retryLocation.latitude !== 0 && retryLocation.longitude !== 0) {
            handleLocationUpdate(retryLocation, false);
            setIsLoading(false);
          } else {
            setIsLoading(false);
          }
        }, 3000);
        return;
      }

      console.log('Initial location received:', {
        lat: location.latitude.toFixed(6),
        lng: location.longitude.toFixed(6),
        accuracy: location.accuracy
      });

      handleLocationUpdate(location, false);
      setIsLoading(false);
      
      if (location.accuracy && location.accuracy > MAX_ACCEPTABLE_ACCURACY_METERS) {
        console.warn('Initial location accuracy is poor:', location.accuracy, 'meters. Will try for better accuracy...');
        setTimeout(async () => {
          const retryLocation = await LocationService.getCurrentPosition(false);
          if (retryLocation && retryLocation.accuracy && location!.accuracy && retryLocation.accuracy < location!.accuracy) {
            console.log('Better location accuracy obtained:', retryLocation.accuracy, 'meters');
            handleLocationUpdate(retryLocation, false);
          }
        }, 5000);
      }
    } else {
      console.log('First location fetch failed, retrying with cached location allowed...');
      setTimeout(async () => {
        const retryLocation = await LocationService.getCurrentPosition(true);
        clearTimeout(maxLoadingTimeout);
        if (retryLocation) {
          handleLocationUpdate(retryLocation, false);
        } else {
          console.warn('Could not get initial location after all attempts. Map will show with native location indicator.');
        }
        setIsLoading(false);
      }, 2000);
    }
  };

  const handleLocationUpdate = async (location: Location, isTrackingUpdate: boolean) => {
    if (isHistoricalMode && !isTrackingUpdate) {
      return;
    }

    const locationWithAddress = await fetchAddress(location);
    
    if (!isTrackingUpdate) {
      if (currentLocation) {
        const distance = calculateDistance(
          currentLocation.latitude,
          currentLocation.longitude,
          location.latitude,
          location.longitude,
        );
        
        if (distance < 3) {
          return;
        }
      }
      
      setCurrentLocation(locationWithAddress);
      
      const accuracyDelta = location.accuracy 
        ? Math.max(location.accuracy / 111000, 0.001)
        : 0.005;
      
      const minDelta = 0.005;
      const maxDelta = 0.05;
      
      const newRegion: Region = {
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: Math.min(Math.max(accuracyDelta * 2, minDelta), maxDelta),
        longitudeDelta: Math.min(Math.max(accuracyDelta * 2, minDelta), maxDelta),
      };
      
      if (!region) {
        setRegion(newRegion);
      } else {
        setRegion(newRegion);
        setTimeout(() => {
          mapRef.current?.animateToRegion(newRegion, 1000);
        }, 100);
      }
      
      if (onLocationUpdate) {
        onLocationUpdate(locationWithAddress);
      }
    }
  };

  const startTracking = async () => {
    const hasPermission = await LocationService.requestPermissions(true);
    if (!hasPermission) {
      console.warn('Background location permission not granted, tracking may stop when app is minimized');
    }

    setTrackingPath([]);
    movementDetector.current.reset();
    pathManager.current.clear();
    lastTrackedLocation.current = null;
    initialTrackingLocation.current = null;
    lastStoredLocationTime.current = 0;
    lastForcedStoreTime.current = 0;
    
    console.log('Getting fresh location for tracking start...');
    const freshLocation = await LocationService.getCurrentPosition(false);
    
    if (freshLocation) {
      if (freshLocation.latitude === 0 && freshLocation.longitude === 0) {
        console.warn('Invalid location received (0,0) at tracking start');
      } else {
        const locationWithAddress = await fetchAddress(freshLocation);
        
        if (locationWithAddress.latitude !== 0 && locationWithAddress.longitude !== 0) {
          // Initialize enhanced Kalman filter
          enhancedKalmanFilter.current = new EnhancedGPSKalmanFilter(
            locationWithAddress.latitude,
            locationWithAddress.longitude
          );
          
          // Initialize movement detector with first location
          movementDetector.current.detectMovement(locationWithAddress, null);
          
          // Initialize path manager
          pathManager.current.addLocation(locationWithAddress, false);
          
          lastTrackedLocation.current = locationWithAddress;
          initialTrackingLocation.current = locationWithAddress;
          setCurrentLocation(locationWithAddress);
          setTrackingPath([locationWithAddress]);
          
          console.log('✅ Tracking started with location:', {
            lat: locationWithAddress.latitude.toFixed(6),
            lng: locationWithAddress.longitude.toFixed(6),
            road: locationWithAddress.road || 'N/A',
            address: locationWithAddress.address || 'N/A',
          });
        }
      }
    } else {
      if (currentLocation) {
        const locationWithoutStaleAddress: Location = {
          ...currentLocation,
          address: undefined,
          road: undefined,
          area: undefined,
        };
        
        // Initialize with current location
        enhancedKalmanFilter.current = new EnhancedGPSKalmanFilter(
          locationWithoutStaleAddress.latitude,
          locationWithoutStaleAddress.longitude
        );
        
        movementDetector.current.detectMovement(locationWithoutStaleAddress, null);
        pathManager.current.addLocation(locationWithoutStaleAddress, false);
        
        lastTrackedLocation.current = locationWithoutStaleAddress;
        initialTrackingLocation.current = locationWithoutStaleAddress;
        setTrackingPath([locationWithoutStaleAddress]);
        
        console.warn('Using current location but cleared stale address - will geocode on first update');
      }
    }
    
    if (userId && !currentSessionIdRef.current) {
      try {
        const newSessionId = await LocationHistoryService.startTrackingSession(userId);
        currentSessionIdRef.current = newSessionId;
        if (onSessionIdChange) {
          onSessionIdChange(newSessionId);
        }
      } catch (error) {
        console.error('Failed to start tracking session:', error);
      }
    }
    
    LocationService.startTracking(async (location) => {
      if (!location.accuracy || location.accuracy > MAX_ACCEPTABLE_ACCURACY_METERS) {
        console.warn('Skipping location update - poor accuracy:', location.accuracy, 'meters');
        return;
      }

      const now = Date.now();
      lastUpdateTime.current = now;
      
      // Apply enhanced Kalman filter
      let filteredLocation = location;
      if (enhancedKalmanFilter.current && lastTrackedLocation.current) {
        // Detect movement first to determine stationary state
        const movementResult = movementDetector.current.detectMovement(
          location,
          lastTrackedLocation.current
        );
        
        const isStationary = !movementResult.isMoving;
        
        // Update Kalman filter with movement state
        const kalmanResult = enhancedKalmanFilter.current.update(
          location.latitude,
          location.longitude,
          location.accuracy,
          location.speed || 0,
          isStationary
        );
        
        filteredLocation = {
          ...location,
          latitude: kalmanResult.latitude,
          longitude: kalmanResult.longitude
        };
        
        // When stationary, use last stationary location for display
        if (isStationary) {
          const stationaryLoc = movementDetector.current.getLastStationaryLocation();
          if (stationaryLoc) {
            filteredLocation.latitude = stationaryLoc.latitude;
            filteredLocation.longitude = stationaryLoc.longitude;
          }
        }
        
        // Add to path manager
        const allLocations = pathManager.current.addLocation(
          filteredLocation,
          movementResult.isMoving,
          MIN_MOVEMENT_DISTANCE_METERS
        );
        
        // Get simplified path for display
        const simplifiedPath = pathManager.current.getSimplifiedPath(PATH_SIMPLIFICATION_TOLERANCE);
        setTrackingPath(simplifiedPath);
        
        // Update last tracked location
        lastTrackedLocation.current = filteredLocation;
      }
      
      // Geocoding logic
      let locationWithAddress = filteredLocation;
      const timeSinceLastGeocode = now - lastGeocodeTime.current;
      
      if (timeSinceLastGeocode > GEOCODE_THROTTLE_MS) {
        locationWithAddress = await fetchAddress(filteredLocation);
        lastGeocodeTime.current = now;
      } else if (currentLocation?.address) {
        // Reuse address if close to current location
        const distanceToCurrent = calculateDistance(
          currentLocation.latitude,
          currentLocation.longitude,
          filteredLocation.latitude,
          filteredLocation.longitude
        );
        
        if (distanceToCurrent < 10) {
          locationWithAddress = {
            ...filteredLocation,
            address: currentLocation.address,
            road: currentLocation.road,
            area: currentLocation.area,
          };
        } else {
          locationWithAddress = await fetchAddress(filteredLocation);
          lastGeocodeTime.current = now;
        }
      }
      
      // Update current location
      setCurrentLocation(locationWithAddress);
      
      // Store location to Firestore
      const timeSinceLastStore = now - lastStoredLocationTime.current;
      const timeSinceLastForcedStore = now - lastForcedStoreTime.current;
      
      if ((timeSinceLastStore >= STORE_LOCATION_INTERVAL_MS || 
           timeSinceLastForcedStore >= FORCE_STORE_INTERVAL_MS) &&
          currentSessionIdRef.current) {
        try {
          const locationToStore: Location = {
            ...locationWithAddress,
            timestamp: locationWithAddress.timestamp && locationWithAddress.timestamp > 0 
              ? locationWithAddress.timestamp 
              : now,
          };
          
          await LocationHistoryService.addLocationPoint(
            currentSessionIdRef.current,
            locationToStore,
          );
          
          lastStoredLocationTime.current = now;
          if (timeSinceLastForcedStore >= FORCE_STORE_INTERVAL_MS) {
            lastForcedStoreTime.current = now;
          }
          
          console.log('✅ Stored location point:', {
            lat: locationToStore.latitude.toFixed(6),
            lng: locationToStore.longitude.toFixed(6),
            road: locationToStore.road || 'N/A',
            timestamp: new Date(locationToStore.timestamp).toLocaleTimeString(),
          });
        } catch (error) {
          console.error('Failed to store location point:', error);
        }
      }
      
      // Update map region when moving
      if (mapRef.current && movementDetector.current.isUserMoving()) {
        const newRegion: Region = {
          latitude: filteredLocation.latitude,
          longitude: filteredLocation.longitude,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        };
        setRegion(newRegion);
        mapRef.current.animateToRegion(newRegion, 500);
      }
      
      if (onLocationUpdate) {
        onLocationUpdate(locationWithAddress);
      }
    }, 1000);
  };

  const stopTracking = async () => {
    LocationService.stopTracking();
    pathManager.current.endCurrentSegment();
    lastTrackedLocation.current = null;
    
    if (currentSessionIdRef.current) {
      try {
        await LocationHistoryService.endTrackingSession(currentSessionIdRef.current);
        console.log('✅ Tracking session saved to Firestore');
      } catch (error) {
        console.error('Failed to end tracking session:', error);
      }
      currentSessionIdRef.current = null;
      if (onSessionIdChange) {
        onSessionIdChange('');
      }
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  // Determine map region
  let mapRegion: Region;
  if (isHistoricalMode && trackingPath.length > 0) {
    const latitudes = trackingPath.map((p) => p.latitude);
    const longitudes = trackingPath.map((p) => p.longitude);
    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const minLng = Math.min(...longitudes);
    const maxLng = Math.max(...longitudes);

    const latitude = (minLat + maxLat) / 2;
    const longitude = (minLng + maxLng) / 2;
    const latitudeDelta = Math.max((maxLat - minLat) * 1.5 || 0.01, 0.01);
    const longitudeDelta = Math.max((maxLng - minLng) * 1.5 || 0.01, 0.01);

    mapRegion = {
      latitude,
      longitude,
      latitudeDelta,
      longitudeDelta,
    };
  } else if (region) {
    mapRegion = region;
  } else if (currentLocation) {
    mapRegion = {
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    };
  } else {
    mapRegion = {
      latitude: 0,
      longitude: 0,
      latitudeDelta: 180,
      longitudeDelta: 360,
    };
  }

  // Generate intermediate road markers
  const getIntermediateMarkers = (): React.ReactElement[] => {
    if (trackingPath.length <= 2) return [];
    
    const markers: React.ReactElement[] = [];
    let lastRoadName = trackingPath[0].road;
    let lastMarkerIndex = 0;
    
    for (let i = 1; i < trackingPath.length - 1; i++) {
      const currentRoad = trackingPath[i].road;
      const shouldAddMarker = 
        (currentRoad && currentRoad !== lastRoadName) ||
        (i - lastMarkerIndex >= 10);
      
      if (shouldAddMarker && currentRoad) {
        markers.push(
          <Marker
            key={`intermediate-${i}`}
            coordinate={{
              latitude: trackingPath[i].latitude,
              longitude: trackingPath[i].longitude,
            }}
            title={currentRoad}
            description={trackingPath[i].area ? `${trackingPath[i].area}` : 'Road'}
            pinColor="#2196F3"
            opacity={0.7}
          />
        );
        lastRoadName = currentRoad;
        lastMarkerIndex = i;
      }
    }
    
    return markers;
  };

  const intermediateMarkers = getIntermediateMarkers();

  return (
    <MapView
      ref={mapRef}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      style={styles.map}
      initialRegion={mapRegion}
      region={isHistoricalMode || currentLocation ? mapRegion : undefined}
      onRegionChangeComplete={setRegion}
      showsUserLocation={true}
      showsMyLocationButton={true}
      followsUserLocation={isTracking && !isHistoricalMode}
      userLocationPriority="high"
      userLocationUpdateInterval={isTracking ? 1000 : 3000}
      userLocationFastestInterval={isTracking ? 1000 : 3000}
      userLocationAnnotationTitle="Your Location"
      loadingEnabled={true}
      mapType="standard"
      showsCompass={true}
      showsScale={true}
      zoomEnabled={true}
      scrollEnabled={true}
      rotateEnabled={true}
      onMapReady={() => {
        if (!currentLocation) {
          LocationService.getCurrentPosition(false).then((location) => {
            if (location) {
              handleLocationUpdate(location, false);
            }
          });
        }
        if (currentLocation && mapRef.current) {
          mapRef.current.animateToRegion({
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          }, 1000);
        }
      }}>
      
      {/* Accuracy Circle */}
      {isTracking && currentLocation && currentLocation.accuracy && currentLocation.accuracy <= 50 && (
        <Circle
          center={{
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
          }}
          radius={currentLocation.accuracy}
          strokeColor="rgba(76, 175, 80, 0.4)"
          fillColor="rgba(76, 175, 80, 0.15)"
          strokeWidth={2}
          lineCap="round"
          lineJoin="round"
        />
      )}

      {/* Tracking Path */}
      {trackingPath.length >= 2 && (
        <>
          <Polyline
            coordinates={trackingPath.map(loc => ({
              latitude: loc.latitude,
              longitude: loc.longitude,
            }))}
            strokeColor="#CC0000"
            strokeWidth={8}
            lineCap="round"
            lineJoin="round"
            miterLimit={1}
          />
          <Polyline
            coordinates={trackingPath.map(loc => ({
              latitude: loc.latitude,
              longitude: loc.longitude,
            }))}
            strokeColor="#FF0000"
            strokeWidth={6}
            lineCap="round"
            lineJoin="round"
            miterLimit={1}
          />
        </>
      )}
      
      {/* Current Location Marker */}
      {currentLocation && isTracking && (
        <Marker
          coordinate={{
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
          }}
          title="Current Location"
          description={
            currentLocation.road 
              ? `${currentLocation.road}${currentLocation.area ? `, ${currentLocation.area}` : ''}`
              : currentLocation.address || "Your current location"
          }
          pinColor="#007AFF"
        />
      )}

      {/* Start and End Markers */}
      {trackingPath.length >= 1 && (
        <>
          <Marker
            coordinate={{
              latitude: trackingPath[0].latitude,
              longitude: trackingPath[0].longitude,
            }}
            title={historicalSessionName ? `${historicalSessionName} - Start` : "Start Point"}
            description={
              trackingPath[0].road 
                ? `${trackingPath[0].road}${trackingPath[0].area ? `, ${trackingPath[0].area}` : ''}`
                : trackingPath[0].address 
                  ? trackingPath[0].address
                  : (historicalPath ? "Historical tracking started here" : "Tracking started here")
            }
            pinColor="#4CAF50"
          />
          {trackingPath.length > 1 && (
            <Marker
              coordinate={{
                latitude: trackingPath[trackingPath.length - 1].latitude,
                longitude: trackingPath[trackingPath.length - 1].longitude,
              }}
              title={historicalSessionName ? `${historicalSessionName} - End` : "End Point"}
              description={
                trackingPath[trackingPath.length - 1].road 
                  ? `${trackingPath[trackingPath.length - 1].road}${trackingPath[trackingPath.length - 1].area ? `, ${trackingPath[trackingPath.length - 1].area}` : ''}`
                  : trackingPath[trackingPath.length - 1].address 
                    ? trackingPath[trackingPath.length - 1].address
                    : (historicalPath ? "Historical tracking ended here" : "Tracking ended here")
              }
              pinColor="#FF9800"
            />
          )}
          
          {/* Intermediate Road Markers */}
          {intermediateMarkers}
        </>
      )}
    </MapView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
});

export default TrackingMap;