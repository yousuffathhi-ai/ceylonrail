import React, { useState, useEffect } from 'react';
import {
  CloudSun,
  CloudRain,
  CloudFog,
  Sun,
  Cloud,
  Wind,
  Droplets,
  Mountain,
  Navigation,
  RefreshCw,
  MapPin,
  Compass,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  RAILWAY_HUBS,
  RailwayWeatherStation,
  LiveWeatherData,
  fetchLiveWeather,
  calculateDistanceKm,
} from '../../utils/weather';
import { STATIONS } from '../../data/timetableData';

interface NearestStationWeatherWidgetProps {
  className?: string;
  onStationSelect?: (stationName: string) => void;
}

export const NearestStationWeatherWidget: React.FC<NearestStationWeatherWidgetProps> = ({
  className = '',
  onStationSelect,
}) => {
  const [selectedStation, setSelectedStation] = useState<RailwayWeatherStation>(RAILWAY_HUBS[0]);
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [distanceToUser, setDistanceToUser] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Fetch weather for the currently selected station
  const loadWeather = async (station: RailwayWeatherStation, isGps = false) => {
    setLoading(true);
    try {
      const data = await fetchLiveWeather(
        station.latitude,
        station.longitude,
        station.name,
        station.isHighland,
        station.elevation_m,
        isGps ? 'gps' : 'station'
      );
      setWeather(data);
    } catch (err) {
      console.error('Failed to load station weather:', err);
    } finally {
      setLoading(false);
    }
  };

  // Find nearest railway station given coordinates
  const findAndSetNearestStation = (lat: number, lon: number) => {
    let nearest = RAILWAY_HUBS[0];
    let minDistance = Infinity;

    for (const hub of RAILWAY_HUBS) {
      const dist = calculateDistanceKm(lat, lon, hub.latitude, hub.longitude);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = hub;
      }
    }

    setSelectedStation(nearest);
    setDistanceToUser(Math.round(minDistance * 10) / 10);
    setUserLocation({ lat, lon });
    setLocationError(null);
    loadWeather(nearest, true);
    if (onStationSelect) onStationSelect(nearest.name);
  };

  // Request user GPS location
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        findAndSetNearestStation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setIsLocating(false);
        if (err.code === 1) {
          setLocationError('Location access was denied. Selected default hub.');
        } else {
          setLocationError('Could not determine GPS position.');
        }
      },
      { timeout: 8000, enableHighAccuracy: false }
    );
  };

  // Initial load
  useEffect(() => {
    loadWeather(selectedStation);

    // Attempt subtle background location check if already permitted
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((res) => {
        if (res.state === 'granted') {
          navigator.geolocation.getCurrentPosition(
            (pos) => findAndSetNearestStation(pos.coords.latitude, pos.coords.longitude),
            () => {}
          );
        }
      }).catch(() => {});
    }
  }, []);

  const getWeatherIcon = (condition: string, weatherCode: number) => {
    if (weatherCode >= 51 && weatherCode <= 67) {
      return <CloudRain className="w-8 h-8 text-[#4F84B8]" />;
    }
    if (weatherCode >= 71 && weatherCode <= 82) {
      return <CloudRain className="w-8 h-8 text-[#3A6B9B]" />;
    }
    if (weatherCode === 45 || weatherCode === 48 || condition.toLowerCase().includes('mist') || condition.toLowerCase().includes('fog')) {
      return <CloudFog className="w-8 h-8 text-[#7E8B9B]" />;
    }
    if (weatherCode === 1 || weatherCode === 2 || weatherCode === 3) {
      return <CloudSun className="w-8 h-8 text-[#D4A359]" />;
    }
    if (weatherCode === 0) {
      return <Sun className="w-8 h-8 text-[#E5A93C]" />;
    }
    return <Cloud className="w-8 h-8 text-[#6B7D74]" />;
  };

  return (
    <section className={`bg-[#FAF7F2] rounded-2xl p-4 sm:p-5 border border-[#DFD5C2] shadow-sm space-y-3.5 text-[#1F2923] ${className}`}>
      {/* Widget Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[#E8E1D3]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#173024] text-[#D4A359] flex items-center justify-center shrink-0 shadow-2xs">
            <CloudSun className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-serif font-bold text-[#173024] flex items-center gap-1.5">
              <span>Nearest Station Live Weather</span>
            </h2>
            <p className="text-[11px] text-[#7A7468]">
              Free Public Weather API (Open-Meteo)
            </p>
          </div>
        </div>

        {/* GPS Location Button */}
        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={isLocating}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#173024] hover:bg-[#234534] text-[#D4A359] text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-60"
          title="Detect nearest railway station using your device GPS"
        >
          <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
          <span className="hidden xs:inline">{isLocating ? 'Locating...' : 'Nearest Station'}</span>
        </button>
      </div>

      {/* Station Selector & Nearest Distance Notice */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-[#F2ECE0] p-2.5 rounded-xl border border-[#D5CAA4]">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <MapPin className="w-4 h-4 text-[#C88A35] shrink-0" />
          <div className="flex-1 min-w-0">
            <label className="text-[10px] uppercase font-bold text-[#6E685D] block">
              Active Weather Station
            </label>
            <select
              value={selectedStation.id}
              onChange={(e) => {
                const hub = RAILWAY_HUBS.find((h) => h.id === e.target.value);
                if (hub) {
                  setSelectedStation(hub);
                  setDistanceToUser(null);
                  loadWeather(hub);
                  if (onStationSelect) onStationSelect(hub.name);
                }
              }}
              className="w-full bg-transparent font-serif font-bold text-xs sm:text-sm text-[#173024] outline-none cursor-pointer truncate"
            >
              {RAILWAY_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id} className="bg-[#FAF7F2] font-sans font-medium text-xs">
                  {hub.name} {hub.elevation_m ? `(${hub.elevation_m}m)` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Distance or elevation badge */}
        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          {distanceToUser !== null ? (
            <span className="inline-flex items-center gap-1 bg-[#173024] text-[#9FE8BC] text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border border-[#2D503E]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {distanceToUser} km away
            </span>
          ) : (
            selectedStation.elevation_m && (
              <span className="inline-flex items-center gap-1 bg-[#E0D8C8] text-[#554F44] text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border border-[#D0C6B2]">
                <Mountain className="w-3 h-3 text-[#5B7B6E]" />
                {selectedStation.elevation_m}m
              </span>
            )
          )}
        </div>
      </div>

      {locationError && (
        <div className="text-[11px] text-amber-800 bg-[#FFFBEB] p-2 rounded-lg border border-amber-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          <span>{locationError}</span>
        </div>
      )}

      {/* Live Weather Metrics Card */}
      {loading ? (
        <div className="bg-[#EAE4D7] rounded-xl p-4 border border-[#D5CCB8] animate-pulse flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#D4CAB6]" />
            <div className="space-y-1.5">
              <div className="w-28 h-3.5 bg-[#D4CAB6] rounded" />
              <div className="w-20 h-2.5 bg-[#D4CAB6] rounded" />
            </div>
          </div>
          <div className="w-14 h-8 bg-[#D4CAB6] rounded" />
        </div>
      ) : weather ? (
        <div className="bg-[#173024] text-[#F4F0EA] rounded-xl p-4 border border-[#2B4E3B] shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#102219] border border-[#2D4E3D] flex items-center justify-center shrink-0 shadow-2xs">
                {getWeatherIcon(weather.condition, weather.weatherCode)}
              </div>
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F4F0EA] tracking-tight">
                  {weather.temperature_c}°C
                </div>
                <div className="text-xs text-[#CBD8D1] font-medium flex items-center gap-1.5">
                  <span className="font-semibold text-[#D4A359]">{weather.condition}</span>
                  <span>•</span>
                  <span>Feels {weather.feelsLike_c}°C</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => loadWeather(selectedStation)}
              className="p-2 rounded-lg bg-[#102219] hover:bg-[#1C372A] text-[#A7C2B3] hover:text-white transition-all cursor-pointer border border-[#2D4E3D]"
              title="Refresh live weather"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Weather Details Grid: Humidity, Wind, Elevation */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#264535] text-xs">
            <div className="flex items-center gap-1.5 text-[#C5D7CE]">
              <Droplets className="w-3.5 h-3.5 text-[#9FE8BC]" />
              <div>
                <span className="text-[10px] text-[#8EA599] block">Humidity</span>
                <span className="font-mono font-bold text-white">{weather.humidity_pct}%</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[#C5D7CE]">
              <Wind className="w-3.5 h-3.5 text-[#9FE8BC]" />
              <div>
                <span className="text-[10px] text-[#8EA599] block">Wind</span>
                <span className="font-mono font-bold text-white">{weather.windSpeed_kmh} km/h</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[#C5D7CE]">
              <Mountain className="w-3.5 h-3.5 text-[#D4A359]" />
              <div>
                <span className="text-[10px] text-[#8EA599] block">Elevation</span>
                <span className="font-mono font-bold text-[#D4A359]">
                  {selectedStation.elevation_m || 5} m
                </span>
              </div>
            </div>
          </div>

          {/* SLR Commuter Weather Advisory */}
          <div className="bg-[#102219] p-2.5 rounded-lg border border-[#254534] text-[11px] text-[#D8E6DE] flex items-start gap-2">
            <Compass className="w-3.5 h-3.5 text-[#D4A359] shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong className="text-[#FFE2A4]">Passenger Advisory: </strong>
              {weather.advisory}
            </p>
          </div>
        </div>
      ) : null}

      {/* Quick Switch Station Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 text-xs">
        <span className="text-[11px] text-[#7A7468] shrink-0 font-medium">Quick Hubs:</span>
        {RAILWAY_HUBS.map((hub) => {
          const isSelected = selectedStation.id === hub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => {
                setSelectedStation(hub);
                setDistanceToUser(null);
                loadWeather(hub);
                if (onStationSelect) onStationSelect(hub.name);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 border cursor-pointer ${
                isSelected
                  ? 'bg-[#173024] text-[#D4A359] border-[#173024] font-bold shadow-2xs'
                  : 'bg-[#EDE7DA] text-[#4A463F] border-[#D5CAA4] hover:bg-[#E2DACB]'
              }`}
            >
              {hub.shortName}
            </button>
          );
        })}
      </div>
    </section>
  );
};
