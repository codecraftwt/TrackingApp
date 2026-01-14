/**
 * Authentication Context
 * Provides authentication state and methods throughout the app
 */

import React, {createContext, useState, useEffect, useContext} from 'react';
import auth, {FirebaseAuthTypes} from '@react-native-firebase/auth';
import {UserData, getCurrentUser} from '../services/authService';

interface AuthContextType {
  user: UserData | null;
  loading: boolean;
  isAuthenticated: boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const [user, setUser] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) {
        setUser(null);
        return;
      }

      const userData = await getCurrentUser();
      setUser(userData);
    } catch (error: any) {
      // If getCurrentUser fails, try to get basic data from Auth
      const currentUser = auth().currentUser;
      if (currentUser) {
        console.warn('Error refreshing user, using Auth data:', error.message);
        setUser({
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: currentUser.displayName || undefined,
          createdAt: new Date(),
          lastLoginAt: new Date(),
          phoneNumber: currentUser.phoneNumber || undefined,
        });
      } else {
        setUser(null);
      }
    }
  };

  useEffect(() => {
    // Set up auth state listener
    const unsubscribe = auth().onAuthStateChanged(
      async (firebaseUser: FirebaseAuthTypes.User | null) => {
        if (firebaseUser) {
          try {
            const userData = await getCurrentUser();
            setUser(userData);
          } catch (error: any) {
            // If we can't get user data but user is authenticated, create basic user data from Auth
            console.warn('Error getting user data, using Auth data:', error.message);
            setUser({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || undefined,
              createdAt: new Date(),
              lastLoginAt: new Date(),
              phoneNumber: firebaseUser.phoneNumber || undefined,
            });
          }
        } else {
          setUser(null);
        }
        setLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const value: AuthContextType = {
    user,
    loading,
    isAuthenticated: !!user,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

