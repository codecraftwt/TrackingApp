/**
 * Authentication Service
 * Handles user authentication with Firebase Auth
 */

import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

export interface UserData {
  uid: string;
  email: string;
  displayName?: string;
  createdAt: Date;
  lastLoginAt: Date;
  phoneNumber?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  dateOfBirth?: string;
  gender?: string;
}

/**
 * Register a new user with email and password
 * Stores user details in Firestore
 */
export interface RegisterUserData {
  email: string;
  password: string;
  displayName?: string;
  phoneNumber?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  dateOfBirth?: string;
  gender?: string;
}

export const registerUser = async (
  userData: RegisterUserData,
): Promise<UserData> => {
  const {email, password, displayName, phoneNumber, address, dateOfBirth, gender} = userData;
  try {
    // Create user with Firebase Auth
    const userCredential = await auth().createUserWithEmailAndPassword(
      email,
      password,
    );

    // Update display name if provided
    if (displayName && userCredential.user) {
      try {
        await userCredential.user.updateProfile({displayName});
      } catch (profileError) {
        console.warn('Failed to update profile:', profileError);
        // Continue even if profile update fails
      }
    }

    // Prepare user data for Firestore
    const now = new Date();
    const createdUserData: UserData = {
      uid: userCredential.user.uid,
      email: userCredential.user.email || email,
      displayName: displayName || userCredential.user.displayName || undefined,
      createdAt: now,
      lastLoginAt: now,
      phoneNumber: phoneNumber || userCredential.user.phoneNumber || undefined,
      address: address,
      dateOfBirth: dateOfBirth,
      gender: gender,
    };

    // Store user details in Firestore with retry logic
    const db = firestore();
    const userRef = db.collection('users').doc(userCredential.user.uid);
    
    // Firestore will automatically convert Date objects to Timestamps
    const firestoreData: any = {
      uid: createdUserData.uid,
      email: createdUserData.email,
      displayName: createdUserData.displayName || null,
      createdAt: now,
      lastLoginAt: now,
      phoneNumber: createdUserData.phoneNumber || null,
    };

    // Add optional fields if provided
    if (address) {
      firestoreData.address = {
        street: address.street || null,
        city: address.city || null,
        state: address.state || null,
        zipCode: address.zipCode || null,
        country: address.country || null,
      };
    }
    if (dateOfBirth) {
      firestoreData.dateOfBirth = dateOfBirth;
    }
    if (gender) {
      firestoreData.gender = gender;
    }

    // Try to save with retry logic
    let retries = 3;
    let saved = false;
    let lastError: any = null;
    
    console.log('Attempting to save user data to Firestore:', {
      uid: userCredential.user.uid,
      email: email,
      hasAddress: !!address,
    });
    
    while (retries > 0 && !saved) {
      try {
        await userRef.set(firestoreData, {merge: false});
        console.log('✅ User data saved to Firestore successfully!');
        console.log('Document path:', `users/${userCredential.user.uid}`);
        saved = true;
      } catch (firestoreError: any) {
        lastError = firestoreError;
        retries--;
        console.error(`❌ Firestore save error (${4 - retries}/3):`, {
          code: firestoreError.code,
          message: firestoreError.message,
          stack: firestoreError.stack,
        });
        
        if (retries === 0) {
          // If all retries failed, throw error to notify user
          console.error('❌ Failed to save user to Firestore after all retries');
          throw new Error(
            `Failed to save user data: ${firestoreError.message || 'Unknown error'}. ` +
            `Please check Firestore security rules and ensure Firestore is enabled.`
          );
        } else {
          console.warn(`⏳ Retrying Firestore save... (${retries} attempts left)`);
          // Wait before retry (exponential backoff)
          await new Promise<void>(resolve => setTimeout(() => resolve(), 1000 * (4 - retries)));
        }
      }
    }

    // Verify the data was saved by reading it back
    if (saved) {
      try {
        const verifyDoc = await userRef.get();
        if (verifyDoc.exists()) {
          console.log('✅ Verified: User document exists in Firestore');
        } else {
          console.warn('⚠️ Warning: User document not found after save');
        }
      } catch (verifyError) {
        console.warn('⚠️ Could not verify document save:', verifyError);
      }
    }

    return createdUserData;
  } catch (error: any) {
    console.error('❌ Registration error:', error);
    throw new Error(error.message || 'Registration failed');
  }
};

/**
 * Login user with email and password
 */
export const loginUser = async (
  email: string,
  password: string,
): Promise<UserData> => {
  try {
    const userCredential = await auth().signInWithEmailAndPassword(
      email,
      password,
    );

    // Base user data from Auth
    const userData: UserData = {
      uid: userCredential.user.uid,
      email: userCredential.user.email || email,
      displayName: userCredential.user.displayName || undefined,
      createdAt: new Date(),
      lastLoginAt: new Date(),
      phoneNumber: userCredential.user.phoneNumber || undefined,
    };

    // Try to update/create user in Firestore
    const db = firestore();
    const userRef = db.collection('users').doc(userCredential.user.uid);

    try {
      // Try to get existing user data first
      const userDoc = await userRef.get();

      if (userDoc.exists()) {
        // Update last login time (Firestore will convert Date to Timestamp)
        await userRef.update({
          lastLoginAt: new Date(),
        });

        // Get updated data
        const firestoreData = userDoc.data();
        return {
          ...userData,
          displayName: firestoreData?.displayName || userData.displayName,
          createdAt: firestoreData?.createdAt?.toDate() || userData.createdAt,
        };
      } else {
        // Create user document if it doesn't exist (with proper Timestamps)
        const now = new Date();
        const newUserData = {
          uid: userData.uid,
          email: userData.email,
          displayName: userData.displayName || null,
          createdAt: now,
          lastLoginAt: now,
          phoneNumber: userData.phoneNumber || null,
          address: null,
          dateOfBirth: null,
          gender: null,
        };
        await userRef.set(newUserData);
        console.log('✅ User document created in Firestore during login');
        console.log('Document path:', `users/${userData.uid}`);
        
        // Return the newly created data
        return {
          ...userData,
          address: undefined,
          dateOfBirth: undefined,
          gender: undefined,
        };
      }
    } catch (firestoreError: any) {
      // Log but don't fail login - user is still authenticated
      console.warn('Firestore operation failed during login:', firestoreError.message);
    }

    return userData;
  } catch (error: any) {
    throw new Error(error.message || 'Login failed');
  }
};

/**
 * Logout current user
 */
export const logoutUser = async (): Promise<void> => {
  try {
    await auth().signOut();
  } catch (error: any) {
    throw new Error(error.message || 'Logout failed');
  }
};

/**
 * Get current authenticated user data
 * Handles Firestore unavailable errors gracefully by falling back to Auth data
 */
export const getCurrentUser = async (): Promise<UserData | null> => {
  try {
    const currentUser = auth().currentUser;
    if (!currentUser) {
      return null;
    }

    // Try to get user data from Firestore with error handling
    try {
      const userDoc = await firestore()
        .collection('users')
        .doc(currentUser.uid)
        .get();

      if (userDoc.exists()) {
        const data = userDoc.data();
        return {
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: data?.displayName || currentUser.displayName || undefined,
          createdAt: data?.createdAt?.toDate() || new Date(),
          lastLoginAt: data?.lastLoginAt?.toDate() || new Date(),
          phoneNumber: data?.phoneNumber || currentUser.phoneNumber || undefined,
          address: data?.address || undefined,
          dateOfBirth: data?.dateOfBirth || undefined,
          gender: data?.gender || undefined,
        };
      }
    } catch (firestoreError: any) {
      // If Firestore is unavailable, log but don't fail - use Auth data as fallback
      console.warn('Firestore unavailable, using Auth data:', firestoreError.message);
    }

    // Fallback to auth data if Firestore doc doesn't exist or is unavailable
    return {
      uid: currentUser.uid,
      email: currentUser.email || '',
      displayName: currentUser.displayName || undefined,
      createdAt: new Date(),
      lastLoginAt: new Date(),
      phoneNumber: currentUser.phoneNumber || undefined,
      address: undefined,
      dateOfBirth: undefined,
      gender: undefined,
    };
  } catch (error: any) {
    // Only throw if it's a critical error (no user at all)
    throw new Error(error.message || 'Failed to get user data');
  }
};

/**
 * Update user profile
 */
export const updateUserProfile = async (
  updates: Partial<Omit<UserData, 'uid' | 'email' | 'createdAt'>>,
): Promise<void> => {
  try {
    const currentUser = auth().currentUser;
    if (!currentUser) {
      throw new Error('No user logged in');
    }

    // Update Firebase Auth profile
    if (updates.displayName) {
      await currentUser.updateProfile({displayName: updates.displayName});
    }

    // Update Firestore
    const updateData: any = {};
    if (updates.displayName) updateData.displayName = updates.displayName;
    if (updates.phoneNumber) updateData.phoneNumber = updates.phoneNumber;
    if (updates.address) updateData.address = updates.address;
    if (updates.dateOfBirth) updateData.dateOfBirth = updates.dateOfBirth;
    if (updates.gender) updateData.gender = updates.gender;

    if (Object.keys(updateData).length > 0) {
      await firestore()
        .collection('users')
        .doc(currentUser.uid)
        .update(updateData);
    }
  } catch (error: any) {
    throw new Error(error.message || 'Failed to update profile');
  }
};

/**
 * Reset password
 */
export const resetPassword = async (email: string): Promise<void> => {
  try {
    await auth().sendPasswordResetEmail(email);
  } catch (error: any) {
    throw new Error(error.message || 'Failed to send password reset email');
  }
};

/**
 * Sync user data to Firestore
 * Ensures user data exists in Firestore, creates it if missing
 */
export const syncUserToFirestore = async (): Promise<void> => {
  try {
    const currentUser = auth().currentUser;
    if (!currentUser) {
      throw new Error('No user logged in');
    }

    const db = firestore();
    const userRef = db.collection('users').doc(currentUser.uid);
    const userDoc = await userRef.get();

    if (!userDoc.exists()) {
      // Create user document if it doesn't exist
      const now = new Date();
      const userData: any = {
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || null,
        createdAt: now,
        lastLoginAt: now,
        phoneNumber: currentUser.phoneNumber || null,
        address: null,
        dateOfBirth: null,
        gender: null,
      };

      await userRef.set(userData);
      console.log('✅ User data synced to Firestore');
      console.log('Document path:', `users/${currentUser.uid}`);
    } else {
      console.log('✅ User document already exists in Firestore');
    }
  } catch (error: any) {
    console.error('❌ Error syncing user to Firestore:', {
      code: error.code,
      message: error.message,
    });
    throw new Error(
      `Failed to sync user data: ${error.message}. ` +
      `Please check Firestore security rules and ensure Firestore is enabled.`
    );
  }
};

