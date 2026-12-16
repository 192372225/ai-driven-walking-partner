// PLACEHOLDER — Generate this file using the FlutterFire CLI:
//   dart pub global activate flutterfire_cli
//   flutterfire configure --project=YOUR_FIREBASE_PROJECT_ID
//
// This will create a real firebase_options.dart with your credentials.
// DO NOT commit this file to source control without reviewing what it contains.
// The API keys in this file are restricted to specific bundle IDs and platforms.

import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        throw UnsupportedError(
          'DefaultFirebaseOptions are not supported for this platform.',
        );
    }
  }

  // REPLACE all values below with your actual Firebase project credentials.
  // You get these by running: flutterfire configure

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyDD7_DU-MOjxndIKsygiOfW7ySXoJsuwhU',
    appId: '1:987254168196:web:0c056b27688bb4021740d1',
    messagingSenderId: '987254168196',
    projectId: 'safewalk-safety-app',
    authDomain: 'safewalk-safety-app.firebaseapp.com',
    storageBucket: 'safewalk-safety-app.firebasestorage.app',
    measurementId: 'G-K52KK17BZZ',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyDD7_DU-MOjxndIKsygiOfW7ySXoJsuwhU',
    appId: '1:987254168196:android:safewalk',
    messagingSenderId: '987254168196',
    projectId: 'safewalk-safety-app',
    storageBucket: 'safewalk-safety-app.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'YOUR_IOS_API_KEY',
    appId: 'YOUR_IOS_APP_ID',
    messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
    projectId: 'YOUR_PROJECT_ID',
    storageBucket: 'YOUR_PROJECT_ID.appspot.com',
    iosClientId: 'YOUR_IOS_CLIENT_ID',
    iosBundleId: 'com.safewalk.app',
  );
}
