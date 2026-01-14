package com.live_tracking_app

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Binder
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class LocationForegroundService : Service(), LocationListener {
    private val binder = LocalBinder()
    private var locationManager: LocationManager? = null
    private var notificationManager: NotificationManager? = null
    private val CHANNEL_ID = "location_tracking_channel"
    private val NOTIFICATION_ID = 1001

    companion object {
        private var reactContext: ReactApplicationContext? = null
        const val ACTION_START = "com.live_tracking_app.START_LOCATION_TRACKING"
        const val ACTION_STOP = "com.live_tracking_app.STOP_LOCATION_TRACKING"
        
        fun setReactContext(context: ReactApplicationContext?) {
            reactContext = context
        }
        
        fun getReactContext(): ReactApplicationContext? {
            return reactContext
        }
    }

    inner class LocalBinder : Binder() {
        fun getService(): LocationForegroundService = this@LocationForegroundService
    }

    override fun onBind(intent: Intent?): IBinder {
        return binder
    }

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                startLocationTracking()
                startForeground(NOTIFICATION_ID, createNotification())
            }
            ACTION_STOP -> {
                stopLocationTracking()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Location Tracking",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows ongoing location tracking"
                setShowBadge(false)
            }
            notificationManager?.createNotificationChannel(channel)
        }
    }

    private fun createNotification(): Notification {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Location Tracking Active")
            .setContentText("Tracking your location in the background")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }

    private fun startLocationTracking() {
        try {
            val hasFineLocation = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            val hasCoarseLocation = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

            if (!hasFineLocation && !hasCoarseLocation) {
                sendLocationError("Location permissions not granted")
                return
            }

            // Always prefer GPS provider for accuracy
            if (hasFineLocation && locationManager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true) {
                locationManager?.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    1000L, // 1 second
                    5f, // 5 meters
                    this,
                    Looper.getMainLooper()
                )
            }

            // Use network provider as backup only if GPS is not available
            if (hasCoarseLocation && locationManager?.isProviderEnabled(LocationManager.NETWORK_PROVIDER) == true) {
                locationManager?.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    5000L, // 5 seconds
                    10f, // 10 meters
                    this,
                    Looper.getMainLooper()
                )
            }
        } catch (e: SecurityException) {
            sendLocationError("Location permission error: ${e.message}")
        } catch (e: Exception) {
            sendLocationError("Location tracking error: ${e.message}")
        }
    }

    private fun stopLocationTracking() {
        locationManager?.removeUpdates(this)
    }

    override fun onLocationChanged(location: Location) {
        // Validate location
        if (location.latitude == 0.0 && location.longitude == 0.0) {
            // Invalid location, skip it
            return
        }

        // Filter out very inaccurate locations (>100 meters)
        if (location.hasAccuracy() && location.accuracy > 100) {
            // Log but don't send very inaccurate locations
            android.util.Log.w("LocationService", "Skipping inaccurate location: ${location.accuracy}m")
            return
        }

        val locationData = Arguments.createMap().apply {
            putDouble("latitude", location.latitude)
            putDouble("longitude", location.longitude)
            putDouble("timestamp", location.time.toDouble())
            if (location.hasAccuracy()) {
                putDouble("accuracy", location.accuracy.toDouble())
            }
            if (location.hasBearing()) {
                putDouble("heading", location.bearing.toDouble())
            }
            if (location.hasSpeed()) {
                putDouble("speed", location.speed.toDouble())
            }
        }

        sendLocationUpdate(locationData)
    }

    override fun onProviderEnabled(provider: String) {
        // Provider enabled
    }

    override fun onProviderDisabled(provider: String) {
        sendLocationError("Location provider disabled: $provider")
    }

    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {
        // Status changed
    }

    private fun sendLocationUpdate(locationData: WritableMap) {
        LocationForegroundService.getReactContext()?.let { context ->
            context
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onLocationUpdate", locationData)
        }
    }

    private fun sendLocationError(error: String) {
        LocationForegroundService.getReactContext()?.let { context ->
            val errorData = Arguments.createMap().apply {
                putString("error", error)
            }
            context
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onLocationError", errorData)
        }
    }

    override fun onDestroy() {
        stopLocationTracking()
        super.onDestroy()
    }
}

