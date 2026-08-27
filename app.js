/**
 * OptiRoute Pro - Multi-Stop Route Optimizer & TSP Engine
 * Powered by Leaflet, OpenStreetMap Nominatim, and OSRM Trip API
 */

(function () {
  'use strict';

  // --- Constants & Config ---
  const MAX_STOPS = 20;
  const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
  const OSRM_BASE = 'https://router.project-osrm.org';
  const NOMINATIM_DEBOUNCE_MS = 400;

  // Demo Presets for instant testing — Philippine Locations
  const DEMO_PRESETS = {
    manila: {
      name: 'Metro Manila Circuit',
      stops: [
        { name: 'Rizal Park (Luneta), Manila', lat: 14.5829, lng: 120.9793 },
        { name: 'Intramuros, Manila', lat: 14.5897, lng: 120.9745 },
        { name: 'Mall of Asia, Pasay', lat: 14.5355, lng: 120.9834 },
        { name: 'Makati Central Business District', lat: 14.5547, lng: 121.0244 },
        { name: 'Bonifacio Global City, Taguig', lat: 14.5512, lng: 121.0509 },
        { name: 'SM North EDSA, Quezon City', lat: 14.6560, lng: 121.0293 }
      ]
    },
    cebu: {
      name: "Cebu City Tour",
      stops: [
        { name: "Magellan's Cross, Cebu City", lat: 10.2931, lng: 123.9018 },
        { name: 'Fort San Pedro, Cebu City', lat: 10.2908, lng: 123.9024 },
        { name: 'Basilica del Santo Niño, Cebu City', lat: 10.2933, lng: 123.9017 },
        { name: 'Tops Lookout, Busay, Cebu City', lat: 10.3228, lng: 123.9076 },
        { name: 'Taoist Temple, Beverly Hills, Cebu City', lat: 10.3289, lng: 123.9133 },
        { name: 'Temple of Leah, Cebu City', lat: 10.3299, lng: 123.9187 }
      ]
    },
    davao: {
      name: 'Davao Highlights',
      stops: [
        { name: "People's Park, Davao City", lat: 7.0697, lng: 125.6094 },
        { name: 'Crocodile Park, Davao City', lat: 7.0491, lng: 125.5888 },
        { name: 'Philippine Eagle Center, Calinan', lat: 7.1048, lng: 125.6411 },
        { name: 'Eden Nature Park, Toril, Davao', lat: 7.1326, lng: 125.4961 },
        { name: 'Samal Island Ferry Terminal', lat: 7.0827, lng: 125.7242 }
      ]
    },
    palawan: {
      name: 'Palawan Explorer',
      stops: [
        { name: 'Puerto Princesa City Hall', lat: 9.7392, lng: 118.7353 },
        { name: 'Honda Bay, Puerto Princesa', lat: 10.2361, lng: 118.7889 },
        { name: 'Iwahig River, Puerto Princesa', lat: 9.9097, lng: 118.6442 },
        { name: 'Underground River, Sabang', lat: 10.1833, lng: 118.9167 },
        { name: 'El Nido Town Center, Palawan', lat: 11.1826, lng: 119.4083 }
      ]
    }
  };

  // --- Application State ---
  const state = {
    locations: [], // Array of { id, name, lat, lng, isStart }
    tripMode: 'linear', // 'linear' | 'roundtrip'
    travelProfile: 'motorcycle', // 'motorcycle' | 'driving' | 'cycling' | 'walking'
    unit: 'km', // 'km' | 'mi'
    optimizedResult: null, // Last optimized route data
    activeLayer: 'googleStreets', // 'googleStreets' | 'googleHybrid' | 'googleTerrain' | 'dark' | 'osm'
    isOptimizing: false
  };

  // --- DOM Elements ---
  const el = {
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    sidebarCollapseBtn: document.getElementById('sidebarCollapseBtn'),
    sidebar: document.getElementById('sidebar'),
    mobileSidebarToggle: document.getElementById('mobileSidebarToggle'),
    floatingStopBadge: document.getElementById('floatingStopBadge'),
    locationCounter: document.getElementById('locationCounter'),
    travelProfileSelect: document.getElementById('travelProfileSelect'),
    vehicleIcon: document.getElementById('vehicleIcon'),
    unitToggleSelect: document.getElementById('unitToggleSelect'),
    optimizeRouteBtn: document.getElementById('optimizeRouteBtn'),
    floatingOptimizeBtn: document.getElementById('floatingOptimizeBtn'),
    addStopBtn: document.getElementById('addStopBtn'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    reverseOrderBtn: document.getElementById('reverseOrderBtn'),
    locationsList: document.getElementById('locationsList'),
    resultsSection: document.getElementById('resultsSection'),
    summaryDistance: document.getElementById('summaryDistance'),
    summaryDuration: document.getElementById('summaryDuration'),
    summaryStopsCount: document.getElementById('summaryStopsCount'),
    summarySavings: document.getElementById('summarySavings'),
    orderedSequenceList: document.getElementById('orderedSequenceList'),
    optimizationTimestamp: document.getElementById('optimizationTimestamp'),
    exportGoogleMapsBtn: document.getElementById('exportGoogleMapsBtn'),
    exportGpxBtn: document.getElementById('exportGpxBtn'),
    copyItineraryBtn: document.getElementById('copyItineraryBtn'),
    printRouteBtn: document.getElementById('printRouteBtn'),
    mapStatusText: document.getElementById('mapStatusText'),
    fitBoundsBtn: document.getElementById('fitBoundsBtn'),
    locateMeBtn: document.getElementById('locateMeBtn'),
    mapLayerToggleBtn: document.getElementById('mapLayerToggleBtn'),
    layerMenu: document.getElementById('layerMenu'),
    toastContainer: document.getElementById('toastContainer')
  };

  // --- Leaflet Objects ---
  let map;
  let tileLayers = {};
  let markersLayerGroup;
  let routeLayerGroup;

  // Search debounce timers
  const searchTimers = {};

  // ==========================================================================
  // Initialization
  // ==========================================================================
  function init() {
    initMap();
    initEventListeners();
    loadPreset('manila'); // Load Metro Manila preset so user immediately has rich interactive data
    showToast('Welcome to OptiRoute Pro! Powered for the Philippines. Click map or optimize now.', 'info');
  }

  // ==========================================================================
  // Map Setup & Layers
  // ==========================================================================
  function initMap() {
    // Center at default view
    map = L.map('map', {
      center: [12.8797, 121.7740], // Philippines geographic center
      zoom: 6,
      zoomControl: false
    });

    // Custom Zoom Control top-right
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Tile Layers (Google Maps, Dark Canvas & OSM)
    tileLayers = {
      googleStreets: L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
        attribution: '&copy; <a href="https://maps.google.com" target="_blank">Google Maps</a>',
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 21
      }),
      googleHybrid: L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: '&copy; <a href="https://maps.google.com" target="_blank">Google Maps</a>',
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 21
      }),
      googleTerrain: L.tileLayer('https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
        attribution: '&copy; <a href="https://maps.google.com" target="_blank">Google Maps</a>',
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 20
      }),
      dark: L.layerGroup([
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
          attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
          maxNativeZoom: 16,
          maxZoom: 20
        }),
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
          attribution: '',
          maxNativeZoom: 16,
          maxZoom: 20
        })
      ]),
      osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      })
    };

    // Default: Google Maps Standard
    tileLayers.googleStreets.addTo(map);
    state.currentActiveLayer = tileLayers.googleStreets;

    // Feature Layers
    markersLayerGroup = L.layerGroup().addTo(map);
    routeLayerGroup = L.layerGroup().addTo(map);

    // Map Click Listener to add/drop pins directly
    map.on('click', async (e) => {
      const { lat, lng } = e.latlng;
      if (state.locations.length >= MAX_STOPS) {
        showToast(`Maximum ${MAX_STOPS} locations reached!`, 'error');
        return;
      }

      setMapStatus('Resolving clicked address...');
      const address = await reverseGeocode(lat, lng);
      const isFirst = state.locations.length === 0;

      addLocation({
        name: address || `Dropped Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        lat: lat,
        lng: lng,
        isStart: isFirst
      });

      setMapStatus(`Added stop at ${address ? address.split(',')[0] : 'pinned location'}`);
    });
  }

  // ==========================================================================
  // Location State Management & UI Rendering
  // ==========================================================================
  function addLocation(data = {}) {
    if (state.locations.length >= MAX_STOPS) {
      showToast(`Maximum limit of ${MAX_STOPS} stops reached.`, 'error');
      return null;
    }

    const id = 'loc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const isStart = state.locations.length === 0 || !!data.isStart;

    const newLoc = {
      id: id,
      name: data.name || '',
      lat: typeof data.lat === 'number' ? data.lat : null,
      lng: typeof data.lng === 'number' ? data.lng : null,
      isStart: isStart
    };

    state.locations.push(newLoc);
    renderLocationsList();
    updateMapMarkers();
    updateCounterBadge();

    // Invalidate old optimization results
    clearOptimizedRoute();

    return newLoc;
  }

  function removeLocation(id) {
    state.locations = state.locations.filter(loc => loc.id !== id);
    // Ensure first element is marked start
    if (state.locations.length > 0) {
      state.locations.forEach((loc, idx) => {
        loc.isStart = (idx === 0);
      });
    }
    renderLocationsList();
    updateMapMarkers();
    updateCounterBadge();
    clearOptimizedRoute();
    showToast('Stop removed.', 'info');
  }

  function clearAllLocations() {
    if (state.locations.length === 0) return;
    state.locations = [];
    renderLocationsList();
    updateMapMarkers();
    clearOptimizedRoute();
    updateCounterBadge();
    setMapStatus('All locations cleared. Drop pins or select a demo to start.');
    showToast('All stops cleared.', 'info');
  }

  function reverseLocationsOrder() {
    if (state.locations.length < 2) return;
    state.locations.reverse();
    state.locations.forEach((loc, idx) => {
      loc.isStart = (idx === 0);
    });
    renderLocationsList();
    updateMapMarkers();
    clearOptimizedRoute();
    showToast('Stops order reversed.', 'info');
  }

  function updateCounterBadge() {
    const total = state.locations.length;
    el.locationCounter.textContent = `${total} / ${MAX_STOPS} Stops`;
    el.floatingStopBadge.textContent = total;

    if (total >= MAX_STOPS) {
      el.addStopBtn.disabled = true;
    } else {
      el.addStopBtn.disabled = false;
    }

    if (total >= 2) {
      el.optimizeRouteBtn.disabled = false;
      el.floatingOptimizeBtn.disabled = false;
    } else {
      el.optimizeRouteBtn.disabled = false; // keep clickable so it shows guide toast
    }
  }

  function renderLocationsList() {
    el.locationsList.innerHTML = '';

    if (state.locations.length === 0) {
      el.locationsList.innerHTML = `
        <div style="text-align: center; padding: 24px 12px; color: var(--text-dim);">
          <i class="fa-solid fa-map-location-dot" style="font-size: 2rem; margin-bottom: 8px; opacity: 0.5;"></i>
          <p style="font-size: 0.8rem;">No stops added yet.<br>Click on the map or pick a demo above!</p>
        </div>
      `;
      return;
    }

    state.locations.forEach((loc, index) => {
      const isStart = index === 0;
      const isEnd = !isStart && index === state.locations.length - 1 && state.tripMode === 'linear' && state.locations.length > 2;

      let badgeClass = 'badge-dest';
      let badgeLabel = index + 1;

      if (isStart) {
        badgeClass = 'badge-start';
        badgeLabel = '<i class="fa-solid fa-play" style="font-size: 0.65rem;"></i>';
      } else if (isEnd) {
        badgeClass = 'badge-end';
        badgeLabel = '<i class="fa-solid fa-flag-checkered" style="font-size: 0.65rem;"></i>';
      }

      const itemCard = document.createElement('div');
      itemCard.className = `location-item ${isStart ? 'is-start' : ''} ${isEnd ? 'is-end' : ''}`;
      itemCard.dataset.id = loc.id;
      itemCard.draggable = true;

      itemCard.innerHTML = `
        <div class="drag-handle" title="Drag to reorder"><i class="fa-solid fa-grip-vertical"></i></div>
        <div class="stop-badge ${badgeClass}">${badgeLabel}</div>
        <div class="input-wrapper">
          <input 
            type="text" 
            class="location-input" 
            placeholder="${isStart ? 'Starting Point (e.g. Warehouse, Home)' : 'Destination #' + (index + 1)}"
            value="${escapeHtml(loc.name)}"
            data-id="${loc.id}"
            autocomplete="off"
          />
          <span class="input-clear-btn" data-id="${loc.id}"><i class="fa-solid fa-xmark"></i></span>
          <div class="autocomplete-dropdown" id="dropdown_${loc.id}"></div>
        </div>
        <div class="item-actions">
          <button class="action-icon-btn locate-stop-btn" title="Focus on Map" data-id="${loc.id}">
            <i class="fa-solid fa-crosshairs"></i>
          </button>
          <button class="action-icon-btn delete-stop-btn" title="Remove stop" data-id="${loc.id}">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      `;

      // Drag and drop reordering events
      attachDragAndDrop(itemCard, index);

      // Search input typing listener
      const input = itemCard.querySelector('.location-input');
      const clearBtn = itemCard.querySelector('.input-clear-btn');
      const dropdown = itemCard.querySelector('.autocomplete-dropdown');

      input.addEventListener('input', (e) => {
        loc.name = e.target.value;
        handleAddressSearch(loc.id, e.target.value, dropdown);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          // Select first suggestion if open
          const firstItem = dropdown.querySelector('.autocomplete-item');
          if (firstItem) firstItem.click();
        }
      });

      clearBtn.addEventListener('click', () => {
        input.value = '';
        loc.name = '';
        loc.lat = null;
        loc.lng = null;
        dropdown.style.display = 'none';
        updateMapMarkers();
      });

      // Actions
      itemCard.querySelector('.locate-stop-btn').addEventListener('click', () => {
        if (loc.lat && loc.lng) {
          map.flyTo([loc.lat, loc.lng], 15, { duration: 1 });
        } else {
          showToast('Please search or set coordinates for this stop first.', 'info');
        }
      });

      itemCard.querySelector('.delete-stop-btn').addEventListener('click', () => {
        removeLocation(loc.id);
      });

      el.locationsList.appendChild(itemCard);
    });

    // Close autocomplete on click outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.input-wrapper')) {
        document.querySelectorAll('.autocomplete-dropdown').forEach(d => d.style.display = 'none');
      }
    });
  }

  // ==========================================================================
  // Drag and Drop Stop Reordering
  // ==========================================================================
  let draggedItemIndex = null;

  function attachDragAndDrop(element, index) {
    element.addEventListener('dragstart', (e) => {
      draggedItemIndex = index;
      e.dataTransfer.effectAllowed = 'move';
      element.style.opacity = '0.5';
    });

    element.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });

    element.addEventListener('drop', (e) => {
      e.preventDefault();
      if (draggedItemIndex !== null && draggedItemIndex !== index) {
        const itemToMove = state.locations.splice(draggedItemIndex, 1)[0];
        state.locations.splice(index, 0, itemToMove);
        // Recalculate start flags
        state.locations.forEach((loc, idx) => {
          loc.isStart = (idx === 0);
        });
        renderLocationsList();
        updateMapMarkers();
        clearOptimizedRoute();
      }
    });

    element.addEventListener('dragend', () => {
      element.style.opacity = '1';
      draggedItemIndex = null;
    });
  }

  // ==========================================================================
  // Nominatim Autocomplete & Geocoding
  // ==========================================================================
  function handleAddressSearch(locId, query, dropdownEl) {
    if (searchTimers[locId]) clearTimeout(searchTimers[locId]);

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      dropdownEl.style.display = 'none';
      return;
    }

    dropdownEl.innerHTML = `<div class="autocomplete-loading"><i class="fa-solid fa-spinner fa-spin"></i> Searching addresses...</div>`;
    dropdownEl.style.display = 'block';

    searchTimers[locId] = setTimeout(async () => {
      try {
        const url = `${NOMINATIM_BASE}/search?format=json&q=${encodeURIComponent(trimmed)}&limit=6&addressdetails=1`;
        const res = await fetch(url, {
          headers: {
            'Accept-Language': 'en-US,en;q=0.9'
          }
        });
        const results = await res.json();

        if (!results || results.length === 0) {
          dropdownEl.innerHTML = `<div class="autocomplete-loading">No addresses found</div>`;
          return;
        }

        dropdownEl.innerHTML = '';
        results.forEach((item) => {
          const opt = document.createElement('div');
          opt.className = 'autocomplete-item';
          opt.innerHTML = `
            <i class="fa-solid fa-location-dot"></i>
            <div>
              <div style="font-weight: 600;">${escapeHtml(item.display_name.split(',')[0])}</div>
              <div style="font-size: 0.68rem; color: var(--text-muted);">${escapeHtml(item.display_name)}</div>
            </div>
          `;
          opt.addEventListener('click', () => {
            const loc = state.locations.find(l => l.id === locId);
            if (loc) {
              loc.name = item.display_name;
              loc.lat = parseFloat(item.lat);
              loc.lng = parseFloat(item.lon);
              dropdownEl.style.display = 'none';
              renderLocationsList();
              updateMapMarkers();
              map.flyTo([loc.lat, loc.lng], 14, { duration: 1 });
            }
          });
          dropdownEl.appendChild(opt);
        });
      } catch (err) {
        console.warn('Geocoding error:', err);
        dropdownEl.innerHTML = `<div class="autocomplete-loading">Search unavailable</div>`;
      }
    }, NOMINATIM_DEBOUNCE_MS);
  }

  async function reverseGeocode(lat, lng) {
    try {
      const url = `${NOMINATIM_BASE}/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const res = await fetch(url);
      const data = await res.json();
      return data.display_name || null;
    } catch (err) {
      console.warn('Reverse geocode error:', err);
      return null;
    }
  }

  // ==========================================================================
  // Leaflet Map Markers & Display
  // ==========================================================================
  function updateMapMarkers() {
    markersLayerGroup.clearLayers();

    const validLocations = state.locations.filter(l => l.lat !== null && l.lng !== null);
    if (validLocations.length === 0) return;

    validLocations.forEach((loc, index) => {
      const isStart = index === 0;
      const isEnd = !isStart && index === validLocations.length - 1 && state.tripMode === 'linear' && validLocations.length > 2;

      let pinTypeClass = 'dest-pin';
      let badgeText = index + 1;

      if (isStart) {
        pinTypeClass = 'start-pin';
        badgeText = 'S';
      } else if (isEnd) {
        pinTypeClass = 'end-pin';
        badgeText = 'E';
      }

      // If an optimized route is already active, use the optimized sequence index
      if (state.optimizedResult && state.optimizedResult.waypointOrder) {
        const optOrderIndex = state.optimizedResult.waypointOrder.indexOf(index);
        if (optOrderIndex !== -1) {
          badgeText = optOrderIndex + 1;
        }
      }

      const iconHtml = `
        <div class="custom-pin-marker">
          ${isStart ? '<div class="marker-pulse-ring"></div>' : ''}
          <div class="marker-body ${pinTypeClass}">
            <span class="marker-number">${badgeText}</span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: iconHtml,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -32]
      });

      const marker = L.marker([loc.lat, loc.lng], {
        icon: customIcon,
        draggable: true
      });

      // Draggable marker support
      marker.on('dragend', async (e) => {
        const newPos = e.target.getLatLng();
        loc.lat = newPos.lat;
        loc.lng = newPos.lng;
        setMapStatus('Updating location from dragged marker...');
        const newAddr = await reverseGeocode(loc.lat, loc.lng);
        if (newAddr) {
          loc.name = newAddr;
        }
        renderLocationsList();
        clearOptimizedRoute();
        setMapStatus('Marker position updated.');
      });

      // Custom Popup
      const popupContent = `
        <div class="popup-stop-title">
          <i class="fa-solid fa-location-dot ${isStart ? 'text-emerald' : 'text-primary'}"></i>
          <span>Stop ${index + 1}: ${isStart ? 'Start Point' : (isEnd ? 'Final Destination' : 'Destination')}</span>
        </div>
        <div class="popup-stop-address">${escapeHtml(loc.name || `Lat: ${loc.lat.toFixed(4)}, Lng: ${loc.lng.toFixed(4)}`)}</div>
        <div class="popup-actions">
          <button class="popup-btn popup-delete" data-id="${loc.id}">Remove</button>
        </div>
      `;

      marker.bindPopup(popupContent);

      marker.on('popupopen', () => {
        const delBtn = document.querySelector(`.popup-delete[data-id="${loc.id}"]`);
        if (delBtn) {
          delBtn.addEventListener('click', () => {
            removeLocation(loc.id);
          });
        }
      });

      markersLayerGroup.addLayer(marker);
    });

    fitMapToBounds();
  }

  function fitMapToBounds() {
    const validLocations = state.locations.filter(l => l.lat !== null && l.lng !== null);
    if (validLocations.length === 0) return;

    const bounds = L.latLngBounds(validLocations.map(l => [l.lat, l.lng]));
    map.fitBounds(bounds, {
      padding: [60, 60],
      maxZoom: 15,
      animate: true
    });
  }

  // ==========================================================================
  // OSRM Trip API (TSP Route Optimizer)
  // ==========================================================================
  async function optimizeRoute() {
    const validLocations = state.locations.filter(l => l.lat !== null && l.lng !== null);

    if (validLocations.length < 2) {
      showToast('Please add at least 2 locations with valid addresses/pins to optimize.', 'info');
      return;
    }

    if (state.isOptimizing) return;
    setOptimizingState(true);
    setMapStatus('Solving Traveling Salesperson Problem (TSP) with OSRM...');

    try {
      // Build OSRM Coordinate string: lon,lat;lon,lat;...
      const coordsString = validLocations.map(loc => `${loc.lng},${loc.lat}`).join(';');
      const isRoundTrip = state.tripMode === 'roundtrip';

      // OSRM Trip API params:
      // roundtrip=true/false
      // source=first ensures starting point remains the fixed depot
      // destination=last ensures final destination if linear, or any if roundtrip
      const destinationParam = isRoundTrip ? 'any' : 'last';
      const url = `${OSRM_BASE}/trip/v1/${state.travelProfile}/${coordsString}?overview=full&geometries=geojson&steps=true&source=first&roundtrip=${isRoundTrip}&destination=${destinationParam}`;

      let tripData = null;

      try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.code === 'Ok' && data.trips && data.trips.length > 0) {
          tripData = {
            geometry: data.trips[0].geometry,
            distanceMeters: data.trips[0].distance,
            durationSeconds: data.trips[0].duration,
            waypoints: data.waypoints,
            legs: data.trips[0].legs
          };
        } else {
          console.warn('OSRM returned non-OK status, activating 2-opt client heuristic fallback:', data);
        }
      } catch (fetchErr) {
        console.warn('OSRM API request failed, falling back to internal TSP solver:', fetchErr);
      }

      // If OSRM server was busy / offline, run internal 2-Opt TSP solver
      if (!tripData) {
        tripData = solveLocalTSP(validLocations, isRoundTrip);
      }

      // Process and render results
      handleOptimizationSuccess(tripData, validLocations);
      showToast('Route optimized successfully!', 'success');
      setMapStatus(`Optimized ${validLocations.length} stops (${formatDistance(tripData.distanceMeters)}, ~${formatDuration(tripData.durationSeconds)})`);

    } catch (err) {
      console.error('Optimization error:', err);
      showToast('Failed to optimize route. Please check location connections.', 'error');
      setMapStatus('Optimization failed. Try adjusting stops.');
    } finally {
      setOptimizingState(false);
    }
  }

  function handleOptimizationSuccess(tripData, validLocations) {
    state.optimizedResult = tripData;

    // Draw the glowing route path on Leaflet
    routeLayerGroup.clearLayers();

    let mainColor = '#f59e0b';
    let glowColor = '#fbbf24';
    let dashArray = null;

    if (state.travelProfile === 'driving') {
      mainColor = '#6366f1';
      glowColor = '#818cf8';
    } else if (state.travelProfile === 'cycling') {
      mainColor = '#06b6d4';
      glowColor = '#67e8f9';
      dashArray = '8, 6';
    } else if (state.travelProfile === 'walking') {
      mainColor = '#10b981';
      glowColor = '#6ee7b7';
      dashArray = '6, 8';
    }

    // 1. Glowing background stroke
    const glowPolyline = L.geoJSON(tripData.geometry, {
      style: {
        color: glowColor,
        weight: 8,
        opacity: 0.35,
        lineCap: 'round',
        lineJoin: 'round'
      }
    });

    // 2. Main vibrant gradient-like polyline
    const mainPolyline = L.geoJSON(tripData.geometry, {
      style: {
        color: mainColor,
        weight: 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: dashArray
      }
    });

    routeLayerGroup.addLayer(glowPolyline);
    routeLayerGroup.addLayer(mainPolyline);

    // Zoom map smoothly to encompass entire optimized route
    map.fitBounds(mainPolyline.getBounds(), {
      padding: [60, 60],
      animate: true
    });

    // Determine re-ordered sequence
    let orderedLocations = [];
    if (tripData.waypoints && tripData.waypoints.length > 0) {
      // Sort waypoints by their `waypoint_index`
      const sortedWp = [...tripData.waypoints].sort((a, b) => a.waypoint_index - b.waypoint_index);
      orderedLocations = sortedWp.map(wp => validLocations[wp.original_index]);
    } else if (tripData.orderedIndices) {
      orderedLocations = tripData.orderedIndices.map(idx => validLocations[idx]);
    } else {
      orderedLocations = validLocations;
    }

    // Render stats & sequence
    renderResultsPanel(tripData, orderedLocations);
    updateMapMarkers(); // Refresh markers with new visiting order
  }

  function renderResultsPanel(tripData, orderedLocations) {
    el.resultsSection.style.display = 'flex';
    el.summaryDistance.textContent = formatDistance(tripData.distanceMeters);
    el.summaryDuration.textContent = formatDuration(tripData.durationSeconds);
    el.summaryStopsCount.textContent = `${orderedLocations.length} Stops`;
    el.optimizationTimestamp.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Render sequence list
    el.orderedSequenceList.innerHTML = '';
    orderedLocations.forEach((loc, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === orderedLocations.length - 1;

      let pillClass = '';
      if (isFirst) pillClass = 'is-start';
      else if (isLast && state.tripMode === 'linear') pillClass = 'is-end';

      const legInfo = (tripData.legs && tripData.legs[idx]) 
        ? `${formatDistance(tripData.legs[idx].distance)} • ${formatDuration(tripData.legs[idx].duration)}`
        : (isLast && state.tripMode === 'roundtrip' ? 'Back to Start' : 'Destination');

      const card = document.createElement('div');
      card.className = 'ordered-step-card';
      card.innerHTML = `
        <div class="step-info">
          <div class="step-num-pill ${pillClass}">${idx + 1}</div>
          <span class="step-name" title="${escapeHtml(loc.name)}">${escapeHtml(loc.name.split(',')[0])}</span>
        </div>
        <span class="step-leg-stat">${legInfo}</span>
      `;

      card.addEventListener('click', () => {
        map.flyTo([loc.lat, loc.lng], 15, { duration: 0.8 });
      });

      el.orderedSequenceList.appendChild(card);
    });

    // Auto-scroll sidebar to view results
    el.resultsSection.scrollIntoView({ behavior: 'smooth' });
  }

  function clearOptimizedRoute() {
    routeLayerGroup.clearLayers();
    el.resultsSection.style.display = 'none';
    state.optimizedResult = null;
  }

  // ==========================================================================
  // Fallback 2-Opt TSP Solver (Nearest Neighbor + 2-Opt Heuristic)
  // Ensures zero-failure offline / rate-limit resilience
  // ==========================================================================
  function solveLocalTSP(locations, isRoundTrip) {
    const N = locations.length;
    if (N === 0) return null;
    if (N === 1) return { orderedIndices: [0], distanceMeters: 0, durationSeconds: 0, geometry: { type: 'LineString', coordinates: [] } };

    // Distance matrix using Haversine
    const distMatrix = [];
    for (let i = 0; i < N; i++) {
      distMatrix[i] = [];
      for (let j = 0; j < N; j++) {
        distMatrix[i][j] = haversineDistance(locations[i].lat, locations[i].lng, locations[j].lat, locations[j].lng);
      }
    }

    // Nearest Neighbor Heuristic starting at index 0 (Start Point)
    const visited = new Array(N).fill(false);
    const tour = [0];
    visited[0] = true;

    for (let step = 1; step < N; step++) {
      const last = tour[tour.length - 1];
      let bestNext = -1;
      let bestDist = Infinity;
      for (let cand = 1; cand < N; cand++) {
        if (!visited[cand] && distMatrix[last][cand] < bestDist) {
          bestDist = distMatrix[last][cand];
          bestNext = cand;
        }
      }
      if (bestNext !== -1) {
        visited[bestNext] = true;
        tour.push(bestNext);
      }
    }

    // 2-Opt Local Search Optimization
    let improved = true;
    let iterations = 0;
    while (improved && iterations < 100) {
      improved = false;
      iterations++;
      for (let i = 1; i < N - 1; i++) {
        for (let k = i + 1; k < N; k++) {
          const delta = (
            distMatrix[tour[i - 1]][tour[k]] +
            distMatrix[tour[i]][tour[(k + 1) % N]]
          ) - (
            distMatrix[tour[i - 1]][tour[i]] +
            distMatrix[tour[k]][tour[(k + 1) % N]]
          );

          if (delta < -0.001) {
            // Reverse sub-array from i to k
            let left = i;
            let right = k;
            while (left < right) {
              const temp = tour[left];
              tour[left] = tour[right];
              tour[right] = temp;
              left++;
              right--;
            }
            improved = true;
          }
        }
      }
    }

    // Build straight line geometry coordinates [lon, lat]
    const coords = tour.map(idx => [locations[idx].lng, locations[idx].lat]);
    if (isRoundTrip) {
      coords.push([locations[tour[0]].lng, locations[tour[0]].lat]);
    }

    let totalDist = 0;
    for (let i = 0; i < tour.length - 1; i++) {
      totalDist += distMatrix[tour[i]][tour[i + 1]];
    }
    if (isRoundTrip) {
      totalDist += distMatrix[tour[tour.length - 1]][tour[0]];
    }

    // Estimated average speed in km/h based on vehicle mode
    let avgSpeedKmh = 45;
    if (state.travelProfile === 'motorcycle') avgSpeedKmh = 40;
    else if (state.travelProfile === 'cycling') avgSpeedKmh = 15;
    else if (state.travelProfile === 'walking') avgSpeedKmh = 5;

    const estDurationSec = Math.round((totalDist / 1000) / avgSpeedKmh * 3600);

    return {
      geometry: {
        type: 'LineString',
        coordinates: coords
      },
      orderedIndices: tour,
      distanceMeters: totalDist,
      durationSeconds: estDurationSec
    };
  }

  function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // ==========================================================================
  // Export & Sharing Functions
  // ==========================================================================
  function exportToGoogleMaps() {
    const validLocations = state.locations.filter(l => l.lat !== null && l.lng !== null);
    if (validLocations.length < 2) {
      showToast('Add at least 2 locations to export.', 'info');
      return;
    }

    let orderedList = validLocations;
    if (state.optimizedResult && state.optimizedResult.orderedIndices) {
      orderedList = state.optimizedResult.orderedIndices.map(idx => validLocations[idx]);
    } else if (state.optimizedResult && state.optimizedResult.waypoints) {
      const sortedWp = [...state.optimizedResult.waypoints].sort((a, b) => a.waypoint_index - b.waypoint_index);
      orderedList = sortedWp.map(wp => validLocations[wp.original_index]);
    }

    const origin = `${orderedList[0].lat},${orderedList[0].lng}`;
    let destination = '';
    let waypoints = '';

    if (state.tripMode === 'roundtrip') {
      destination = origin;
      waypoints = orderedList.slice(1).map(l => `${l.lat},${l.lng}`).join('|');
    } else {
      destination = `${orderedList[orderedList.length - 1].lat},${orderedList[orderedList.length - 1].lng}`;
      waypoints = orderedList.slice(1, -1).map(l => `${l.lat},${l.lng}`).join('|');
    }

    let travelmode = 'driving';
    if (state.travelProfile === 'motorcycle') {
      travelmode = 'two_wheeler';
    } else if (state.travelProfile === 'cycling') {
      travelmode = 'bicycling';
    } else if (state.travelProfile === 'walking') {
      travelmode = 'walking';
    }

    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${waypoints ? '&waypoints=' + encodeURIComponent(waypoints) : ''}&travelmode=${travelmode}`;

    window.open(gmapsUrl, '_blank');
  }

  function exportGpxFile() {
    if (!state.optimizedResult || !state.optimizedResult.geometry) {
      showToast('Optimize the route first before exporting GPX.', 'info');
      return;
    }

    const coords = state.optimizedResult.geometry.coordinates;
    let gpx = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    gpx += `<gpx version="1.1" creator="OptiRoute Pro" xmlns="http://www.topografix.com/GPX/1/1">\n`;
    gpx += `  <metadata>\n    <name>Optimized TSP Route</name>\n    <time>${new Date().toISOString()}</time>\n  </metadata>\n`;
    gpx += `  <trk>\n    <name>OptiRoute Pro Track</name>\n    <trkseg>\n`;

    coords.forEach(([lon, lat]) => {
      gpx += `      <trkpt lat="${lat}" lon="${lon}"></trkpt>\n`;
    });

    gpx += `    </trkseg>\n  </trk>\n</gpx>`;

    const blob = new Blob([gpx], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `optiroute_${Date.now()}.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('GPX route file downloaded.', 'success');
  }

  function copyItineraryToClipboard() {
    if (!state.optimizedResult) {
      showToast('Optimize the route first to copy itinerary.', 'info');
      return;
    }

    let text = `🚚 OptiRoute Pro - Optimized Itinerary\n`;
    text += `Total Distance: ${el.summaryDistance.textContent}\n`;
    text += `Est. Duration: ${el.summaryDuration.textContent}\n`;
    text += `Trip Mode: ${state.tripMode === 'roundtrip' ? 'Round Trip Loop' : 'Sequential One-Way'}\n\n`;
    text += `--- Stops Manifest ---\n`;

    const cards = el.orderedSequenceList.querySelectorAll('.ordered-step-card');
    cards.forEach((card, i) => {
      const name = card.querySelector('.step-name').textContent;
      const leg = card.querySelector('.step-leg-stat').textContent;
      text += `${i + 1}. ${name} (${leg})\n`;
    });

    navigator.clipboard.writeText(text).then(() => {
      showToast('Itinerary copied to clipboard!', 'success');
    }).catch(() => {
      showToast('Unable to access clipboard.', 'error');
    });
  }

  // ==========================================================================
  // Preset Loader
  // ==========================================================================
  function loadPreset(key) {
    const preset = DEMO_PRESETS[key];
    if (!preset) return;

    state.locations = preset.stops.map((s, idx) => ({
      id: 'loc_' + Date.now() + '_' + idx,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      isStart: idx === 0
    }));

    renderLocationsList();
    updateMapMarkers();
    updateCounterBadge();
    clearOptimizedRoute();

    setMapStatus(`Loaded ${preset.name} demo with ${preset.stops.length} stops.`);
    showToast(`Loaded ${preset.name} demo. Click "Optimize Route" to test!`, 'info');
  }

  // ==========================================================================
  // UI Helpers & Formatters
  // ==========================================================================
  function formatDistance(meters) {
    if (!meters || meters === 0) return '0 km';
    if (state.unit === 'mi') {
      const miles = (meters * 0.000621371).toFixed(1);
      return `${miles} mi`;
    }
    const km = (meters / 1000).toFixed(1);
    return `${km} km`;
  }

  function formatDuration(seconds) {
    if (!seconds || seconds === 0) return '0 min';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.round((seconds % 3600) / 60);

    if (hrs > 0) {
      return `${hrs} hr ${mins} min`;
    }
    return `${mins} min`;
  }

  function setOptimizingState(isOptimizing) {
    state.isOptimizing = isOptimizing;
    el.optimizeRouteBtn.disabled = isOptimizing;
    el.floatingOptimizeBtn.disabled = isOptimizing;

    if (isOptimizing) {
      el.optimizeRouteBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Optimizing...</span>`;
      el.floatingOptimizeBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Optimizing...</span>`;
    } else {
      el.optimizeRouteBtn.innerHTML = `<i class="fa-solid fa-bolt"></i> <span>Optimize Route</span>`;
      el.floatingOptimizeBtn.innerHTML = `<i class="fa-solid fa-bolt"></i> <span>Optimize</span>`;
    }
  }

  function setMapStatus(text) {
    el.mapStatusText.textContent = text;
  }

  function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'fa-info-circle';
    if (type === 'success') icon = 'fa-circle-check';
    if (type === 'error') icon = 'fa-triangle-exclamation';

    toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${escapeHtml(msg)}</span>`;
    el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ==========================================================================
  // Event Listeners
  // ==========================================================================
  function initEventListeners() {
    // Theme Toggle
    el.themeToggleBtn.addEventListener('click', () => {
      const isDark = document.body.classList.toggle('theme-dark');
      document.body.classList.toggle('theme-light', !isDark);
      el.themeToggleBtn.innerHTML = isDark ? '<i class="fa-solid fa-moon"></i>' : '<i class="fa-solid fa-sun"></i>';
      
      // Auto-switch map style to match theme
      if (isDark) {
        setMapLayer('dark');
      } else {
        setMapLayer('light');
      }
    });

    // Mobile Sidebar Drawer
    el.mobileSidebarToggle.addEventListener('click', () => {
      el.sidebar.classList.toggle('open');
    });

    el.sidebarCollapseBtn.addEventListener('click', () => {
      el.sidebar.classList.remove('open');
    });

    // Preset Chips
    document.querySelectorAll('.chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const presetKey = btn.dataset.preset;
        loadPreset(presetKey);
      });
    });

    // Trip Mode Radio Toggle
    document.querySelectorAll('input[name="tripMode"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        state.tripMode = e.target.value;
        renderLocationsList();
        if (state.locations.length >= 2) {
          optimizeRoute();
        }
      });
    });

    // Travel Profile Selector
    el.travelProfileSelect.addEventListener('change', (e) => {
      state.travelProfile = e.target.value;
      if (el.vehicleIcon) {
        const iconMap = {
          motorcycle: 'fa-motorcycle',
          driving: 'fa-car',
          cycling: 'fa-bicycle',
          walking: 'fa-person-walking'
        };
        el.vehicleIcon.className = `fa-solid ${iconMap[state.travelProfile] || 'fa-motorcycle'}`;
      }
      if (state.locations.length >= 2) {
        optimizeRoute();
      }
    });

    // Unit Selector
    el.unitToggleSelect.addEventListener('change', (e) => {
      state.unit = e.target.value;
      if (state.optimizedResult) {
        el.summaryDistance.textContent = formatDistance(state.optimizedResult.distanceMeters);
      }
    });

    // Action Buttons
    el.optimizeRouteBtn.addEventListener('click', optimizeRoute);
    el.floatingOptimizeBtn.addEventListener('click', () => {
      optimizeRoute();
      el.sidebar.classList.add('open');
    });

    el.addStopBtn.addEventListener('click', () => {
      addLocation({ name: '' });
      // Scroll to newly added input and focus it
      setTimeout(() => {
        const inputs = el.locationsList.querySelectorAll('.location-input');
        if (inputs.length > 0) {
          inputs[inputs.length - 1].focus();
        }
      }, 50);
    });

    el.clearAllBtn.addEventListener('click', clearAllLocations);
    el.reverseOrderBtn.addEventListener('click', reverseLocationsOrder);

    // Map Floating Quick Tools
    el.fitBoundsBtn.addEventListener('click', fitMapToBounds);

    el.locateMeBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showToast('Geolocation is not supported by your browser.', 'error');
        return;
      }
      setMapStatus('Locating your position...');
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          const address = await reverseGeocode(latitude, longitude);

          if (state.locations.length > 0) {
            state.locations[0].lat = latitude;
            state.locations[0].lng = longitude;
            state.locations[0].name = address || 'Current Location (Start)';
          } else {
            addLocation({
              name: address || 'Current Location (Start)',
              lat: latitude,
              lng: longitude,
              isStart: true
            });
          }
          renderLocationsList();
          updateMapMarkers();
          map.flyTo([latitude, longitude], 15, { duration: 1 });
          showToast('Current position set as Starting Point!', 'success');
        },
        (err) => {
          console.warn('Geolocation error:', err);
          showToast('Could not fetch location. Permission denied.', 'error');
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });

    // Map Layer Switcher
    el.mapLayerToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.layerMenu.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.layer-dropdown-container')) {
        el.layerMenu.classList.remove('show');
      }
    });

    document.querySelectorAll('.layer-option').forEach(btn => {
      btn.addEventListener('click', () => {
        const layerKey = btn.dataset.layer;
        setMapLayer(layerKey);
        document.querySelectorAll('.layer-option').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        el.layerMenu.classList.remove('show');
      });
    });

    // Export Buttons
    el.exportGoogleMapsBtn.addEventListener('click', exportToGoogleMaps);
    el.exportGpxBtn.addEventListener('click', exportGpxFile);
    el.copyItineraryBtn.addEventListener('click', copyItineraryToClipboard);
    el.printRouteBtn.addEventListener('click', () => window.print());
  }

  function setMapLayer(layerKey) {
    if (state.currentActiveLayer) {
      map.removeLayer(state.currentActiveLayer);
    }

    if (tileLayers[layerKey]) {
      state.currentActiveLayer = tileLayers[layerKey];
      state.activeLayer = layerKey;
    } else {
      state.currentActiveLayer = tileLayers.googleStreets;
      state.activeLayer = 'googleStreets';
    }

    state.currentActiveLayer.addTo(map);

    // Sync layer switcher UI buttons
    document.querySelectorAll('.layer-option').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layer === state.activeLayer);
    });
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
