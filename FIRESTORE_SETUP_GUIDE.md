# Firestore Database Setup Guide

This guide will help you set up Firestore Database and ensure user data is properly stored.

## Step 1: Enable Firestore Database

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: **trackingapp-6777a**
3. Click on **Firestore Database** in the left sidebar
4. If you haven't created a database yet:
   - Click **Create database**
   - Choose **Start in test mode** (for development)
   - Select a location (choose closest to your users)
   - Click **Enable**

## Step 2: Set Up Firestore Security Rules

**IMPORTANT:** Without proper security rules, Firestore will reject all write operations!

1. In Firestore Database, click on the **Rules** tab
2. Replace the existing rules with the following:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection - users can only read/write their own document
    match /users/{userId} {
      // Allow read and write if user is authenticated and the document belongs to them
      allow read, write: if request.auth != null && request.auth.uid == userId;
      
      // Allow create during registration (when user is authenticated)
      allow create: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

3. Click **Publish** to save the rules

## Step 3: Verify Firestore is Enabled

1. In Firebase Console, go to **Project Settings** (gear icon)
2. Scroll down to **Your apps** section
3. Make sure your Android app is registered
4. Verify that `google-services.json` is in `android/app/` directory

## Step 4: Test the Setup

After setting up:

1. **Register a new user** in your app
2. **Check the console logs** - you should see:
   - `✅ User data saved to Firestore successfully!`
   - `Document path: users/{userId}`
3. **Verify in Firebase Console**:
   - Go to Firestore Database
   - Click on **Data** tab
   - You should see a `users` collection
   - Click on it to see user documents with UIDs as document IDs

## Step 5: Troubleshooting

### Issue: User data not appearing in Firestore

**Check 1: Security Rules**
- Make sure security rules are published (see Step 2)
- Rules must allow authenticated users to write to their own document

**Check 2: Firestore is Enabled**
- Go to Firestore Database in Firebase Console
- If you see "Create database", Firestore is not enabled yet

**Check 3: Check Console Logs**
- Look for error messages in your app console
- Common errors:
  - `permission-denied` - Security rules issue
  - `unavailable` - Firestore not enabled or network issue
  - `not-found` - Collection doesn't exist (will be created automatically)

**Check 4: Verify User is Authenticated**
- User must be authenticated before writing to Firestore
- Check Firebase Authentication - user should be listed there

**Check 5: Network Connection**
- Ensure device/emulator has internet connection
- Firestore requires active internet connection

### Issue: Permission Denied Error

If you see `permission-denied` error:

1. **Check Security Rules** - Make sure rules allow authenticated users:
   ```javascript
   allow read, write: if request.auth != null && request.auth.uid == userId;
   ```

2. **Verify User is Authenticated**:
   - User must be logged in
   - Check Firebase Authentication console

3. **Check Document Path**:
   - Document ID must match the authenticated user's UID
   - Path should be: `users/{userId}` where `userId` is the auth UID

## Step 6: Production Security Rules (Optional)

For production, use more restrictive rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      // Users can read their own data
      allow read: if request.auth != null && request.auth.uid == userId;
      
      // Users can create their own document during registration
      allow create: if request.auth != null 
                    && request.auth.uid == userId
                    && request.resource.data.uid == userId;
      
      // Users can update their own document (but not change UID or email)
      allow update: if request.auth != null 
                    && request.auth.uid == userId
                    && request.resource.data.uid == resource.data.uid
                    && request.resource.data.email == resource.data.email;
      
      // Users cannot delete their own document
      allow delete: if false;
    }
  }
}
```

## Data Structure

Your user data will be stored like this:

```
users/
  └── {userId}/
      ├── uid: "abc123..."
      ├── email: "user@example.com"
      ├── displayName: "John Doe"
      ├── phoneNumber: "+1234567890"
      ├── address: {
      │     street: "123 Main St",
      │     city: "New York",
      │     state: "NY",
      │     zipCode: "10001",
      │     country: "USA"
      │   }
      ├── dateOfBirth: "1990-01-01"
      ├── gender: "Male"
      ├── createdAt: Timestamp
      └── lastLoginAt: Timestamp
```

## Quick Checklist

- [ ] Firestore Database is created
- [ ] Security rules are set and published
- [ ] `google-services.json` is in `android/app/` directory
- [ ] User can register successfully
- [ ] Console shows "User data saved to Firestore successfully"
- [ ] User document appears in Firestore Console under `users` collection

## Need Help?

If data still doesn't appear:

1. **Check app logs** for specific error messages
2. **Verify in Firebase Console**:
   - Authentication shows the user
   - Firestore Database exists
   - Security rules are published
3. **Test with simpler data** first to isolate the issue
4. **Check network connectivity** on your device/emulator

