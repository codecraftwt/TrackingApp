# Firebase Authentication Setup Guide

This guide will help you set up Firebase Authentication and Firestore for user management in the Live Tracking App.

## Prerequisites

1. A Firebase project (create one at [Firebase Console](https://console.firebase.google.com/))
2. Node.js and npm installed
3. React Native development environment set up

## Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" or select an existing project
3. Follow the setup wizard to create your project

## Step 2: Enable Authentication

1. In your Firebase project, go to **Authentication** in the left sidebar
2. Click **Get Started**
3. Enable **Email/Password** authentication:
   - Click on "Email/Password"
   - Toggle "Enable" to ON
   - Click "Save"

## Step 3: Set Up Firestore Database

1. Go to **Firestore Database** in the left sidebar
2. Click **Create database**
3. Choose **Start in test mode** (for development) or **Start in production mode**
4. Select a location for your database
5. Click **Enable**

### Firestore Security Rules

Update your Firestore security rules to allow authenticated users to read/write their own data:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can only read and write their own user document
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

To update rules:
1. Go to **Firestore Database** → **Rules**
2. Paste the rules above
3. Click **Publish**

## Step 4: Android Setup

### 4.1 Download google-services.json

1. In Firebase Console, go to **Project Settings** (gear icon)
2. Scroll down to "Your apps" section
3. Click the Android icon (or "Add app" if no Android app exists)
4. Enter your package name: `com.live_tracking_app`
5. Register the app
6. Download `google-services.json`
7. Place it in: `android/app/google-services.json`

**Note:** The file should already be in place if you've set up Firebase before.

### 4.2 Verify Android Configuration

The Android build files are already configured:
- ✅ `android/build.gradle` has Google Services plugin
- ✅ `android/app/build.gradle` applies the plugin

## Step 5: iOS Setup

### 5.1 Download GoogleService-Info.plist

1. In Firebase Console, go to **Project Settings**
2. Scroll down to "Your apps" section
3. Click the iOS icon (or "Add app" if no iOS app exists)
4. Enter your bundle ID: `com.live_tracking_app` (check your Xcode project for the actual bundle ID)
5. Register the app
6. Download `GoogleService-Info.plist`
7. Place it in: `ios/Live_Tracking_App/GoogleService-Info.plist`

### 5.2 Install iOS Dependencies

Run the following command to install iOS pods:

```bash
cd ios
pod install
cd ..
```

## Step 6: Install Dependencies

The Firebase packages have already been installed. If you need to reinstall:

```bash
npm install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/firestore
```

## Step 7: Run the App

### Android

```bash
npm run android
```

### iOS

```bash
cd ios
pod install
cd ..
npm run ios
```

## Features Implemented

### Authentication
- ✅ User registration with email and password
- ✅ User login with email and password
- ✅ User logout
- ✅ Persistent authentication state
- ✅ Automatic user data sync with Firestore

### User Data Storage
- ✅ User profile stored in Firestore (`users` collection)
- ✅ User details include:
  - UID (from Firebase Auth)
  - Email
  - Display Name
  - Created At timestamp
  - Last Login timestamp
  - Phone Number (optional)

### User Interface
- ✅ Login/Register screen with toggle
- ✅ Home screen with user welcome message
- ✅ Logout functionality
- ✅ Loading states during authentication

## File Structure

```
src/
├── config/
│   └── firebase.ts          # Firebase initialization
├── context/
│   └── AuthContext.tsx      # Authentication context provider
├── services/
│   └── authService.ts       # Authentication service functions
└── screens/
    ├── LoginScreen.tsx       # Login/Register screen
    └── HomeScreen.tsx        # Main app screen (with tracking)
```

## Usage

### Using Authentication in Components

```typescript
import {useAuth} from '../context/AuthContext';

function MyComponent() {
  const {user, isAuthenticated, loading} = useAuth();
  
  if (loading) {
    return <LoadingSpinner />;
  }
  
  if (!isAuthenticated) {
    return <LoginScreen />;
  }
  
  return <div>Welcome, {user?.displayName}!</div>;
}
```

### Authentication Service Functions

```typescript
import {
  registerUser,
  loginUser,
  logoutUser,
  getCurrentUser,
  updateUserProfile,
  resetPassword,
} from '../services/authService';

// Register a new user
await registerUser('user@example.com', 'password123', 'John Doe');

// Login
await loginUser('user@example.com', 'password123');

// Logout
await logoutUser();

// Get current user
const user = await getCurrentUser();

// Update profile
await updateUserProfile({displayName: 'Jane Doe'});

// Reset password
await resetPassword('user@example.com');
```

## Troubleshooting

### Android Build Errors

If you encounter build errors:
1. Clean the build: `cd android && ./gradlew clean && cd ..`
2. Rebuild: `npm run android`

### iOS Build Errors

If you encounter build errors:
1. Clean pods: `cd ios && rm -rf Pods Podfile.lock && pod install && cd ..`
2. Clean Xcode build folder: In Xcode, Product → Clean Build Folder
3. Rebuild: `npm run ios`

### Authentication Not Working

1. Verify `google-services.json` (Android) and `GoogleService-Info.plist` (iOS) are in the correct locations
2. Check that Email/Password authentication is enabled in Firebase Console
3. Verify Firestore is enabled and rules are set correctly
4. Check console logs for error messages

### User Data Not Saving

1. Verify Firestore security rules allow authenticated users to write
2. Check that Firestore is enabled in Firebase Console
3. Verify the `users` collection exists (it will be created automatically on first write)

## Security Notes

- Never commit `google-services.json` or `GoogleService-Info.plist` to public repositories
- Use environment variables for sensitive configuration in production
- Update Firestore security rules before deploying to production
- Consider implementing additional security measures like email verification

## Next Steps

- Add email verification
- Implement password reset flow
- Add social authentication (Google, Facebook, etc.)
- Add user profile editing screen
- Implement user preferences storage

