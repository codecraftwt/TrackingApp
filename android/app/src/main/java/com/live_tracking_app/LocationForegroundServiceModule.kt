package com.live_tracking_app

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class LocationForegroundServiceModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

    private var serviceIntent: Intent? = null

    init {
        reactContext.addLifecycleEventListener(this)
        // Set the React context in the service
        LocationForegroundService.setReactContext(reactContext)
    }

    override fun getName(): String {
        return "LocationForegroundService"
    }

    @ReactMethod
    fun startLocationService() {
        val context = reactApplicationContext
        serviceIntent = Intent(context, LocationForegroundService::class.java).apply {
            action = LocationForegroundService.ACTION_START
        }

        // Set the React context in the service
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(context, serviceIntent!!)
        } else {
            context.startService(serviceIntent)
        }
    }

    @ReactMethod
    fun stopLocationService() {
        val context = reactApplicationContext
        serviceIntent = Intent(context, LocationForegroundService::class.java).apply {
            action = LocationForegroundService.ACTION_STOP
        }
        context.startService(serviceIntent)
    }

    @ReactMethod
    fun isLocationServiceRunning(promise: Promise) {
        val activityManager = reactApplicationContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val runningServices = activityManager.getRunningServices(Integer.MAX_VALUE)

        for (service in runningServices) {
            if (LocationForegroundService::class.java.name == service.service.className) {
                promise.resolve(true)
                return
            }
        }
        promise.resolve(false)
    }

    override fun onHostResume() {
        // App resumed
    }

    override fun onHostPause() {
        // App paused
    }

    override fun onHostDestroy() {
        // App destroyed - service should continue running if started
    }
}

