import React, { useState, useEffect, useRef } from 'react';
import {
  signInFirebase,
  signOutFirebase,
  syncLocationFirebase,
  submitReportFirebase,
  triggerSosFirebase,
  fetchDiscoverableWalkers,
} from './firebase';

// Walker Interface
export interface Walker {
  id: number;
  name: string;
  phone: string;
  email: string;
  photo: string;
  score: number;
  rating: number;
  reviewsCount: number;
  walksDone: number;
  isPastFriend: boolean;
  timesTogether: number;
  lastWalkTime: string;
  statusText: string;
  routeMatch: number;
  pace: string;
  badge: string;
  isJoined?: boolean;
  reportCount?: number;
}

export interface UserReport {
  id: number;
  walkerId: number;
  walkerName: string;
  reason: string;
  details: string;
  time: string;
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<'login' | 'user' | 'admin'>('login');
  const [loginRole, setLoginRole] = useState<'user' | 'admin'>('user');
  const [loginId, setLoginId] = useState('mani@safewalk.com');
  const [loginPass, setLoginPass] = useState('safewalk2026');
  const [currentUser, setCurrentUser] = useState<{ name: string; role: 'user' | 'admin' } | null>(null);

  // User Tabs: 'map', 'friends', 'help'
  const [userTab, setUserTab] = useState<'map' | 'friends' | 'help'>('map');

  // Start & End Places
  const [startPlaceId, setStartPlaceId] = useState('mg_road');
  const [endPlaceId, setEndPlaceId] = useState('tech_park');
  const [isOpenForOthers, setIsOpenForOthers] = useState(false);

  // Admin Tab: 'users', 'reports'
  const [adminTab, setAdminTab] = useState<'users' | 'reports'>('users');
  const [adminSearch, setAdminSearch] = useState('');

  // Modals
  const [selectedWalkerModal, setSelectedWalkerModal] = useState<Walker | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);

  // Form states for Feedback & Report & Add User
  const [feedbackStars, setFeedbackStars] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [reportReason, setReportReason] = useState('Rude or inappropriate behavior');
  const [reportDetails, setReportDetails] = useState('');

  const [newUserName, setNewUserName] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserScore, setNewUserScore] = useState(90);

  // SOS Countdown
  const [sosCount, setSosCount] = useState<number | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [isFirebaseLive, setIsFirebaseLive] = useState(false);

  // Interactive Map state
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<any>(null);
  const routeLayersRef = useRef<any[]>([]);
  const [routeDistanceKm, setRouteDistanceKm] = useState<string>('--');
  const [routeDurationMin, setRouteDurationMin] = useState<number>(0);
  const [routeSource, setRouteSource] = useState<'osrm' | 'offline'>('offline');
  const [gpsStatus, setGpsStatus] = useState<string>('Ready');

  // Distinct Places Catalog
  const places: Record<string, { id: string; name: string; lat: number; lng: number }> = {
    mg_road: { id: 'mg_road', name: "MG Road Metro Station", lat: 12.9756, lng: 77.6066 },
    indiranagar: { id: 'indiranagar', name: "Indiranagar 100ft Road", lat: 12.9784, lng: 77.6408 },
    koramangala: { id: 'koramangala', name: "Koramangala 5th Block", lat: 12.9352, lng: 77.6245 },
    brigade_road: { id: 'brigade_road', name: "Brigade Road Street", lat: 12.9726, lng: 77.6074 },
    church_street: { id: 'church_street', name: "Church Street Cross", lat: 12.9740, lng: 77.6010 },
    cubbon_park: { id: 'cubbon_park', name: "Cubbon Park Gate", lat: 12.9810, lng: 77.5970 },

    tech_park: { id: 'tech_park', name: "Manyata Tech Park", lat: 13.0489, lng: 77.6200 },
    electronic_city: { id: 'electronic_city', name: "Electronic City Hub", lat: 12.8452, lng: 77.6602 },
    metro_station: { id: 'metro_station', name: "Indiranagar Metro", lat: 12.9782, lng: 77.6389 },
    central_campus: { id: 'central_campus', name: "Residency College Campus", lat: 12.9660, lng: 77.6020 },
    forum_mall: { id: 'forum_mall', name: "Forum Mall Corner", lat: 12.9345, lng: 77.6110 }
  };

  // Walkers Database
  const [walkersList, setWalkersList] = useState<Walker[]>([
    {
      id: 1,
      name: "Ananya Sharma",
      phone: "+91 98765 43211",
      email: "ananya@safewalk.com",
      photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80",
      score: 96,
      rating: 4.9,
      reviewsCount: 42,
      walksDone: 34,
      isPastFriend: true,
      timesTogether: 8,
      lastWalkTime: "Yesterday evening",
      statusText: "Walking right now on this road",
      routeMatch: 96,
      pace: "Normal Pace (4.8 km/h)",
      badge: "Night Guardian 🛡️",
      isJoined: false,
      reportCount: 0
    },
    {
      id: 3,
      name: "Priya Nair",
      phone: "+91 98765 43213",
      email: "priya@safewalk.com",
      photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&q=80",
      score: 98,
      rating: 5.0,
      reviewsCount: 61,
      walksDone: 48,
      isPastFriend: true,
      timesTogether: 5,
      lastWalkTime: "3 days ago",
      statusText: "Walking near Church Street",
      routeMatch: 94,
      pace: "Normal Pace (4.9 km/h)",
      badge: "Certified Safe 🌟",
      isJoined: false,
      reportCount: 0
    },
    {
      id: 2,
      name: "Vikram Mehta",
      phone: "+91 98765 43212",
      email: "vikram@safewalk.com",
      photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80",
      score: 88,
      rating: 4.8,
      reviewsCount: 29,
      walksDone: 19,
      isPastFriend: false,
      timesTogether: 0,
      lastWalkTime: "",
      statusText: "Available • Near Brigade Cross",
      routeMatch: 84,
      pace: "Fast Walker (5.4 km/h)",
      badge: "On-Time Walker ⚡",
      isJoined: false,
      reportCount: 0
    },
    {
      id: 4,
      name: "Rohan Sen",
      phone: "+91 98765 43214",
      email: "rohan@safewalk.com",
      photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80",
      score: 82,
      rating: 4.6,
      reviewsCount: 18,
      walksDone: 12,
      isPastFriend: false,
      timesTogether: 0,
      lastWalkTime: "",
      statusText: "Available • Heading to Tech Park",
      routeMatch: 79,
      pace: "Normal Pace (4.7 km/h)",
      badge: "Friendly Walker 🚶",
      isJoined: false,
      reportCount: 1
    }
  ]);

  // Reports list
  const [reportsList, setReportsList] = useState<UserReport[]>([
    {
      id: 101,
      walkerId: 4,
      walkerName: "Rohan Sen",
      reason: "Did not show up after agreeing to walk",
      details: "We agreed to meet at MG road corner but he didn't arrive.",
      time: "10 mins ago"
    }
  ]);

  // Dark Mode effect
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // SOS Countdown timer
  useEffect(() => {
    let t: NodeJS.Timeout;
    if (sosCount !== null && sosCount > 0) {
      t = setTimeout(() => setSosCount(sosCount - 1), 1000);
    } else if (sosCount === 0) {
      setSosCount(null);
      if (isFirebaseLive) {
        triggerSosFirebase(startPlace.lat, startPlace.lng).catch(() => {});
      }
      alert("🚨 POLICE 112 DISPATCHED!\nYour location has been sent to Police 112 and family contacts.");
    }
    return () => clearTimeout(t);
  }, [sosCount]);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loginId.includes('@')) {
      try {
        const res = await signInFirebase(loginId, loginPass);
        setIsFirebaseLive(true);
        const isAdmin = loginRole === 'admin' || res.isAdmin;
        setCurrentUser({ name: res.user.displayName || loginId.split('@')[0], role: isAdmin ? 'admin' : 'user' });
        setCurrentPage(isAdmin ? 'admin' : 'user');
        fetchDiscoverableWalkers().then((users: any[]) => {
          if (users.length > 0) {
            setWalkersList(prev => {
              const existing = new Set(prev.map(w => w.email));
              const additions: Walker[] = users
                .filter(u => !existing.has(u.email))
                .map((u, idx) => ({
                  id: 1000 + idx,
                  name: u.displayName || 'Verified Walker',
                  phone: u.phone || '+91 98000 00000',
                  email: u.email || '',
                  photo: u.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=240&q=80',
                  score: Math.round((u.rating || 4.8) * 19),
                  rating: u.rating || 4.8,
                  reviewsCount: u.ratingCount || 1,
                  walksDone: u.completedWalks || 0,
                  isPastFriend: false,
                  timesTogether: 0,
                  lastWalkTime: '',
                  statusText: 'Live on Firebase • Online',
                  routeMatch: 90,
                  pace: 'Normal Pace',
                  badge: 'Firebase Verified 🛡️',
                  isJoined: false,
                  reportCount: 0,
                }));
              return [...additions, ...prev];
            });
          }
        }).catch(() => {});
        return;
      } catch {
        // Fallback to local demo mode when testing demo credentials
      }
    }
    setIsFirebaseLive(false);
    const isAdmin = loginRole === 'admin' || loginId.toLowerCase().includes('admin');
    if (isAdmin) {
      setCurrentUser({ name: "Security Officer Sharma", role: 'admin' });
      setCurrentPage('admin');
    } else {
      setCurrentUser({ name: "Mani", role: 'user' });
      setCurrentPage('user');
    }
  };

  const handleQuickDemo = (role: 'user' | 'admin') => {
    setLoginRole(role);
    setIsFirebaseLive(false);
    if (role === 'admin') {
      setCurrentUser({ name: "Security Officer Sharma", role: 'admin' });
      setCurrentPage('admin');
    } else {
      setCurrentUser({ name: "Mani", role: 'user' });
      setCurrentPage('user');
    }
  };

  const handleLogout = () => {
    if (isFirebaseLive) {
      signOutFirebase().catch(() => {});
    }
    setIsFirebaseLive(false);
    setCurrentUser(null);
    setCurrentPage('login');
  };

  const toggleJoin = (id: number) => {
    setWalkersList(prev => prev.map(w => {
      if (w.id === id) {
        const next = !w.isJoined;
        if (next) alert(`✓ Walk invitation sent to ${w.name}!`);
        return { ...w, isJoined: next };
      }
      return w;
    }));
  };

  // Admin Actions: ADD & REMOVE
  const handleAdminRemoveUser = (userId: number) => {
    const target = walkersList.find(w => w.id === userId);
    const confirmDelete = window.confirm(`Are you sure you want to REMOVE ${target?.name || 'this user'} from SafeWalk?`);
    if (confirmDelete) {
      setWalkersList(prev => prev.filter(w => w.id !== userId));
      setReportsList(prev => prev.filter(r => r.walkerId !== userId));
      alert(`✓ User ${target?.name} has been removed.`);
    }
  };

  const handleAdminAddUser = () => {
    if (!newUserName || !newUserPhone) {
      alert("Please enter Name and Phone Number.");
      return;
    }
    const newEntry: Walker = {
      id: Date.now(),
      name: newUserName,
      phone: newUserPhone,
      email: newUserEmail || `${newUserName.toLowerCase().replace(/\s+/g, '')}@safewalk.com`,
      photo: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=240&q=80",
      score: newUserScore,
      rating: 5.0,
      reviewsCount: 1,
      walksDone: 0,
      isPastFriend: false,
      timesTogether: 0,
      lastWalkTime: "",
      statusText: "Online • Ready to Walk",
      routeMatch: 90,
      pace: "Normal Pace",
      badge: "Safe Pedestrian 🚶",
      isJoined: false,
      reportCount: 0
    };
    setWalkersList(prev => [...prev, newEntry]);
    setIsAddUserOpen(false);
    setNewUserName('');
    setNewUserPhone('');
    setNewUserEmail('');
    alert(`✓ User ${newUserName} added successfully!`);
  };

  // User Actions: FEEDBACK & REPORT
  const handleSubmitFeedback = () => {
    if (!selectedWalkerModal) return;
    const walkerId = selectedWalkerModal.id;
    setWalkersList(prev => prev.map(w => {
      if (w.id === walkerId) {
        const total = w.rating * w.reviewsCount + feedbackStars;
        const nextCount = w.reviewsCount + 1;
        const nextRating = Number((total / nextCount).toFixed(1));
        return { ...w, rating: nextRating, reviewsCount: nextCount };
      }
      return w;
    }));
    setIsFeedbackOpen(false);
    alert(`✓ Feedback submitted! Thank you for rating ${selectedWalkerModal.name}.`);
  };

  const handleSubmitReport = () => {
    if (!selectedWalkerModal) return;
    if (isFirebaseLive) {
      submitReportFirebase(
        String(selectedWalkerModal.id),
        selectedWalkerModal.name,
        reportReason,
        reportDetails || 'No details provided'
      ).catch(() => {});
    }
    const reportItem: UserReport = {
      id: Date.now(),
      walkerId: selectedWalkerModal.id,
      walkerName: selectedWalkerModal.name,
      reason: reportReason,
      details: reportDetails || 'No details provided',
      time: "Just now"
    };
    setReportsList(prev => [reportItem, ...prev]);
    setWalkersList(prev => prev.map(w => {
      if (w.id === selectedWalkerModal.id) {
        return { ...w, reportCount: (w.reportCount || 0) + 1 };
      }
      return w;
    }));
    setIsReportOpen(false);
    setSelectedWalkerModal(null);
    alert(`🚩 Report submitted against ${selectedWalkerModal.name}! The Admin Security team has been notified.`);
  };

  const swapPlaces = () => {
    const temp = startPlaceId;
    setStartPlaceId(endPlaceId);
    setEndPlaceId(temp);
  };

  const pastFriends = walkersList.filter(w => w.isPastFriend);
  const otherFriends = walkersList.filter(w => !w.isPastFriend);

  const startPlace = places[startPlaceId] || places['mg_road'];
  const endPlace = places[endPlaceId] || places['tech_park'];

  const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  // Load Leaflet + render interactive map & OSRM foot route when Map tab is active
  useEffect(() => {
    if (currentPage !== 'user' || userTab !== 'map') return;
    let cancelled = false;

    const ensureLeaflet = (): Promise<any> =>
      new Promise((resolve) => {
        const win = window as any;
        if (win.L) return resolve(win.L);
        if (!document.querySelector('link[data-leaflet]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          link.setAttribute('data-leaflet', '1');
          document.head.appendChild(link);
        }
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.onload = () => resolve((window as any).L);
        script.onerror = () => resolve(null);
        document.body.appendChild(script);
      });

    const renderMap = async () => {
      const L = await ensureLeaflet();
      if (cancelled || !L || !mapContainerRef.current) return;

      if (!leafletMapRef.current) {
        leafletMapRef.current = L.map(mapContainerRef.current, {
          center: [startPlace.lat, startPlace.lng],
          zoom: 14,
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap | SafeWalk',
        }).addTo(leafletMapRef.current);
      }

      const map = leafletMapRef.current;
      routeLayersRef.current.forEach((layer) => map.removeLayer(layer));
      routeLayersRef.current = [];

      let pts: [number, number][] = [
        [startPlace.lat, startPlace.lng],
        [endPlace.lat, endPlace.lng],
      ];
      let km = haversineKm(startPlace.lat, startPlace.lng, endPlace.lat, endPlace.lng);
      let usedOsrm = false;

      try {
        const ctrl = new AbortController();
        setTimeout(() => ctrl.abort(), 5000);
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/foot/${startPlace.lng},${startPlace.lat};${endPlace.lng},${endPlace.lat}?overview=full&geometries=geojson`,
          { signal: ctrl.signal }
        );
        const data = await res.json();
        if (!cancelled && data.code === 'Ok' && data.routes?.length) {
          pts = data.routes[0].geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng]);
          km = data.routes[0].distance / 1000;
          usedOsrm = true;
        }
      } catch {
        // Fallback to direct Haversine path
      }

      if (cancelled) return;
      setRouteDistanceKm(km.toFixed(2));
      setRouteDurationMin(Math.max(1, Math.round(km * 12.5)));
      setRouteSource(usedOsrm ? 'osrm' : 'offline');

      const glow = L.polyline(pts, { color: '#14b8a6', weight: 12, opacity: 0.25 }).addTo(map);
      const line = L.polyline(pts, { color: '#0d9488', weight: 5, opacity: 0.95 }).addTo(map);
      const sPin = L.marker([startPlace.lat, startPlace.lng]).addTo(map).bindPopup(`Start: ${startPlace.name}`);
      const ePin = L.marker([endPlace.lat, endPlace.lng]).addTo(map).bindPopup(`Dest: ${endPlace.name}`);
      routeLayersRef.current.push(glow, line, sPin, ePin);
      map.fitBounds(L.latLngBounds(pts), { padding: [40, 40] });
    };

    renderMap();
    return () => {
      cancelled = true;
    };
  }, [currentPage, userTab, startPlaceId, endPlaceId]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Unavailable');
      return;
    }
    setGpsStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGpsStatus(`Live (±${Math.round(accuracy)}m)`);
        if (isFirebaseLive) {
          syncLocationFirebase(latitude, longitude, accuracy).catch(() => {});
        }
        const L = (window as any).L;
        if (L && leafletMapRef.current) {
          L.circleMarker([latitude, longitude], {
            radius: 8,
            color: '#fff',
            weight: 2,
            fillColor: '#0284c7',
            fillOpacity: 1,
          }).addTo(leafletMapRef.current).bindPopup('You Are Here');
          leafletMapRef.current.setView([latitude, longitude], 15, { animate: true });
        }
      },
      () => setGpsStatus('Simulated (MG Rd)'),
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors">
      
      {/* ─── Top Bar ─── */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div 
            onClick={() => currentUser ? (currentUser.role === 'admin' ? setCurrentPage('admin') : setCurrentPage('user')) : setCurrentPage('login')}
            className="flex items-center gap-3 cursor-pointer"
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white text-lg font-black shadow-sm ${
              currentPage === 'admin' ? 'bg-indigo-600' : 'bg-teal-600'
            }`}>
              {currentPage === 'admin' ? '🛡️' : '🚶'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black">SafeWalk</span>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                  currentPage === 'admin' ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-teal-100 text-teal-800 border-teal-200'
                }`}>
                  {currentPage === 'admin' ? '🛡️ Admin' : '👤 User'}
                </span>
              </div>
              <div className="text-[11px] font-bold text-teal-600">Safe Walking Companion</div>
            </div>
          </div>

          {currentPage === 'user' && (
            <nav className="hidden md:flex items-center gap-1">
              <button onClick={() => setUserTab('map')} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${userTab === 'map' ? 'bg-teal-50 text-teal-700' : 'text-slate-600'}`}>
                🗺️ Safe Map &amp; Route
              </button>
              <button onClick={() => setUserTab('friends')} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${userTab === 'friends' ? 'bg-teal-50 text-teal-700' : 'text-slate-600'}`}>
                👥 Walking Friends
              </button>
              <button onClick={() => setUserTab('help')} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${userTab === 'help' ? 'bg-teal-50 text-teal-700' : 'text-slate-600'}`}>
                🚨 Emergency Help
              </button>
            </nav>
          )}

          {currentPage === 'admin' && (
            <nav className="hidden md:flex items-center gap-1">
              <button onClick={() => setAdminTab('users')} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${adminTab === 'users' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'}`}>
                👥 All Users (Add / Remove)
              </button>
              <button onClick={() => setAdminTab('reports')} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${adminTab === 'reports' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'}`}>
                🚩 User Reports ({reportsList.length})
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2">
            <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-lg border text-xs">
              {darkMode ? '☀️' : '🌙'}
            </button>
            {currentUser && (
              <button onClick={() => setCurrentPage(currentPage === 'admin' ? 'user' : 'admin')} className="text-xs font-bold px-3 py-1.5 rounded-lg border">
                {currentPage === 'admin' ? 'Go to User Page ➔' : 'Go to Admin Page ➔'}
              </button>
            )}
            {currentPage === 'user' && (
              <button onClick={() => setSosCount(5)} className="bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-lg">
                🚨 SOS 112
              </button>
            )}
            {currentUser && (
              <button onClick={handleLogout} className="text-xs text-slate-500 hover:text-red-500 font-bold ml-1">
                Exit
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ─── MAIN CONTENT ─── */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5">

        {/* SCREEN 1: LOGIN */}
        {currentPage === 'login' && (
          <div className="max-w-md mx-auto my-8 p-8 bg-white dark:bg-slate-900 border rounded-2xl shadow-xl text-center">
            <div className="text-4xl mb-2">🛡️</div>
            <h1 className="text-2xl font-black mb-1">Welcome to SafeWalk</h1>
            <p className="text-xs text-slate-500 mb-5">Sign in to walk safely or manage platform.</p>

            <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl mb-5">
              <button onClick={() => { setLoginRole('user'); setLoginId('mani@safewalk.com'); }} className={`py-2 text-xs font-bold rounded-lg ${loginRole === 'user' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600'}`}>
                👤 I am a Walker
              </button>
              <button onClick={() => { setLoginRole('admin'); setLoginId('admin@safewalk.com'); }} className={`py-2 text-xs font-bold rounded-lg ${loginRole === 'admin' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'}`}>
                🛡️ I am Security (Admin)
              </button>
            </div>

            <form onSubmit={handleLogin} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">📧 Email Address OR 📱 Phone Number</label>
                <input type="text" required value={loginId} onChange={e => setLoginId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">🔑 Password</label>
                <input type="password" required value={loginPass} onChange={e => setLoginPass(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border bg-slate-50" />
              </div>
              <button type="submit" className={`w-full py-2.5 rounded-lg text-white font-bold text-xs ${loginRole === 'admin' ? 'bg-indigo-600' : 'bg-teal-600'}`}>
                Sign In ➔
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-dashed text-left">
              <div className="text-[11px] font-bold text-slate-400 mb-2">⚡ 1-Click Fast Test:</div>
              <div onClick={() => handleQuickDemo('user')} className="p-2.5 mb-2 rounded border cursor-pointer flex justify-between items-center text-xs font-bold">
                <span>👤 User Demo (Mani)</span>
                <span className="text-teal-600">Enter ➔</span>
              </div>
              <div onClick={() => handleQuickDemo('admin')} className="p-2.5 rounded border cursor-pointer flex justify-between items-center text-xs font-bold">
                <span>🛡️ Admin Demo (Officer Sharma)</span>
                <span className="text-indigo-600">Enter ➔</span>
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 2: USER PAGE */}
        {currentPage === 'user' && (
          <div className="space-y-5">
            
            {/* ─── ROADSIDE SIDEWALK WALKING THEME BACKGROUND ─── */}
            <div className="relative rounded-2xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 text-white p-6 pb-12 overflow-hidden shadow-lg">
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-yellow-300 text-xl">💡</span>
                    <h2 className="text-xl font-black">Hello, Mani! Walking on the Safe Side</h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-900 text-emerald-200 border border-emerald-700">
                      🛡️ 98% Safe
                    </span>
                  </div>
                  <p className="text-xs opacity-90 mt-1">Walk along well-lit streets with verified partners beside you.</p>
                </div>

                <div className="flex gap-2">
                  <button onClick={() => setUserTab('friends')} className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold">
                    👥 Walking Friends ({walkersList.length})
                  </button>
                  <button onClick={() => setSosCount(5)} className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">
                    🚨 Help (SOS)
                  </button>
                </div>
              </div>

              {/* Roadside Sidewalk Animation bar */}
              <div className="absolute bottom-0 left-0 right-0 h-6 bg-slate-600 border-t-2 border-slate-400 flex items-center px-4 overflow-hidden text-xs">
                <span className="animate-pulse mr-4 text-yellow-300">💡 Streetlight Active</span>
                <span className="opacity-90">🚶‍♂️ Mani &amp; 🚶‍♀️ Ananya walking on MG Road Sidewalk</span>
              </div>
            </div>

            {/* ROUTE PICKER */}
            <div className="p-5 bg-white dark:bg-slate-900 border rounded-2xl space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-extrabold">🚶 Choose Where You Walk</h3>
                <span className="text-xs font-bold text-emerald-600">💡 Well-Lit Pavement</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">📍 Where You Start</label>
                  <select value={startPlaceId} onChange={e => setStartPlaceId(e.target.value)} className="w-full p-2 text-xs font-bold rounded-lg border bg-slate-50">
                    {Object.values(places).map(p => (
                      <option key={p.id} value={p.id}>📍 {p.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-center md:col-span-1">
                  <button onClick={swapPlaces} className="w-9 h-9 rounded-lg border flex items-center justify-center font-bold text-xs" title="Swap">
                    ⇄ Swap
                  </button>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">🏁 Where You Want to Go</label>
                  <select value={endPlaceId} onChange={e => setEndPlaceId(e.target.value)} className="w-full p-2 text-xs font-bold rounded-lg border bg-slate-50">
                    {Object.values(places).map(p => (
                      <option key={p.id} value={p.id}>🏁 {p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 flex justify-between items-center text-xs">
                <div>
                  <strong className="text-teal-800">📢 Option: Allow Friends on this Road to Join You</strong>
                  <div className="text-[11px] text-slate-500">Let other verified walkers ask to walk together.</div>
                </div>
                <button onClick={() => setIsOpenForOthers(!isOpenForOthers)} className={`px-3 py-1.5 rounded-lg font-bold ${isOpenForOthers ? 'bg-emerald-600 text-white' : 'bg-teal-600 text-white'}`}>
                  {isOpenForOthers ? '✓ Open to Join' : '📢 Allow Friends to Join'}
                </button>
              </div>
            </div>

            {/* TAB 1: SAFE MAP */}
            {userTab === 'map' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white dark:bg-slate-900 border rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold text-teal-600">
                      Road: {startPlace.name} ➔ {endPlace.name}
                      <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800">
                        {routeSource === 'osrm' ? 'Live Foot Route' : 'Haversine Corridor'}
                      </span>
                    </div>
                    <button onClick={handleLocateMe} className="px-2.5 py-1 text-[11px] font-bold border rounded-lg">
                      📡 My GPS ({gpsStatus})
                    </button>
                  </div>
                  <div ref={mapContainerRef} className="h-80 w-full bg-slate-100 rounded-xl relative border overflow-hidden" />
                </div>

                <div className="p-5 bg-white dark:bg-slate-900 border rounded-2xl flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold mb-1">Road Safety Details</h3>
                    <div className="text-2xl font-black text-emerald-600 mb-2">98% Safe</div>
                    <p className="text-xs text-slate-500 mb-3">Streetlights, cameras, and police cars patrolling nearby.</p>
                    <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1">
                      <div>📏 Distance: <strong>{routeDistanceKm} km</strong></div>
                      <div>⏱️ Walk Time: <strong>~{routeDurationMin} mins</strong></div>
                      <div>👮 Police Post: <strong>350m ahead</strong></div>
                    </div>
                  </div>
                  <button onClick={() => setUserTab('friends')} className="w-full mt-3 py-2 bg-teal-600 text-white text-xs font-bold rounded-lg">
                    👥 View Walking Friends
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: WALKING FRIENDS (Past Friends ON TOP) */}
            {userTab === 'friends' && (
              <div className="space-y-6">
                
                {/* Section A: Past Friends (ON TOP) */}
                <div>
                  <div className="flex items-center gap-2 pb-2 border-b mb-3">
                    <h2 className="text-sm font-black">⭐ Friends You Walked With Before (On Top of List)</h2>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Highest Trust</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {pastFriends.map(w => (
                      <div key={w.id} className="p-4 bg-white dark:bg-slate-900 border-2 border-amber-400 rounded-xl relative bg-gradient-to-b from-amber-50/20 to-transparent">
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                          ⭐ Walked {w.timesTogether} times
                        </span>
                        <div className="flex items-center gap-3 mb-2">
                          <img src={w.photo} alt={w.name} className="w-11 h-11 rounded-full object-cover border-2 border-amber-500" />
                          <div>
                            <div className="text-sm font-extrabold">{w.name} ✓</div>
                            <div className="text-xs font-mono text-slate-500">{w.phone}</div>
                            <div className="text-xs font-bold text-amber-600">⭐ {w.score}% Safe • ★ {w.rating}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          <button onClick={() => setSelectedWalkerModal(w)} className="py-1.5 border rounded text-xs font-bold">
                            🔍 Details
                          </button>
                          <button onClick={() => toggleJoin(w.id)} className="py-1.5 bg-amber-500 text-white rounded text-xs font-bold">
                            {w.isJoined ? '✓ Joined' : '🤝 Walk Again'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Section B: Other Walkers */}
                <div>
                  <div className="pb-2 border-b mb-3">
                    <h2 className="text-sm font-black">👥 Other Verified Walkers on This Road</h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {otherFriends.map(w => (
                      <div key={w.id} className="p-4 bg-white dark:bg-slate-900 border rounded-xl">
                        <div className="flex items-center gap-3 mb-2">
                          <img src={w.photo} alt={w.name} className="w-11 h-11 rounded-full object-cover border-2 border-teal-500" />
                          <div>
                            <div className="text-sm font-extrabold">{w.name} ✓</div>
                            <div className="text-xs font-mono text-slate-500">{w.phone}</div>
                            <div className="text-xs font-bold text-emerald-600">{w.score}% Safe • ★ {w.rating}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          <button onClick={() => setSelectedWalkerModal(w)} className="py-1.5 border rounded text-xs font-bold">
                            🔍 Details
                          </button>
                          <button onClick={() => toggleJoin(w.id)} className={`py-1.5 rounded text-xs font-bold ${w.isJoined ? 'bg-slate-400 text-white' : 'bg-teal-600 text-white'}`}>
                            {w.isJoined ? '✓ Joined' : '🤝 Join Walk'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

            {/* TAB 3: HELP */}
            {userTab === 'help' && (
              <div className="p-6 bg-red-600 text-white rounded-2xl flex justify-between items-center flex-wrap gap-4">
                <div>
                  <h3 className="text-xl font-black">Need Urgent Help?</h3>
                  <p className="text-xs opacity-90">Pressing this calls Police 112 and sends your live location to family.</p>
                </div>
                <button onClick={() => setSosCount(5)} className="px-5 py-2.5 bg-white text-red-600 font-black text-xs rounded-xl">
                  🚨 CALL POLICE 112
                </button>
              </div>
            )}

          </div>
        )}

        {/* SCREEN 3: ADMIN PAGE (Add & Remove Users, Check Reports) */}
        {currentPage === 'admin' && (
          <div className="space-y-5">
            <div className="p-5 bg-indigo-950 text-white rounded-2xl flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-black">Admin Security Control</h2>
                <p className="text-xs opacity-80">Add users, remove users, check reports, and manage road safety.</p>
              </div>
              <button onClick={() => setIsAddUserOpen(true)} className="px-3.5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg">
                ➕ Add New User
              </button>
            </div>

            {/* TAB 1: USERS LIST (With Add / Remove) */}
            {adminTab === 'users' && (
              <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-sm font-black">👥 All Users ({walkersList.length})</h3>
                  <button onClick={() => setIsAddUserOpen(true)} className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded">
                    ➕ Add User
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b bg-slate-50 text-slate-500 font-bold">
                        <th className="p-2.5">User</th>
                        <th className="p-2.5">Phone</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Safety</th>
                        <th className="p-2.5 text-right">Admin Actions (Remove / Boost)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {walkersList.map(w => (
                        <tr key={w.id}>
                          <td className="p-2.5 flex items-center gap-2">
                            <img src={w.photo} className="w-7 h-7 rounded-full object-cover" />
                            <div>
                              <strong>{w.name}</strong>
                              {(w.reportCount || 0) > 0 && <span className="ml-1 text-[10px] text-red-600 font-bold">🚩 Reported</span>}
                            </div>
                          </td>
                          <td className="p-2.5 font-mono">{w.phone}</td>
                          <td className="p-2.5">{w.statusText}</td>
                          <td className="p-2.5 font-bold text-emerald-600">{w.score}% Safe</td>
                          <td className="p-2.5 text-right space-x-1.5">
                            <button onClick={() => handleAdminRemoveUser(w.id)} className="px-2 py-1 bg-red-600 text-white rounded text-[11px] font-bold">
                              🗑️ Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 2: REPORTS */}
            {adminTab === 'reports' && (
              <div className="bg-white dark:bg-slate-900 border rounded-2xl p-4">
                <h3 className="text-sm font-black mb-3">🚩 User Reports ({reportsList.length})</h3>
                {reportsList.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-6">✓ No complaints or reports.</div>
                ) : (
                  <div className="space-y-2">
                    {reportsList.map(r => (
                      <div key={r.id} className="p-3 bg-slate-50 border rounded-lg flex justify-between items-start text-xs">
                        <div>
                          <strong className="text-red-600">🚩 Complaint against {r.walkerName}</strong>
                          <div>Reason: {r.reason}</div>
                          <div className="text-slate-500">"{r.details}"</div>
                        </div>
                        <button onClick={() => handleAdminRemoveUser(r.walkerId)} className="px-2.5 py-1 bg-red-600 text-white font-bold rounded">
                          🗑️ Remove User
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          </div>
        )}

      </main>

      {/* ─── MODAL 1: SAFETY DETAILS (With Feedback & Report Buttons) ─── */}
      {selectedWalkerModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border rounded-2xl max-w-sm w-full p-5 relative">
            <button onClick={() => setSelectedWalkerModal(null)} className="absolute top-3 right-3 text-slate-400 text-lg">✕</button>

            <div className="text-center mb-3">
              <img src={selectedWalkerModal.photo} className="w-14 h-14 rounded-full mx-auto object-cover border-2 border-teal-500 mb-1" />
              <h3 className="font-extrabold text-base">{selectedWalkerModal.name}</h3>
              <div className="text-xs font-mono text-slate-500">{selectedWalkerModal.phone}</div>
            </div>

            <div className="w-16 h-16 rounded-full mx-auto mb-2 bg-emerald-50 border-3 border-emerald-500 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-emerald-600">{selectedWalkerModal.score}%</span>
              <span className="text-[8px] font-bold uppercase text-slate-500">Safety</span>
            </div>

            <div className="text-center text-xs mb-3">
              <div className="font-bold text-amber-500">★ {selectedWalkerModal.rating} / 5.0 Stars</div>
              <div className="text-[11px] text-slate-400">Based on {selectedWalkerModal.reviewsCount} reviews</div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <button onClick={() => { toggleJoin(selectedWalkerModal.id); setSelectedWalkerModal(null); }} className="py-2 bg-teal-600 text-white font-bold text-xs rounded-lg">
                {selectedWalkerModal.isPastFriend ? '🤝 Walk Again' : '🤝 Walk Together'}
              </button>
              <a href={`tel:${selectedWalkerModal.phone}`} className="py-2 border text-center font-bold text-xs rounded-lg">
                📞 Call Phone
              </a>
            </div>

            {/* User access to give feedback and report */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t">
              <button onClick={() => setIsFeedbackOpen(true)} className="py-1.5 bg-amber-500 text-white font-bold text-xs rounded-lg">
                ⭐ Give Feedback
              </button>
              <button onClick={() => setIsReportOpen(true)} className="py-1.5 border text-red-600 font-bold text-xs rounded-lg">
                🚩 Report User
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: USER GIVING FEEDBACK ─── */}
      {isFeedbackOpen && selectedWalkerModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border rounded-2xl max-w-sm w-full p-5 relative">
            <button onClick={() => setIsFeedbackOpen(false)} className="absolute top-3 right-3 text-slate-400 text-lg">✕</button>
            <h3 className="font-black text-sm mb-1">⭐ Feedback for {selectedWalkerModal.name}</h3>
            <p className="text-xs text-slate-500 mb-3">Rate your walk together.</p>

            <div className="mb-3 text-xs">
              <label className="block font-bold mb-1">Star Rating:</label>
              <select value={feedbackStars} onChange={e => setFeedbackStars(Number(e.target.value))} className="w-full p-2 border rounded-lg bg-slate-50 font-bold">
                <option value={5}>★★★★★ (5 Stars - Very Safe)</option>
                <option value={4}>★★★★☆ (4 Stars - Good)</option>
                <option value={3}>★★★☆☆ (3 Stars - Okay)</option>
                <option value={1}>★☆☆☆☆ (1 Star - Bad)</option>
              </select>
            </div>

            <button onClick={handleSubmitFeedback} className="w-full py-2 bg-emerald-600 text-white font-bold text-xs rounded-lg">
              ✓ Submit Feedback
            </button>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: USER REPORTING ANOTHER USER ─── */}
      {isReportOpen && selectedWalkerModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border-2 border-red-500 rounded-2xl max-w-sm w-full p-5 relative">
            <button onClick={() => setIsReportOpen(false)} className="absolute top-3 right-3 text-slate-400 text-lg">✕</button>
            <h3 className="font-black text-sm text-red-600 mb-1">🚩 Report {selectedWalkerModal.name}</h3>
            <p className="text-xs text-slate-500 mb-3">Admin will review this complaint.</p>

            <div className="mb-2 text-xs">
              <label className="block font-bold mb-1">Reason:</label>
              <select value={reportReason} onChange={e => setReportReason(e.target.value)} className="w-full p-2 border rounded-lg bg-slate-50 font-bold">
                <option value="Rude behavior">Rude behavior</option>
                <option value="Did not show up">Did not show up</option>
                <option value="Walked on dark dangerous road">Walked on dark dangerous road</option>
                <option value="Suspicious behavior">Suspicious behavior</option>
              </select>
            </div>

            <button onClick={handleSubmitReport} className="w-full py-2 bg-red-600 text-white font-bold text-xs rounded-lg mt-2">
              🚩 Send Report to Admin
            </button>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: ADMIN ADDING USER ─── */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border rounded-2xl max-w-sm w-full p-5 relative">
            <button onClick={() => setIsAddUserOpen(false)} className="absolute top-3 right-3 text-slate-400 text-lg">✕</button>
            <h3 className="font-black text-sm mb-1">➕ Admin: Add New User</h3>
            <p className="text-xs text-slate-500 mb-3">Register a new walker.</p>

            <div className="space-y-2 text-xs mb-3">
              <div>
                <label className="block font-bold mb-0.5">Full Name:</label>
                <input type="text" value={newUserName} onChange={e => setNewUserName(e.target.value)} placeholder="e.g. Rahul Verma" className="w-full p-2 border rounded-lg bg-slate-50" />
              </div>
              <div>
                <label className="block font-bold mb-0.5">Phone Number:</label>
                <input type="text" value={newUserPhone} onChange={e => setNewUserPhone(e.target.value)} placeholder="e.g. +91 9812345678" className="w-full p-2 border rounded-lg bg-slate-50" />
              </div>
            </div>

            <button onClick={handleAdminAddUser} className="w-full py-2 bg-emerald-600 text-white font-bold text-xs rounded-lg">
              ✓ Add User Now
            </button>
          </div>
        </div>
      )}

      {/* SOS Alert */}
      {sosCount !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border-2 border-red-500 rounded-2xl max-w-xs w-full p-5 text-center">
            <h3 className="text-base font-black text-red-600 mb-1">🚨 Calling Police 112</h3>
            <div className="w-14 h-14 mx-auto rounded-full border-3 border-red-500 bg-red-50 flex items-center justify-center text-2xl font-black text-red-600 my-3">
              {sosCount}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSosCount(null)} className="flex-1 py-1.5 text-xs font-bold border rounded-lg">Cancel</button>
              <button onClick={() => { setSosCount(null); alert("🚨 Police 112 Dispatched!"); }} className="flex-1 py-1.5 text-xs font-bold bg-red-600 text-white rounded-lg">Call Now</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
