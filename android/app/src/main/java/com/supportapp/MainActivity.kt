package com.supportapp

import android.app.NotificationManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  override fun onResume() {
    super.onResume()
    // Clear both Firebase and locally posted notifications on every foreground entry.
    getSystemService(NotificationManager::class.java).cancelAll()
  }

  override fun getMainComponentName(): String = "supportapp"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
