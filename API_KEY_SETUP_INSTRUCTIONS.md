# Quick Fix: Add Google Maps API Key

## The Problem
The error "API key not found" occurs because the AndroidManifest.xml needs a Google Maps API key configured.

## Quick Solution

### Option 1: Use Your Existing Firebase API Key (if it has Maps enabled)
If your Firebase project has Maps SDK enabled, you can use the key from `google-services.json`:
- Open `android/app/src/main/AndroidManifest.xml`
- Find the line: `android:value="YOUR_API_KEY_HERE"`
- Replace `YOUR_API_KEY_HERE` with: `AIzaSyAbwS4KalQuAtgzBJHlog5bK5I0o1mhb74`
- **BUT FIRST**: Make sure this key has "Maps SDK for Android" enabled in Google Cloud Console

### Option 2: Get a New Google Maps API Key (Recommended)

1. **Go to Google Cloud Console**: https://console.cloud.google.com/
2. **Select your project**: `trackingapp-6777a` (or create a new one)
3. **Enable Maps SDK for Android**:
   - Go to "APIs & Services" > "Library"
   - Search for "Maps SDK for Android"
   - Click "Enable"
4. **Enable Geocoding API** (for address display):
   - Search for "Geocoding API"
   - Click "Enable"
5. **Create API Key**:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "API Key"
   - Copy the key
6. **Add to AndroidManifest.xml**:
   - Open `android/app/src/main/AndroidManifest.xml`
   - Find: `android:value="YOUR_API_KEY_HERE"`
   - Replace with your actual API key
7. **Update Geocoding Service** (optional, can use same key):
   - Open `src/services/geocodingService.ts`
   - Find: `const GOOGLE_GEOCODING_API_KEY = '...'`
   - Update with your API key (or leave as is if using the same key)

## After Adding the Key

**Rebuild the app** (not just reload):
```bash
npm run android
```

## Important Notes

- The API key in `google-services.json` is for Firebase services, not necessarily for Maps
- You need to enable "Maps SDK for Android" in Google Cloud Console
- The free tier gives you $200 credit per month
- For development, you can use the same key for both Maps and Geocoding

## Current Configuration

- **AndroidManifest.xml**: Needs your API key (line with `YOUR_API_KEY_HERE`)
- **geocodingService.ts**: Currently has: `AIzaSyBv6Ti3tTDxmumh_GOFEtxBYRgGDWzZGz0`
- **google-services.json**: Has Firebase key: `AIzaSyAbwS4KalQuAtgzBJHlog5bK5I0o1mhb74`

You can use the same API key for both Maps and Geocoding if you enable both APIs.

