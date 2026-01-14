# Quick Fix: User Data Not Storing in Firestore

## Problem
User is created in Firebase Authentication but data is not appearing in Firestore Database.

## Solution (3 Steps)

### Step 1: Enable Firestore Database
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Click **Firestore Database** in left sidebar
4. If you see "Create database", click it and enable Firestore
5. Choose **Start in test mode** and select a location

### Step 2: Set Security Rules (CRITICAL!)
1. In Firestore Database, click **Rules** tab
2. Replace all rules with this:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

3. Click **Publish**

### Step 3: Test Registration
1. Register a new user in your app
2. Check console logs - you should see: `✅ User data saved to Firestore successfully!`
3. In Firebase Console → Firestore Database → Data tab
4. You should see `users` collection with user documents

## Common Errors

### "permission-denied"
- **Fix:** Security rules not set correctly (see Step 2)
- Make sure rules are published

### "unavailable"
- **Fix:** Firestore not enabled (see Step 1)
- Check internet connection

### No error but data not appearing
- **Fix:** Check console logs for detailed error messages
- Verify security rules are published
- Ensure user is authenticated

## Verify It's Working

After registration, check:
1. ✅ Firebase Authentication → Users (user should be listed)
2. ✅ Firestore Database → Data → `users` collection (document should exist)
3. ✅ Console logs show success message

## Still Not Working?

1. Check app console for specific error messages
2. Verify `google-services.json` is in `android/app/` directory
3. Make sure device/emulator has internet connection
4. Try registering a new user after fixing security rules

For detailed instructions, see `FIRESTORE_SETUP_GUIDE.md`

