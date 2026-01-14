import Geolocation from '@react-native-community/geolocation';
import {Platform, PermissionsAndroid, Alert, AppState, NativeModules, NativeEventEmitter} from 'react-native';

export interface Location {
  latitude: number;
  longitude: number;
  timestamp: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  address?: string;
  road?: string;
  area?: string;
}

class LocationService {
  private watchId: number | null = null;
  private isTracking: boolean = false;
  private locationCallbacks: ((location: Location) => void)[] = [];
  private isConfigured: boolean = false;
  private foregroundServiceModule: any = null;
  private eventEmitter: NativeEventEmitter | null = null;
  private isUsingForegroundService: boolean = false;

  private configureGeolocation() {
    if (this.isConfigured) return;
    
    if (Platform.OS === 'android') {
      Geolocation.setRNConfiguration({
        skipPermissionRequests: false,
        authorizationLevel: 'always', // Changed to 'always' for background tracking
      });
      
      // Initialize foreground service module
      try {
        this.foregroundServiceModule = NativeModules.LocationForegroundService;
        if (this.foregroundServiceModule) {
          this.eventEmitter = new NativeEventEmitter(this.foregroundServiceModule);
          this.setupForegroundServiceListeners();
        }
      } catch (e) {
        console.warn('Foreground service module not available:', e);
      }
    }
    this.isConfigured = true;
  }

  private setupForegroundServiceListeners() {
    if (!this.eventEmitter) return;

    // Listen for location updates from foreground service
    // These should only be used when actively tracking
    this.eventEmitter.addListener('onLocationUpdate', (data: any) => {
      // Only forward location updates if we're actively tracking
      if (!this.isTracking || !this.isUsingForegroundService) {
        return;
      }

      const location: Location = {
        latitude: data.latitude,
        longitude: data.longitude,
        timestamp: data.timestamp,
        accuracy: data.accuracy,
        heading: data.heading,
        speed: data.speed,
      };

      // Validate location before forwarding
      if (location.latitude === 0 && location.longitude === 0) {
        console.warn('Received invalid location from foreground service (0,0)');
        return;
      }

      // Forward to all callbacks
      this.locationCallbacks.forEach((callback) => callback(location));
    });

    // Listen for location errors from foreground service
    this.eventEmitter.addListener('onLocationError', (data: any) => {
      console.error('Foreground service location error:', data.error);
      // Only show alert if we're actively tracking
      if (this.isTracking && AppState.currentState === 'active') {
        Alert.alert('Location Error', data.error || 'Unable to track location.');
      }
    });
  }

  async requestPermissions(requireBackground: boolean = false): Promise<boolean> {
    this.configureGeolocation();
    if (Platform.OS === 'android') {
      try {
        // Check if permissions are already granted
        const fineLocationGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        const coarseLocationGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        );

        // Check background location permission (Android 10+)
        let backgroundLocationGranted = false;
        if (Platform.Version >= 29) {
          try {
            backgroundLocationGranted = await PermissionsAndroid.check(
              PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
            );
          } catch (e) {
            // Background location permission check might fail on older devices
            console.log('Background location check not available:', e);
          }
        }

        // If we need background permission and don't have it, request it
        if (requireBackground && Platform.Version >= 29 && !backgroundLocationGranted) {
          // First ensure we have foreground location permission
          if (!fineLocationGranted && !coarseLocationGranted) {
            const granted = await PermissionsAndroid.requestMultiple([
              PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
              PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
            ]);

            if (
              granted['android.permission.ACCESS_FINE_LOCATION'] !==
                PermissionsAndroid.RESULTS.GRANTED &&
              granted['android.permission.ACCESS_COARSE_LOCATION'] !==
                PermissionsAndroid.RESULTS.GRANTED
            ) {
              Alert.alert(
                'Permission Denied',
                'Location permission is required to track your position.',
              );
              return false;
            }
          }

          // Now request background location permission
          try {
            const bgGranted = await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
            );
            if (bgGranted !== PermissionsAndroid.RESULTS.GRANTED) {
              Alert.alert(
                'Background Permission Required',
                'Background location permission is required for tracking when the app is minimized. Please enable it in App Settings.',
                [
                  {text: 'Cancel', style: 'cancel'},
                  {
                    text: 'OK',
                    onPress: () => {},
                  },
                ],
              );
              return false;
            }
          } catch (e) {
            console.error('Background location permission request error:', e);
            // On some devices, background permission might not be available
            // Continue with foreground permission
          }
        }

        // If we already have the required permissions, return true
        if (fineLocationGranted || coarseLocationGranted) {
          if (!requireBackground || backgroundLocationGranted || Platform.Version < 29) {
            return true;
          }
        }

        // Request foreground location permissions if not granted
        if (!fineLocationGranted && !coarseLocationGranted) {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          ]);

          if (
            granted['android.permission.ACCESS_FINE_LOCATION'] ===
              PermissionsAndroid.RESULTS.GRANTED ||
            granted['android.permission.ACCESS_COARSE_LOCATION'] ===
              PermissionsAndroid.RESULTS.GRANTED
          ) {
            // If background permission is needed, request it now
            if (requireBackground && Platform.Version >= 29) {
              try {
                const bgGranted = await PermissionsAndroid.request(
                  PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
                );
                if (bgGranted !== PermissionsAndroid.RESULTS.GRANTED) {
                  Alert.alert(
                    'Background Permission Required',
                    'Background location permission is required for tracking when the app is minimized. Please enable it in App Settings.',
                  );
                  return false;
                }
              } catch (e) {
                console.error('Background location permission request error:', e);
              }
            }
            return true;
          } else if (
            granted['android.permission.ACCESS_FINE_LOCATION'] ===
              PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
            granted['android.permission.ACCESS_COARSE_LOCATION'] ===
              PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
          ) {
            Alert.alert(
              'Permission Required',
              'Location permission is required. Please enable it in App Settings.',
              [
                {text: 'Cancel', style: 'cancel'},
                {
                  text: 'Open Settings',
                  onPress: () => {
                    // On Android, you can open app settings
                    // This requires additional setup or a library like react-native-permissions
                  },
                },
              ],
            );
            return false;
          } else {
            Alert.alert(
              'Permission Denied',
              'Location permission is required to track your position.',
            );
            return false;
          }
        }
      } catch (err) {
        console.error('Permission request error:', err);
        Alert.alert(
          'Error',
          'Failed to request location permission. Please check your device settings.',
        );
        return false;
      }
    }
    // iOS permissions are handled automatically via Info.plist
    // iOS will prompt for "Always" permission when needed
    return true;
  }

  async getCurrentPosition(useCache: boolean = true): Promise<Location | null> {
    return new Promise((resolve) => {
      // Try high accuracy first, then fallback to lower accuracy if timeout
      const tryGetLocation = (highAccuracy: boolean, timeout: number, maxAge: number, attempt: number = 1) => {
        Geolocation.getCurrentPosition(
          (position) => {
            const location: Location = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              timestamp: position.timestamp,
              accuracy: position.coords.accuracy || undefined,
              heading: position.coords.heading || undefined,
              speed: position.coords.speed || undefined,
            };

            // Log accuracy for debugging
            if (location.accuracy) {
              console.log(`Current position accuracy (attempt ${attempt}):`, location.accuracy, 'meters');
            }

            // Validate coordinates are reasonable (not 0,0 or invalid)
            if (
              location.latitude === 0 &&
              location.longitude === 0
            ) {
              console.warn('Received invalid location (0,0), rejecting');
              // Try with cached location if we haven't already
              if (!useCache && attempt === 1) {
                console.log('Retrying with cached location allowed...');
                tryGetLocation(false, 10000, 60000, 2);
                return;
              }
              resolve(null);
              return;
            }

            // If accuracy is very poor (>100m), warn but still return it
            if (location.accuracy && location.accuracy > 100) {
              console.warn('Location accuracy is poor:', location.accuracy, 'meters');
            }

            resolve(location);
          },
          (error) => {
            console.error(`Error getting current position (attempt ${attempt}):`, error.code, error.message);
            
            // If timeout and we haven't tried with lower accuracy, try again
            if (error.code === 3 && highAccuracy && attempt === 1) {
              console.log('GPS timeout, retrying with lower accuracy and cached data allowed...');
              tryGetLocation(false, 15000, 60000, 2);
              return;
            }

            // Don't show alert if app is in background or if we're retrying
            if (AppState.currentState === 'active' && attempt > 1) {
              // Only show alert on final attempt
              if (error.code === 1) {
                // PERMISSION_DENIED
                Alert.alert('Permission Denied', 'Location permission is required. Please enable location access in settings.');
              } else if (error.code === 2) {
                // POSITION_UNAVAILABLE
                Alert.alert('Location Unavailable', 'Unable to determine your location. Please ensure GPS is enabled and try again.');
              } else if (error.code === 3) {
                // TIMEOUT
                Alert.alert(
                  'Location Timeout', 
                  'Could not get your location. Make sure GPS is enabled and you have a clear view of the sky, or try again in a moment.',
                );
              } else {
                Alert.alert('Location Error', 'Unable to get your current location. Please check your GPS settings.');
              }
            }
            
            // If all attempts failed, resolve with null
            if (attempt > 1) {
              resolve(null);
            } else {
              // First attempt failed, try with fallback
              tryGetLocation(false, 15000, 60000, 2);
            }
          },
          {
            enableHighAccuracy: highAccuracy,
            timeout: timeout,
            maximumAge: maxAge,
          },
        );
      };

      // Start with high accuracy, fallback to lower accuracy if needed
      if (useCache) {
        // Allow cached location from the start
        tryGetLocation(false, 15000, 60000, 1);
      } else {
        // Try high accuracy first, fallback to cached if timeout
        tryGetLocation(true, 30000, 0, 1); // 30 seconds for GPS fix
      }
    });
  }

  startTracking(
    onLocationUpdate: (location: Location) => void,
    interval: number = 3000,
  ): boolean {
    if (this.isTracking) {
      return false;
    }

    this.locationCallbacks.push(onLocationUpdate);
    this.isTracking = true;

    // On Android, use foreground service for background tracking
    if (Platform.OS === 'android' && this.foregroundServiceModule) {
      this.startForegroundServiceTracking();
    } else {
      // Fallback to standard geolocation API
      this.startStandardTracking();
    }

    return true;
  }

  private startForegroundServiceTracking() {
    if (!this.foregroundServiceModule) {
      console.warn('Foreground service not available, falling back to standard tracking');
      this.startStandardTracking();
      return;
    }

    try {
      this.isUsingForegroundService = true;
      this.foregroundServiceModule.startLocationService();
      console.log('Started foreground service for location tracking');
    } catch (e) {
      console.error('Failed to start foreground service:', e);
      // Fallback to standard tracking
      this.startStandardTracking();
    }
  }

  private startStandardTracking() {
    this.isUsingForegroundService = false;

    const watchOptions = {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0, // Only accept fresh locations (no cached data)
      distanceFilter: 5, // Update when moved at least 5 meters (reduces GPS drift but still responsive)
    };

    this.watchId = Geolocation.watchPosition(
      (position) => {
        const location: Location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          timestamp: position.timestamp,
          accuracy: position.coords.accuracy || undefined,
          heading: position.coords.heading || undefined,
          speed: position.coords.speed || undefined,
        };

        this.locationCallbacks.forEach((callback) => callback(location));
      },
      (error) => {
        console.error('Location tracking error:', error);
        // Don't show alert in background, just log
        if (AppState.currentState === 'active') {
          Alert.alert('Tracking Error', 'Unable to track your location.');
        }
        // Don't stop tracking on error - let it retry
      },
      watchOptions,
    );
  }

  stopTracking(): void {
    if (this.isUsingForegroundService && this.foregroundServiceModule) {
      try {
        this.foregroundServiceModule.stopLocationService();
        console.log('Stopped foreground service');
      } catch (e) {
        console.error('Failed to stop foreground service:', e);
      }
    }

    if (this.watchId !== null) {
      Geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }

    this.isTracking = false;
    this.isUsingForegroundService = false;
    this.locationCallbacks = [];
  }

  isCurrentlyTracking(): boolean {
    return this.isTracking;
  }
}

export default new LocationService();
