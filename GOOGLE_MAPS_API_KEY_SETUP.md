# How to Get Google Maps API Key

## Step-by-Step Guide

### 1. Go to Google Cloud Console
- Visit: https://console.cloud.google.com/
- Sign in with your Google account

### 2. Create a New Project (or select existing)
- Click on the project dropdown at the top
- Click "New Project"
- Enter a project name (e.g., "Live Tracking App")
- Click "Create"

### 3. Enable Required APIs
- In the left sidebar, go to **"APIs & Services"** > **"Library"**
- Search for and enable the following APIs:
  - **"Maps SDK for Android"** - Click on it and click **"Enable"**
  - **"Geocoding API"** - Search for it, click on it, and click **"Enable"** (required for showing address/road names)

### 4. Create API Key
- Go to **"APIs & Services"** > **"Credentials"**
- Click **"Create Credentials"** > **"API Key"**
- Copy the API key that appears

### 5. (Optional but Recommended) Restrict the API Key
- Click on the API key you just created to edit it
- Under **"Application restrictions"**, select **"Android apps"**
- Click **"Add an item"**
- Enter your package name: `com.live_tracking_app`
- To get your SHA-1 certificate fingerprint (for release builds), run:
  ```bash
  cd android
  .\gradlew signingReport
  ```
  Look for the SHA-1 fingerprint in the output and add it to the API key restrictions.
- Under **"API restrictions"**, select **"Restrict key"**
- Choose both **"Maps SDK for Android"** and **"Geocoding API"**
- Click **"Save"**

### 6. Add API Key to Your App
- Open `android/app/src/main/AndroidManifest.xml`
- Find the `<application>` tag
- Add this inside the `<application>` tag (before `</application>`):
  ```xml
  <meta-data
    android:name="com.google.android.geo.API_KEY"
    android:value="YOUR_API_KEY_HERE"/>
  ```
- Replace `YOUR_API_KEY_HERE` with your actual API key

### 7. Update Geocoding Service (if using a different API key)
- If your API key is different from the one in `AndroidManifest.xml`, or if you want to use a separate key for geocoding, update the `GOOGLE_GEOCODING_API_KEY` constant in `src/services/geocodingService.ts`
- By default, it uses the same API key as your Maps API key

### 8. Rebuild Your App
```bash
npm run android
```

## Important Notes

- **Free Tier**: Google Maps API has a free tier with $200 credit per month, which is usually enough for development and testing
- **Billing**: You may need to enable billing in Google Cloud Console (but you won't be charged unless you exceed the free tier)
- **Debug vs Release**: For development, you can use the debug keystore's SHA-1. For production, you'll need the release keystore's SHA-1

