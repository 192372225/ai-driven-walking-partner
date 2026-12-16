# SafeWalk: AI-Driven Walking Partner Matching System for Enhanced Personal Safety

SafeWalk is a full-stack, cross-platform personal safety system that combines explainable AI matching algorithms, real-time mutual consent location sharing, offline map guidance, and instant emergency response infrastructure (including India National Emergency **112**, Women Helpline **1091**, and Medical Ambulance **108**).

---

## Architecture Overview

```
                      ┌──────────────────────────────────────────────┐
                      │              SafeWalk Clients                │
                      │  • Android Mobile App (SafeWalk.apk)         │
                      │  • Flutter Cross-Platform Client (mobile/)   │
                      │  • React + Vite + Tailwind Web (web/)        │
                      └──────────────────────┬───────────────────────┘
                                             │
                       HTTPS / WSS / Firestore Realtime Listeners
                                             │
                      ┌──────────────────────▼───────────────────────┐
                      │          Firebase Cloud Backend              │
                      │  • Firebase Authentication (Email/Google/OTP)│
                      │  • Cloud Firestore (20 granular collections) │
                      │  • Firebase Storage (Rules-protected)        │
                      │  • Cloud Messaging (FCM Push Notifications)   │
                      │  • Firebase App Check & Rate Limiting        │
                      └──────────────────────┬───────────────────────┘
                                             │
                      ┌──────────────────────▼───────────────────────┐
                      │    Cloud Functions & AI Matching Engine      │
                      │  • functions/src/matching/matchingService.ts │
                      │  • Weighted Multi-Factor Algorithm:          │
                      │      - Starting Proximity (Haversine km)     │
                      │      - Route Overlap Percentage              │
                      │      - Pace / Speed Synchronization          │
                      │      - Identity Verification & Trust Score   │
                      │      - Departure Time Window                 │
                      │  • Server-Side Authorization & Audit Logs    │
                      └──────────────────────────────────────────────┘
```

---

## Project Structure

```
ai-driven-walking/
├── SafeWalk.apk                     # Compiled, aligned & cryptographically signed Android APK
├── android_build/                   # Android native build toolchain & source
│   ├── AndroidManifest.xml          # Complete security & location permissions
│   ├── build_apk.py                 # Automated AAPT2 + Javac + D8 + Apksigner pipeline
│   ├── res/                         # Android drawables, colors, themes, layout
│   ├── src/com/safewalk/app/        # Native MainActivity & WebAppBridge
│   └── assets/index.html            # Bundled offline-capable SafeWalk application
│
├── mobile/                          # Full Flutter Mobile Application Codebase
│   ├── lib/
│   │   ├── core/                    # Theme, Router, Auth & Location Services
│   │   ├── data/models/             # User, PartnerMatch, Session, Friend, Chat, History models
│   │   └── presentation/            # 10 Screen modules:
│   │       ├── auth/                # Login, Register, Verify Email, Forgot Password, Landing
│   │       ├── dashboard/           # Main User Dashboard & Quick Actions
│   │       ├── map/                 # Interactive Maps, Safe Corridors, Offline Manager
│   │       ├── partners/            # AI Match Cards, Partner Details, Live Walking Session
│   │       ├── safety/              # Safety Center, 5-Second SOS, India 112/1091/108 Hotlines
│   │       ├── friends/             # Granular Duration Sharing (15m, 1h, trip, continuous)
│   │       ├── chat/                # In-Session Encrypted Chat & Safety Templates
│   │       ├── history/             # Walking History, Safety Scores, Data Purge/Export
│   │       └── profile/             # Profile, Speed, Preferences, Account Deletion
│   └── pubspec.yaml                 # Dependencies for Flutter 3+
│
├── web/                             # React + Vite + Tailwind CSS Web & Admin Portal
│   ├── index.html                   # HTML Entry with Tailwind & Inter typography
│   ├── package.json                 # React 18, Vite 5, Tailwind CSS
│   └── src/
│       ├── main.tsx                 # React DOM Root
│       └── App.tsx                  # Landing, Dashboard, AI Matching, Safety Center, Admin
│
├── functions/                       # Firebase Cloud Functions (TypeScript)
│   ├── src/
│   │   ├── matching/
│   │   │   └── matchingService.ts   # Explainable AI Matching algorithm with Haversine & Route logic
│   │   └── index.ts                 # Callable functions: match, sendRequest, triggerSOS, reviewReport
│   ├── package.json
│   └── tsconfig.json
│
├── firestore.rules                  # Production Firebase Security Rules (20 Collections)
├── firestore.indexes.json           # Composite queries and index definitions
├── storage.rules                    # Profile photos and safety evidence security rules
└── firebase.json                    # Project configuration & Emulator suite mapping
```

---

## Key Features Implemented

### 1. Explainable AI Partner Matching
- Multi-factor deterministic scoring on a 0–100 scale:
  - **Route Overlap Percentage (35% default weight)**
  - **Starting Proximity (25% default weight)**
  - **Walking Pace / Speed Compatibility (15% default weight)**
  - **Identity Verification & Experience (15% default weight)**
  - **Departure Timing Window (10% default weight)**
- Clean service interface ready for deep learning / TensorFlow Lite embedding replacement.
- Configurable weights managed dynamically by administrators without app updates.

### 2. Privacy & Consent-Driven Live Tracking
- Raw GPS coordinates are never publicly broadcast to online strangers.
- Coarse approximate distance is shown until mutual acceptance of a walking session.
- Friends only view live coordinates when granted explicit time-boxed durations (15 mins, 1 hour, or trip duration).
- Automated 7-day telemetry purge complying with GDPR and DPDP Act.

### 3. Emergency SOS & Safety Center
- Accessible SOS button with 5-second countdown to prevent accidental activation.
- Immediate bypass option for life-threatening situations.
- Configurable emergency dispatch hotlines for India:
  - **112**: All-in-One National Emergency Control Room (Police, Fire, Disaster).
  - **1091**: 24/7 Dedicated Women in Distress Helpline.
  - **108**: Emergency Medical Ambulance & Trauma Response.
- Automated Route Deviation Detection (flags paths deviating > 100 meters from safe corridors).

### 4. Admin Portal
- Platform metrics: Total registered users, active walking sessions, pending safety reports.
- User management: Suspend abusive users, review flagged chat transcripts and route deviations.
- Dynamic AI Matching Weights tuner with live Firestore synchronization.

---

## Android APK Package

The release-ready APK has been assembled and signed:
- **Location**: [`SafeWalk.apk`](file:///c:/Users/manik/OneDrive/Desktop/ai%20driven%20walking/SafeWalk.apk)
- **Package ID**: `com.safewalk.app`
- **Signatures**: Verified v1 (JAR), v2 (APK Scheme v2), and v3 (APK Scheme v3)
- **Capabilities**: Offline-first standalone operation, native GPS tracking, emergency 112 dialing, background location service.

To install directly onto an Android device or emulator:
```powershell
adb install -r "SafeWalk.apk"
```
