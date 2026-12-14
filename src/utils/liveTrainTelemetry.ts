import { STATIONS, TRAIN_SCHEDULES } from '../data/timetableData';
import { RailwayLine, TrainSchedule } from '../types';

export interface LiveTrainTelemetry {
  trainId: string;
  trainName: string;
  trainType: string;
  line: RailwayLine;
  latitude: number;
  longitude: number;
  speedKmh: number;
  headingDeg: number;
  headingCardinal: string;
  elevationM: number;
  progressPercent: number;
  currentSection: string;
  previousStation: string;
  nextStation: string;
  nextStationEtaMins: number;
  distanceCoveredKm: number;
  totalDistanceKm: number;
  status: 'Moving' | 'Approaching' | 'At Station';
  color: string;
  schedule: TrainSchedule;
}

interface TrackedTrainConfig {
  trainId: string;
  initialProgress: number; // 0 to 1
  baseCruiseSpeedKmh: number;
  color: string;
}

const TRACKED_CONFIGS: TrackedTrainConfig[] = [
  { trainId: '1005', initialProgress: 0.68, baseCruiseSpeedKmh: 44, color: '#D4A359' }, // Podi Menike (Highlands)
  { trainId: '1041', initialProgress: 0.42, baseCruiseSpeedKmh: 48, color: '#1B5E20' }, // Ella Odyssey
  { trainId: '8058', initialProgress: 0.54, baseCruiseSpeedKmh: 76, color: '#00838F' }, // Ruhunu Kumari (Coastal)
  { trainId: '4077', initialProgress: 0.49, baseCruiseSpeedKmh: 84, color: '#1565C0' }, // Yal Devi (Northern)
  { trainId: '6011', initialProgress: 0.61, baseCruiseSpeedKmh: 68, color: '#C64D1E' }, // Udaya Devi (Eastern)
  { trainId: '1029', initialProgress: 0.72, baseCruiseSpeedKmh: 62, color: '#7B3F00' }, // Kandy Intercity
];

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dLambda = toRadians(lon2 - lon1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (toDegrees(theta) + 360) % 360;
}

function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(deg / 22.5) % 16;
  return dirs[idx];
}

interface WaypointNode {
  name: string;
  code: string;
  lat: number;
  lon: number;
  elevationM: number;
  distanceKm: number;
}

function buildTrainWaypoints(train: TrainSchedule): WaypointNode[] {
  const waypoints: WaypointNode[] = [];
  for (let i = 0; i < train.stops.length; i++) {
    const stop = train.stops[i];
    const station =
      STATIONS.find((s) => s.code === stop.station_code) ||
      STATIONS.find((s) => s.name_en.toLowerCase().includes(stop.station_name.toLowerCase()));
    if (station) {
      waypoints.push({
        name: station.name_en,
        code: station.code,
        lat: station.latitude,
        lon: station.longitude,
        elevationM: station.elevation_m ?? 10,
        distanceKm: stop.distance_km ?? (i * 15),
      });
    }
  }
  return waypoints;
}

/**
 * Computes simulated real-time GPS coordinates, speed, bearing, and ETA
 * for key Sri Lanka Railways express trains at elapsedSeconds.
 */
export function computeSimulatedTrainTelemetry(elapsedSeconds: number): LiveTrainTelemetry[] {
  const results: LiveTrainTelemetry[] = [];

  for (const cfg of TRACKED_CONFIGS) {
    const train = TRAIN_SCHEDULES.find((t) => t.train_id === cfg.trainId);
    if (!train) continue;

    const waypoints = buildTrainWaypoints(train);
    if (waypoints.length < 2) continue;

    const totalDistanceKm =
      waypoints[waypoints.length - 1].distanceKm ||
      train.stops[train.stops.length - 1]?.distance_km ||
      120;

    // Advance progress along the route cyclically so simulation stays active continuously.
    // Scaled so a 1x tick moves trains realistically across segments, and loops smoothly.
    const kmPerSecond = cfg.baseCruiseSpeedKmh / 3600;
    // Speed up slightly (14x visual baseline) so live movement is perceptible while speeds remain authentic
    const distanceDelta = elapsedSeconds * kmPerSecond * 14;
    const rawDistance = (cfg.initialProgress * totalDistanceKm + distanceDelta) % totalDistanceKm;
    const progress = totalDistanceKm > 0 ? rawDistance / totalDistanceKm : 0;

    // Find active segment between waypoints
    let segIdx = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      if (rawDistance >= waypoints[i].distanceKm && rawDistance <= waypoints[i + 1].distanceKm) {
        segIdx = i;
        break;
      }
    }

    const startNode = waypoints[segIdx];
    const endNode = waypoints[Math.min(segIdx + 1, waypoints.length - 1)];
    const segSpanKm = Math.max(0.5, endNode.distanceKm - startNode.distanceKm);
    const localT = Math.min(1, Math.max(0, (rawDistance - startNode.distanceKm) / segSpanKm));

    // Interpolate GPS coordinates & elevation
    const lat = startNode.lat + (endNode.lat - startNode.lat) * localT;
    const lon = startNode.lon + (endNode.lon - startNode.lon) * localT;
    const elevationM = Math.round(
      startNode.elevationM + (endNode.elevationM - startNode.elevationM) * localT
    );

    const headingDeg = Math.round(
      calculateBearing(startNode.lat, startNode.lon, endNode.lat, endNode.lon)
    );
    const headingCardinal = degreesToCardinal(headingDeg);

    // Realistic terrain & station-approach speed profile
    const nearStationFactor =
      localT < 0.08
        ? 0.35 + (localT / 0.08) * 0.65
        : localT > 0.9
        ? 0.3 + ((1 - localT) / 0.1) * 0.7
        : 1;

    // Highland gradient penalty above 400m
    const mountainFactor = elevationM > 1200 ? 0.68 : elevationM > 450 ? 0.78 : 1.0;

    // Gentle oscillation for realistic speedometer micro-fluctuation
    const jitter = Math.sin(elapsedSeconds * 0.7 + Number(cfg.trainId)) * 2.5;
    const speedKmh = Math.max(
      14,
      Math.min(92, Math.round(cfg.baseCruiseSpeedKmh * mountainFactor * nearStationFactor + jitter))
    );

    let status: LiveTrainTelemetry['status'] = 'Moving';
    if (localT < 0.04) status = 'At Station';
    else if (localT > 0.88) status = 'Approaching';

    const remainingSegKm = Math.max(0.2, (1 - localT) * segSpanKm);
    const nextStationEtaMins = Math.max(1, Math.round((remainingSegKm / Math.max(20, speedKmh)) * 60));

    results.push({
      trainId: train.train_id,
      trainName: train.train_name,
      trainType: train.train_type,
      line: train.line,
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lon.toFixed(4)),
      speedKmh,
      headingDeg,
      headingCardinal,
      elevationM,
      progressPercent: Math.round(progress * 100),
      currentSection: `${startNode.name} ➔ ${endNode.name}`,
      previousStation: startNode.name,
      nextStation: endNode.name,
      nextStationEtaMins,
      distanceCoveredKm: Number(rawDistance.toFixed(1)),
      totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
      status,
      color: cfg.color,
      schedule: train,
    });
  }

  return results;
}
