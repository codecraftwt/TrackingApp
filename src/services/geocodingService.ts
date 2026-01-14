/**
 * Geocoding Service
 * Converts coordinates to address/road names using Google Geocoding API
 */

export interface GeocodingResult {
  address: string;
  road?: string;
  area?: string;
  city?: string;
  country?: string;
}

// You can get this API key from: https://console.cloud.google.com/
// Make sure to enable "Geocoding API" in your Google Cloud Console
const GOOGLE_GEOCODING_API_KEY = 'AIzaSyBv6Ti3tTDxmumh_GOFEtxBYRgGDWzZGz0';

class GeocodingService {
  private cache: Map<string, GeocodingResult> = new Map();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  /**
   * Get address from coordinates using Google Geocoding API
   */
  async getAddressFromCoordinates(
    latitude: number,
    longitude: number,
  ): Promise<GeocodingResult | null> {
    const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_GEOCODING_API_KEY}&language=en`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (data.status === 'OK' && data.results.length > 0) {
        const result = data.results[0];
        const addressComponents = result.address_components;
        
        // Extract address components
        let road = '';
        let area = '';
        let city = '';
        let country = '';
        
        addressComponents.forEach((component: any) => {
          const types = component.types;
          if (types.includes('route')) {
            road = component.long_name;
          } else if (types.includes('sublocality') || types.includes('neighborhood')) {
            area = component.long_name;
          } else if (types.includes('locality') || types.includes('administrative_area_level_2')) {
            city = component.long_name;
          } else if (types.includes('country')) {
            country = component.long_name;
          }
        });

        // Format the address
        const formattedAddress = result.formatted_address;
        
        // Create a shorter display address (prefer road name)
        let displayAddress = formattedAddress;
        if (road) {
          displayAddress = road;
          if (area) {
            displayAddress += `, ${area}`;
          } else if (city) {
            displayAddress += `, ${city}`;
          }
        } else if (area) {
          displayAddress = area;
          if (city) {
            displayAddress += `, ${city}`;
          }
        }

        const geocodingResult: GeocodingResult = {
          address: displayAddress,
          road: road || undefined,
          area: area || city || undefined,
          city: city || undefined,
          country: country || undefined,
        };

        // Cache the result
        this.cache.set(cacheKey, geocodingResult);
        setTimeout(() => this.cache.delete(cacheKey), this.cacheTimeout);

        return geocodingResult;
      } else {
        // Handle different error statuses
        if (data.status === 'ZERO_RESULTS') {
          console.warn('Geocoding: No results found for coordinates');
        } else if (data.status === 'OVER_QUERY_LIMIT') {
          console.error('Geocoding: API quota exceeded');
        } else if (data.status === 'REQUEST_DENIED') {
          console.error('Geocoding: Request denied - check API key');
        } else if (data.status === 'INVALID_REQUEST') {
          console.error('Geocoding: Invalid request');
        } else {
          console.warn('Geocoding API error:', data.status);
        }
        return null;
      }
    } catch (error) {
      console.error('Error fetching address:', error);
      return null;
    }
  }

  /**
   * Clear the cache
   */
  clearCache(): void {
    this.cache.clear();
  }
}

export default new GeocodingService();

