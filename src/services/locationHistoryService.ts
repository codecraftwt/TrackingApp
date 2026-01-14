/**
 * Location History Service
 * Handles storing and retrieving location tracking history from Firestore
 */

import firestore from '@react-native-firebase/firestore';
import {Location} from './locationService';

export interface TrackingSession {
  id: string;
  userId: string;
  startTime: Date;
  endTime?: Date;
  locations: Location[];
  totalDistance?: number; // in meters
  duration?: number; // in seconds
  createdAt: Date;
}

export interface LocationPoint {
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

class LocationHistoryService {
  /**
   * Start a new tracking session
   */
  async startTrackingSession(userId: string): Promise<string> {
    try {
      const sessionData = {
        userId,
        startTime: new Date(),
        locations: [],
        createdAt: new Date(),
      };

      const db = firestore();
      const collectionRef = db.collection('trackingSessions');
      const docRef = await collectionRef.add(sessionData);

      console.log('✅ Tracking session started:', docRef.id, 'in collection trackingSessions');
      return docRef.id;
    } catch (error: any) {
      console.error('❌ Error starting tracking session:', error);
      throw new Error(`Failed to start tracking session: ${error.message}`);
    }
  }

  /**
   * Add a location point to an active tracking session
   */
  async addLocationPoint(sessionId: string, location: Location): Promise<void> {
    try {
      // Build Firestore-safe object (no undefined values)
      const rawPoint: Partial<LocationPoint> = {
        latitude: location.latitude,
        longitude: location.longitude,
        timestamp: location.timestamp,
        accuracy: location.accuracy,
        heading: location.heading,
        speed: location.speed,
        address: location.address,
        road: location.road,
        area: location.area,
      };

      const locationPoint: LocationPoint = Object.keys(rawPoint).reduce(
        (clean: any, key) => {
          const value = (rawPoint as any)[key];
          if (value !== undefined) {
            clean[key] = value;
          }
          return clean;
        },
        {},
      ) as LocationPoint;

      await firestore()
        .collection('trackingSessions')
        .doc(sessionId)
        .update({
          locations: firestore.FieldValue.arrayUnion(locationPoint),
        });
    } catch (error: any) {
      console.error('❌ Error adding location point:', error);
      // Don't throw - we don't want to stop tracking if Firestore fails
    }
  }

  /**
   * End a tracking session and calculate statistics
   */
  async endTrackingSession(sessionId: string): Promise<void> {
    try {
      const sessionDoc = await firestore()
        .collection('trackingSessions')
        .doc(sessionId)
        .get();

      if (!sessionDoc.exists) {
        throw new Error('Tracking session not found');
      }

      const sessionData = sessionDoc.data();
      const locations = (sessionData?.locations || []) as LocationPoint[];
      const startTime = sessionData?.startTime?.toDate() || new Date();
      const endTime = new Date();

      // Calculate total distance
      let totalDistance = 0;
      for (let i = 1; i < locations.length; i++) {
        const prev = locations[i - 1];
        const curr = locations[i];
        totalDistance += this.calculateDistance(
          prev.latitude,
          prev.longitude,
          curr.latitude,
          curr.longitude,
        );
      }

      // Calculate duration in seconds
      // Use actual location timestamps if available for more accurate duration
      let duration: number;
      if (locations.length > 0) {
        // Sort locations by timestamp to ensure correct order
        const sortedLocations = [...locations].sort((a, b) => a.timestamp - b.timestamp);
        const firstLocationTime = sortedLocations[0].timestamp;
        const lastLocationTime = sortedLocations[sortedLocations.length - 1].timestamp;
        
        // Use location timestamps if they're valid, otherwise fall back to session times
        if (firstLocationTime && lastLocationTime && lastLocationTime > firstLocationTime) {
          duration = Math.floor((lastLocationTime - firstLocationTime) / 1000);
        } else {
          // Fall back to session start/end times
          duration = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
        }
      } else {
        // No locations stored, use session times
        duration = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
      }

      await firestore()
        .collection('trackingSessions')
        .doc(sessionId)
        .update({
          endTime,
          totalDistance,
          duration,
        });

      console.log('✅ Tracking session ended:', sessionId, `Duration: ${duration}s, Locations: ${locations.length}`);
    } catch (error: any) {
      console.error('❌ Error ending tracking session:', error);
      throw new Error(`Failed to end tracking session: ${error.message}`);
    }
  }

  /**
   * Get all tracking sessions for a user (fetches all sessions)
   */
  async getUserTrackingSessions(userId: string): Promise<TrackingSession[]> {
    try {
      // NOTE:
      // The previous implementation used:
      //   .where('userId', '==', userId).orderBy('createdAt', 'desc')
      // which requires a composite Firestore index.
      // To avoid runtime errors when that index is missing, we fetch all
      // user sessions and sort them on the client instead.

      const snapshot = await firestore()
        .collection('trackingSessions')
        .where('userId', '==', userId)
        .get();

      const allSessions: TrackingSession[] = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          userId: data.userId,
          startTime: data.startTime?.toDate() || new Date(),
          endTime: data.endTime?.toDate(),
          locations: (data.locations || []).map((loc: any) => ({
            latitude: loc.latitude,
            longitude: loc.longitude,
            timestamp: loc.timestamp,
            accuracy: loc.accuracy,
            heading: loc.heading,
            speed: loc.speed,
            address: loc.address,
            road: loc.road,
            area: loc.area,
          })),
          totalDistance: data.totalDistance,
          duration: data.duration,
          createdAt: data.createdAt?.toDate() || new Date(),
        };
      });

      // Sort newest first to keep the same UX as the previous orderBy('createdAt', 'desc')
      allSessions.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      );

      console.log(`✅ Loaded ${allSessions.length} tracking sessions`);
      return allSessions;
    } catch (error: any) {
      console.error('❌ Error getting tracking sessions:', error);
      throw new Error(`Failed to get tracking sessions: ${error.message}`);
    }
  }

  /**
   * Get a specific tracking session
   */
  async getTrackingSession(sessionId: string): Promise<TrackingSession | null> {
    try {
      const doc = await firestore()
        .collection('trackingSessions')
        .doc(sessionId)
        .get();

      if (!doc.exists) {
        return null;
      }

      const data = doc.data();
      return {
        id: doc.id,
        userId: data?.userId || '',
        startTime: data?.startTime?.toDate() || new Date(),
        endTime: data?.endTime?.toDate(),
        locations: (data?.locations || []).map((loc: any) => ({
          latitude: loc.latitude,
          longitude: loc.longitude,
          timestamp: loc.timestamp,
          accuracy: loc.accuracy,
          heading: loc.heading,
          speed: loc.speed,
          address: loc.address,
          road: loc.road,
          area: loc.area,
        })),
        totalDistance: data?.totalDistance,
        duration: data?.duration,
        createdAt: data?.createdAt?.toDate() || new Date(),
      };
    } catch (error: any) {
      console.error('❌ Error getting tracking session:', error);
      throw new Error(`Failed to get tracking session: ${error.message}`);
    }
  }

  /**
   * Delete a tracking session
   */
  async deleteTrackingSession(sessionId: string): Promise<void> {
    try {
      await firestore().collection('trackingSessions').doc(sessionId).delete();
      console.log('✅ Tracking session deleted:', sessionId);
    } catch (error: any) {
      console.error('❌ Error deleting tracking session:', error);
      throw new Error(`Failed to delete tracking session: ${error.message}`);
    }
  }

  /**
   * Calculate distance between two coordinates in meters (Haversine formula)
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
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
}

export default new LocationHistoryService();


