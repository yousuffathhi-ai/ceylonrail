import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ReferenceDot,
} from 'recharts';
import { Mountain, TrendingUp, MapPin, Compass, ArrowRight, Info } from 'lucide-react';
import { STATIONS } from '../../data/timetableData';
import { TrainSchedule } from '../../types';

interface ElevationDataPoint {
  station: string;
  code: string;
  elevation: number; // in meters
  elevationFt: number; // in feet
  distanceKm: number;
  region: string;
  scenicNote?: string;
  isPeak?: boolean;
}

export interface RouteElevationChartProps {
  train?: TrainSchedule;
  defaultRoute?: 'kandy-ella' | 'colombo-badulla' | 'colombo-galle' | 'colombo-jaffna';
  className?: string;
  compact?: boolean;
}

const PRESET_ROUTES = [
  {
    id: 'kandy-ella',
    title: 'Kandy ➔ Ella',
    subtitle: 'Highland Hill Climb',
    stationCodes: [
      'KND', 'PDA', 'GMP', 'NWP', 'HTN', 'TWK', 'NOY', 'ABW', 'PPL', 'OHY', 'HPT', 'DTL', 'BDW', 'ELL'
    ],
  },
  {
    id: 'colombo-badulla',
    title: 'Colombo ➔ Badulla',
    subtitle: 'Entire Main Line (292 km)',
    stationCodes: [
      'FOT', 'MDA', 'RGM', 'GPH', 'VYG', 'MRG', 'PLG', 'RBK', 'KGW', 'PDA', 'KND', 'NWP', 'HTN', 'NOY', 'PPL', 'OHY', 'HPT', 'ELL', 'DMD', 'BDL'
    ],
  },
  {
    id: 'colombo-galle',
    title: 'Colombo ➔ Galle ➔ Beliatta',
    subtitle: 'Coastal Ocean Line',
    stationCodes: [
      'FOT', 'MLV', 'PAN', 'KLT', 'ALT', 'AMB', 'HKD', 'GLE', 'WLG', 'MTR', 'BLT'
    ],
  },
  {
    id: 'colombo-jaffna',
    title: 'Colombo ➔ Jaffna',
    subtitle: 'Northern Cultural Line',
    stationCodes: [
      'FOT', 'PLG', 'KRN', 'MHO', 'GLG', 'TBT', 'ANP'
    ],
  },
];

export const RouteElevationChart: React.FC<RouteElevationChartProps> = ({
  train,
  defaultRoute = 'kandy-ella',
  className = '',
  compact = false,
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>(defaultRoute);

  // Generate elevation profile data
  const { chartData, maxPoint, minPoint, totalElevationGain, routeTitle } = useMemo(() => {
    let rawStationCodes: string[] = [];
    let customTitle = '';

    if (train && train.stops && train.stops.length > 0) {
      rawStationCodes = train.stops.map((s) => s.station_code);
      customTitle = `${train.train_name} (${train.origin} ➔ ${train.destination})`;
    } else {
      const preset = PRESET_ROUTES.find((r) => r.id === selectedRouteId) || PRESET_ROUTES[0];
      rawStationCodes = preset.stationCodes;
      customTitle = `${preset.title} – ${preset.subtitle}`;
    }

    // Resolve stations from database
    const points: ElevationDataPoint[] = [];
    let startDist = 0;

    rawStationCodes.forEach((code, idx) => {
      const st = STATIONS.find((s) => s.code.toUpperCase() === code.toUpperCase());
      if (st) {
        if (idx === 0) startDist = st.distance_from_fort_km || 0;
        const relativeDist = Math.max(0, Math.round(((st.distance_from_fort_km || 0) - startDist) * 10) / 10);
        
        let scenicNote = undefined;
        if (st.code === 'PPL') scenicNote = 'Pattipola Summit (Highest Railway Point in Sri Lanka)';
        if (st.code === 'KGW') scenicNote = 'Kadugannawa Pass (1 in 44 Incline)';
        if (st.code === 'NOY') scenicNote = 'Nanu Oya (Gateway to Nuwara Eliya & Pidurutalagala)';
        if (st.code === 'OHY') scenicNote = 'Ohiya Tunnels & Cloud Forest Boundary';
        if (st.code === 'ELL') scenicNote = 'Ella Rock & Nine Arch Bridge Viaduct';
        if (st.code === 'DMD') scenicNote = 'Demodara Spiral Loop Tunnel';

        points.push({
          station: st.name_en,
          code: st.code,
          elevation: st.elevation_m || 5,
          elevationFt: Math.round((st.elevation_m || 5) * 3.28084),
          distanceKm: relativeDist,
          region: st.operating_region || 'Main Line',
          scenicNote,
        });
      }
    });

    if (points.length === 0) {
      return { chartData: [], maxPoint: null, minPoint: null, totalElevationGain: 0, routeTitle: customTitle };
    }

    // Find peak summit
    let max = points[0];
    let min = points[0];
    let gain = 0;

    for (let i = 0; i < points.length; i++) {
      if (points[i].elevation > max.elevation) max = points[i];
      if (points[i].elevation < min.elevation) min = points[i];
      if (i > 0 && points[i].elevation > points[i - 1].elevation) {
        gain += points[i].elevation - points[i - 1].elevation;
      }
    }

    // Mark peak
    points.forEach((p) => {
      if (p.code === max.code) p.isPeak = true;
    });

    return {
      chartData: points,
      maxPoint: max,
      minPoint: min,
      totalElevationGain: Math.round(gain),
      routeTitle: customTitle,
    };
  }, [train, selectedRouteId]);

  return (
    <div className={`bg-[#FAF7F2] rounded-2xl p-4 sm:p-5 border border-[#DFD5C2] shadow-sm text-[#1F2923] space-y-4 ${className}`}>
      {/* Chart Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E8E1D3]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#173024] text-[#D4A359] flex items-center justify-center shrink-0 shadow-2xs">
            <Mountain className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-sm sm:text-base text-[#173024] flex items-center gap-1.5">
              <span>Route Elevation & Mountain Profile</span>
            </h3>
            <p className="text-[11px] text-[#7A7468]">
              {routeTitle}
            </p>
          </div>
        </div>

        {/* Peak Summit Pill */}
        {maxPoint && (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#173024] text-[#D4A359] text-xs font-mono font-bold border border-[#D4A359]/60 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Peak: {maxPoint.station} ({maxPoint.elevation} m / {maxPoint.elevationFt} ft)</span>
          </div>
        )}
      </div>

      {/* Preset Route Switchers (when no specific train is forced) */}
      {!train && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          <span className="text-[11px] text-[#7A7468] font-semibold shrink-0">Popular Routes:</span>
          {PRESET_ROUTES.map((preset) => (
            <button
              key={preset.id}
              onClick={() => setSelectedRouteId(preset.id)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer ${
                selectedRouteId === preset.id
                  ? 'bg-[#173024] text-[#D4A359] border-[#173024] shadow-xs'
                  : 'bg-[#EDE7DA] text-[#4A463F] border-[#D5CAA4] hover:bg-[#E2DACB]'
              }`}
            >
              {preset.title}
            </button>
          ))}
        </div>
      )}

      {/* Recharts Area Elevation Chart */}
      <div className={`w-full ${compact ? 'h-52' : 'h-64 sm:h-72'} pt-2`}>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 20, right: 15, left: -15, bottom: 5 }}>
              <defs>
                <linearGradient id="elevationGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#173024" stopOpacity={0.85} />
                  <stop offset="50%" stopColor="#2D5C45" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#D4A359" stopOpacity={0.15} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#E3DAC9" vertical={false} />

              <XAxis
                dataKey="code"
                tick={{ fill: '#6B655B', fontSize: 10, fontFamily: 'monospace' }}
                axisLine={{ stroke: '#D8CEBC' }}
                tickLine={false}
              />

              <YAxis
                unit="m"
                domain={[0, (dataMax: number) => Math.ceil(dataMax / 200) * 200 + 100]}
                tick={{ fill: '#6B655B', fontSize: 10, fontFamily: 'monospace' }}
                axisLine={{ stroke: '#D8CEBC' }}
                tickLine={false}
              />

              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data: ElevationDataPoint = payload[0].payload;
                    return (
                      <div className="bg-[#173024] text-[#F4F0EA] p-3 rounded-xl border border-[#D4A359]/70 shadow-2xl text-xs max-w-xs space-y-1 font-sans">
                        <div className="flex items-center justify-between gap-3 border-b border-[#2C503E] pb-1">
                          <span className="font-serif font-bold text-white text-sm">
                            {data.station}
                          </span>
                          <span className="font-mono text-[10px] bg-[#D4A359] text-[#12241C] px-1.5 py-0.2 rounded font-bold">
                            {data.code}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[#C5D7CE] pt-1">
                          <span>Altitude:</span>
                          <span className="font-mono font-bold text-[#9FE8BC] text-sm">
                            {data.elevation} m <span className="text-[10px] text-[#A7C2B3]">({data.elevationFt} ft)</span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[#A7BCB0]">
                          <span>Distance:</span>
                          <span className="font-mono">{data.distanceKm} km from start</span>
                        </div>

                        {data.scenicNote && (
                          <div className="pt-1.5 mt-1 border-t border-[#2C503E] text-[11px] text-[#FFE2A4] flex items-start gap-1">
                            <Compass className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D4A359]" />
                            <span>{data.scenicNote}</span>
                          </div>
                        )}
                      </div>
                    );
                  }
                  return null;
                }}
              />

              {/* Reference line at maximum summit level (e.g. 1898m Pattipola) */}
              {maxPoint && maxPoint.elevation > 1500 && (
                <ReferenceLine
                  y={maxPoint.elevation}
                  stroke="#D4A359"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: `Summit: ${maxPoint.elevation}m`,
                    position: 'top',
                    fill: '#173024',
                    fontSize: 10,
                    fontWeight: 'bold',
                  }}
                />
              )}

              {/* Reference dot for Peak */}
              {maxPoint && (
                <ReferenceDot
                  x={maxPoint.code}
                  y={maxPoint.elevation}
                  r={5}
                  fill="#D4A359"
                  stroke="#173024"
                  strokeWidth={2}
                />
              )}

              <Area
                type="monotone"
                dataKey="elevation"
                stroke="#173024"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#elevationGradient)"
                activeDot={{ r: 6, fill: '#D4A359', stroke: '#173024', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-[#7A7468]">
            No elevation profile available for this route.
          </div>
        )}
      </div>

      {/* Elevation Profile Summary Metrics */}
      {maxPoint && minPoint && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E8E1D3]">
          <div className="bg-[#F2ECE0] p-2.5 rounded-xl border border-[#D5CAA4]">
            <span className="text-[10px] text-[#7A7468] font-bold uppercase tracking-wider block">
              Highest Summit
            </span>
            <div className="text-xs sm:text-sm font-bold text-[#173024] font-mono mt-0.5 truncate">
              {maxPoint.station}
            </div>
            <span className="text-[11px] text-[#2F7E4E] font-bold font-mono">
              {maxPoint.elevation} m ({maxPoint.elevationFt} ft)
            </span>
          </div>

          <div className="bg-[#F2ECE0] p-2.5 rounded-xl border border-[#D5CAA4]">
            <span className="text-[10px] text-[#7A7468] font-bold uppercase tracking-wider block">
              Base Elevation
            </span>
            <div className="text-xs sm:text-sm font-bold text-[#173024] font-mono mt-0.5 truncate">
              {minPoint.station}
            </div>
            <span className="text-[11px] text-[#635F57] font-bold font-mono">
              {minPoint.elevation} m ({minPoint.elevationFt} ft)
            </span>
          </div>

          <div className="bg-[#F2ECE0] p-2.5 rounded-xl border border-[#D5CAA4]">
            <span className="text-[10px] text-[#7A7468] font-bold uppercase tracking-wider block">
              Total Climb Gain
            </span>
            <div className="text-xs sm:text-sm font-bold text-[#173024] font-mono mt-0.5">
              +{totalElevationGain} m
            </div>
            <span className="text-[11px] text-[#758A80]">
              Cumulative climb
            </span>
          </div>

          <div className="bg-[#F2ECE0] p-2.5 rounded-xl border border-[#D5CAA4]">
            <span className="text-[10px] text-[#7A7468] font-bold uppercase tracking-wider block">
              Track Gradient
            </span>
            <div className="text-xs sm:text-sm font-bold text-[#173024] font-mono mt-0.5">
              {maxPoint.elevation > 1000 ? '1 in 44 Max' : 'Coastal Flat'}
            </div>
            <span className="text-[11px] text-[#C88A35] font-semibold">
              {maxPoint.elevation > 1000 ? 'Highland Rake' : 'Standard Speed'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
