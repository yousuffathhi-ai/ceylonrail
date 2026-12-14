import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Ticket,
  Train,
  Calendar,
  MapPin,
  Armchair,
  UserCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  FileDown,
  ShieldCheck,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { Language, SeatClass, TicketReservation, TrainSchedule } from '../../types';
import { TRAIN_SCHEDULES } from '../../data/timetableData';
import { saveReservation } from '../../utils/offlineStorage';
import { generateGoogleCalendarUrl, getTodayDateString } from '../../utils/calendar';

interface TicketReservationModalProps {
  onClose: () => void;
  language: Language;
  initialTrain?: TrainSchedule | null;
  initialClass?: SeatClass;
  initialDate?: string;
  onReservationSaved?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

interface SeatNode {
  id: string;
  row: number;
  colLabel: string;
  side: 'left' | 'right';
  isWindow: boolean;
  isOccupied: boolean;
}

function getScenicAdvice(line: string, fromName: string, toName: string): {
  recommendedSide: 'left' | 'right' | 'either';
  note: string;
} {
  if (line === 'Main Line') {
    const climbing =
      fromName.toLowerCase().includes('colombo') ||
      fromName.toLowerCase().includes('kandy') ||
      toName.toLowerCase().includes('ella') ||
      toName.toLowerCase().includes('badulla');
    if (climbing) {
      return {
        recommendedSide: 'right',
        note: 'Right-side windows face Kadugannawa Pass, St. Clair & Devon Waterfalls; switch toward the left nearing Ella & Nine Arch Bridge.',
      };
    }
    return {
      recommendedSide: 'left',
      note: 'Left-side windows offer panoramic valley plunges past Haputale, Idalgashinna, and Nanu Oya.',
    };
  }
  if (line === 'Coastal Line') {
    const southbound = fromName.toLowerCase().includes('colombo');
    return {
      recommendedSide: southbound ? 'right' : 'left',
      note: southbound
        ? 'Right-side windows overlook the Indian Ocean shoreline from Kollupitiya to Galle.'
        : 'Left-side windows face the Indian Ocean waves on the northbound return to Colombo.',
    };
  }
  return {
    recommendedSide: 'right',
    note: 'Both sides offer great views of ancient stupas, dry-zone tanks, and palmyra groves.',
  };
}

function getCoachDetails(seatClass: SeatClass): {
  coachName: string;
  cols: string[];
  rows: number;
  aisleAfterIndex: number;
} {
  if (seatClass === '1st Observation') {
    return { coachName: 'Coach F (Observation Saloon)', cols: ['A', 'B', 'C', 'D'], rows: 10, aisleAfterIndex: 1 };
  }
  if (seatClass === '1st AC') {
    return { coachName: 'Coach A (1st Class AC)', cols: ['A', 'B', 'C', 'D'], rows: 12, aisleAfterIndex: 1 };
  }
  if (seatClass === '1st Sleeper') {
    return { coachName: 'Coach S1 (1st Class Sleeper)', cols: ['L-Berth', 'U-Berth'], rows: 8, aisleAfterIndex: 0 };
  }
  if (seatClass === '2nd Class') {
    return { coachName: 'Coach B (2nd Class Reserved)', cols: ['A', 'B', 'C', 'D'], rows: 14, aisleAfterIndex: 1 };
  }
  return { coachName: 'Coach C (3rd Class Reserved)', cols: ['A', 'B', 'C', 'D', 'E'], rows: 15, aisleAfterIndex: 2 };
}

function getBaseFare(train: TrainSchedule, seatClass: SeatClass): number {
  if (seatClass === '1st Observation') return train.estimated_fare_lkr.first_obs || 4500;
  if (seatClass === '1st AC') return train.estimated_fare_lkr.first_ac || 3200;
  if (seatClass === '1st Sleeper') return train.estimated_fare_lkr.first_sleep || 4000;
  if (seatClass === '2nd Class') return train.estimated_fare_lkr.second;
  return train.estimated_fare_lkr.third;
}

export const TicketReservationModal: React.FC<TicketReservationModalProps> = ({
  onClose,
  initialTrain,
  initialClass,
  initialDate,
  onReservationSaved,
}) => {
  // Filter to reservable express / ICE / Night Mail services
  const reservableTrains = useMemo(
    () => TRAIN_SCHEDULES.filter((t) => t.train_type !== 'Normal'),
    []
  );

  const defaultTrain = initialTrain && initialTrain.train_type !== 'Normal'
    ? initialTrain
    : reservableTrains[0];

  const [step, setStep] = useState<WizardStep>(1);
  const [selectedTrainId, setSelectedTrainId] = useState<string>(defaultTrain.train_id);

  const selectedTrain = useMemo(
    () => reservableTrains.find((t) => t.train_id === selectedTrainId) || defaultTrain,
    [reservableTrains, selectedTrainId, defaultTrain]
  );

  const [fromStopCode, setFromStopCode] = useState<string>(selectedTrain.stops[0]?.station_code || 'FOT');
  const [toStopCode, setToStopCode] = useState<string>(
    selectedTrain.stops[selectedTrain.stops.length - 1]?.station_code || 'BDL'
  );
  const [travelDate, setTravelDate] = useState<string>(initialDate || getTodayDateString());
  const [seatClass, setSeatClass] = useState<SeatClass>(
    initialClass && selectedTrain.classes.includes(initialClass)
      ? initialClass
      : selectedTrain.classes[0]
  );

  // Selected seats (SLR limit: max 5 seats per reservation)
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);

  // Passenger form fields
  const [passengerName, setPassengerName] = useState('');
  const [nicOrPassport, setNicOrPassport] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Confirmed reservation state
  const [confirmedReservation, setConfirmedReservation] = useState<TicketReservation | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Synchronize stops & seat class when train changes
  useEffect(() => {
    const stops = selectedTrain.stops;
    if (!stops.some((s) => s.station_code === fromStopCode)) {
      setFromStopCode(stops[0]?.station_code || '');
    }
    if (!stops.some((s) => s.station_code === toStopCode)) {
      setToStopCode(stops[stops.length - 1]?.station_code || '');
    }
    if (!selectedTrain.classes.includes(seatClass)) {
      setSeatClass(selectedTrain.classes[0]);
    }
    setSelectedSeats([]);
  }, [selectedTrain]);

  const fromStopIdx = selectedTrain.stops.findIndex((s) => s.station_code === fromStopCode);
  const toStopIdx = selectedTrain.stops.findIndex((s) => s.station_code === toStopCode);
  const isRouteValid = fromStopIdx >= 0 && toStopIdx > fromStopIdx;

  const fromStop = selectedTrain.stops[Math.max(0, fromStopIdx)];
  const toStop = selectedTrain.stops[Math.max(1, toStopIdx)];

  // 30-day advance booking window calculation (official SLR rule)
  const daysUntilTravel = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const chosen = new Date(`${travelDate}T00:00:00`);
    return Math.round((chosen.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }, [travelDate]);

  const isWithin30DayWindow = daysUntilTravel >= 0 && daysUntilTravel <= 30;

  // Compute segment-proportional fare per seat
  const farePerSeat = useMemo(() => {
    const fullFare = getBaseFare(selectedTrain, seatClass);
    const totalDist = selectedTrain.stops[selectedTrain.stops.length - 1]?.distance_km || 1;
    if (!isRouteValid) return fullFare;
    const segDist = Math.max(
      15,
      (toStop?.distance_km ?? totalDist) - (fromStop?.distance_km ?? 0)
    );
    const ratio = Math.min(1, Math.max(0.25, segDist / totalDist));
    return Math.round((fullFare * ratio) / 50) * 50;
  }, [selectedTrain, seatClass, fromStop, toStop, isRouteValid]);

  const serviceFeePerSeat = 50;
  const totalFareLkr = selectedSeats.length * (farePerSeat + serviceFeePerSeat);

  const coachMeta = useMemo(() => getCoachDetails(seatClass), [seatClass]);
  const scenicAdvice = useMemo(
    () => getScenicAdvice(selectedTrain.line, fromStop?.station_name || '', toStop?.station_name || ''),
    [selectedTrain.line, fromStop, toStop]
  );

  // Deterministic seat grid per train + date + class
  const seatGrid = useMemo(() => {
    const seedNum =
      Number(selectedTrain.train_id || 1000) +
      travelDate.split('-').reduce((a, b) => a + Number(b), 0) +
      seatClass.length * 17;

    const rows: SeatNode[][] = [];
    for (let r = 1; r <= coachMeta.rows; r++) {
      const rowNodes: SeatNode[] = coachMeta.cols.map((col, cIdx) => {
        const seatId = `${r}${col}`;
        const hash = (seedNum * 31 + r * 13 + cIdx * 7) % 10;
        // ~30% pre-reserved for realistic availability
        const isOccupied = hash === 2 || hash === 5 || hash === 8;
        const side: 'left' | 'right' = cIdx <= coachMeta.aisleAfterIndex ? 'left' : 'right';
        const isWindow = cIdx === 0 || cIdx === coachMeta.cols.length - 1;
        return {
          id: seatId,
          row: r,
          colLabel: col,
          side,
          isWindow,
          isOccupied,
        };
      });
      rows.push(rowNodes);
    }
    return rows;
  }, [selectedTrain.train_id, travelDate, seatClass, coachMeta]);

  const availableSeatsCount = useMemo(
    () => seatGrid.flat().filter((s) => !s.isOccupied).length,
    [seatGrid]
  );

  const handleToggleSeat = (seat: SeatNode) => {
    if (seat.isOccupied) return;
    setSelectedSeats((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id);
      }
      if (prev.length >= 5) {
        return prev; // SLR allows max 5 seats per NIC
      }
      return [...prev, seat.id];
    });
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passengerName.trim() || passengerName.trim().length < 2) {
      setFormError('Please enter the primary passenger full name.');
      return;
    }
    if (!nicOrPassport.trim() || nicOrPassport.trim().length < 5) {
      setFormError('Valid Sri Lankan NIC or Passport number is required by SLR.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setFormError('Please enter a valid contact phone number.');
      return;
    }

    setFormError(null);
    const refCode = `SLR-${selectedTrain.train_id}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    const reservation: TicketReservation = {
      id: `res_${Date.now()}`,
      referenceCode: refCode,
      trainId: selectedTrain.train_id,
      trainName: selectedTrain.train_name,
      line: selectedTrain.line,
      fromStation: fromStop?.station_name || selectedTrain.origin,
      toStation: toStop?.station_name || selectedTrain.destination,
      travelDate,
      departureTime: fromStop?.departure_time || selectedTrain.departure_time,
      arrivalTime: toStop?.arrival_time || selectedTrain.arrival_time,
      seatClass,
      coachName: coachMeta.coachName,
      seats: selectedSeats,
      passengerName: passengerName.trim(),
      nicOrPassport: nicOrPassport.trim().toUpperCase(),
      phone: phone.trim(),
      email: email.trim(),
      totalFareLkr,
      scenicSideTip: scenicAdvice.note,
      createdAt: Date.now(),
    };

    saveReservation(reservation);
    setConfirmedReservation(reservation);
    setStep(4);
    if (onReservationSaved) onReservationSaved();
  };

  const buildSlipText = (res: TicketReservation) =>
    `SRI LANKA RAILWAYS - SEAT RESERVATION SUMMARY\n` +
    `Reference: ${res.referenceCode}\n` +
    `Train: #${res.trainId} ${res.trainName} (${res.line})\n` +
    `Route: ${res.fromStation} (${res.departureTime}) -> ${res.toStation} (${res.arrivalTime})\n` +
    `Date: ${res.travelDate}\n` +
    `Class: ${res.seatClass} | ${res.coachName}\n` +
    `Seats: ${res.seats.join(', ')}\n` +
    `Passenger: ${res.passengerName} (ID: ${res.nicOrPassport})\n` +
    `Estimated Total: ${res.totalFareLkr.toLocaleString()} LKR\n` +
    `Finalize payment at: https://seatreservation.railway.gov.lk`;

  const handleCopySlip = async () => {
    if (!confirmedReservation) return;
    try {
      await navigator.clipboard.writeText(buildSlipText(confirmedReservation));
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 3000);
    } catch {}
  };

  const handleDownloadSlip = () => {
    if (!confirmedReservation) return;
    const blob = new Blob([buildSlipText(confirmedReservation)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${confirmedReservation.referenceCode}_SLR_Pass.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#FAF7F2] text-[#1F2923] rounded-t-3xl sm:rounded-2xl border border-[#DFD5C2] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#173024] text-[#F4F0EA] px-5 py-4 border-b border-[#2B4E3C] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#234534] border border-[#D4A359]/50 flex items-center justify-center text-[#D4A359] shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-base sm:text-lg text-white">
                Express Ticket & Seat Booking Assistant
              </h2>
              <p className="text-[11px] text-[#A7C2B3]">
                Sri Lanka Railways Intercity & Express Seat Planner
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full bg-[#234534] hover:bg-[#2F5A44] text-[#D7E4DC] hover:text-white flex items-center justify-center transition-colors"
            title="Close booking assistant"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="bg-[#EFE9DC] px-5 py-2.5 border-b border-[#D5CCB8] flex items-center justify-between text-xs">
          {[
            { num: 1, label: 'Train & Class' },
            { num: 2, label: 'Pick Seats' },
            { num: 3, label: 'Passenger ID' },
            { num: 4, label: 'Booking Slip' },
          ].map((s, idx) => {
            const isCurrent = step === s.num;
            const isCompleted = step > s.num;
            return (
              <React.Fragment key={s.num}>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold transition-colors ${
                      isCurrent
                        ? 'bg-[#173024] text-[#D4A359]'
                        : isCompleted
                        ? 'bg-[#2E7D32] text-white'
                        : 'bg-[#DDD5C5] text-[#6E685D]'
                    }`}
                  >
                    {isCompleted ? '✓' : s.num}
                  </span>
                  <span
                    className={`hidden sm:inline font-semibold ${
                      isCurrent ? 'text-[#173024]' : isCompleted ? 'text-[#2E7D32]' : 'text-[#7A7468]'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
                {idx < 3 && <div className="flex-1 h-px bg-[#D0C6B4] mx-2" />}
              </React.Fragment>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* STEP 1: Select Express Train, Segment, Date, and Class */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5A5751] block mb-1.5">
                  Select Reservable Express / Intercity Train
                </label>
                <select
                  value={selectedTrainId}
                  onChange={(e) => setSelectedTrainId(e.target.value)}
                  className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#173024] outline-none focus:border-[#173024]"
                >
                  {reservableTrains.map((tr) => (
                    <option key={tr.train_id} value={tr.train_id}>
                      #{tr.train_id} {tr.train_name} ({tr.origin} ➔ {tr.destination} · Dep {tr.departure_time})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#5A5751] block mb-1.5">
                    Boarding Station
                  </label>
                  <select
                    value={fromStopCode}
                    onChange={(e) => setFromStopCode(e.target.value)}
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-[#1F2923] outline-none focus:border-[#173024]"
                  >
                    {selectedTrain.stops.slice(0, -1).map((st) => (
                      <option key={`from-${st.station_code}`} value={st.station_code}>
                        {st.station_name} ({st.departure_time})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#5A5751] block mb-1.5">
                    Alighting Station
                  </label>
                  <select
                    value={toStopCode}
                    onChange={(e) => setToStopCode(e.target.value)}
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-[#1F2923] outline-none focus:border-[#173024]"
                  >
                    {selectedTrain.stops.map((st, idx) => (
                      <option
                        key={`to-${st.station_code}`}
                        value={st.station_code}
                        disabled={idx <= fromStopIdx}
                      >
                        {st.station_name} ({st.arrival_time || st.departure_time})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!isRouteValid && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Please choose an alighting station located after your boarding station.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#5A5751] block mb-1.5">
                    Journey Date
                  </label>
                  <input
                    type="date"
                    value={travelDate}
                    min={getTodayDateString()}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-[#1F2923] outline-none focus:border-[#173024]"
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <div
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                      isWithin30DayWindow
                        ? 'bg-[#E8EFE9] border-[#BCD4C1] text-[#1E5434]'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>
                      {daysUntilTravel < 0
                        ? 'Select today or a future date.'
                        : daysUntilTravel <= 30
                        ? `Within 30-day SLR advance booking window (${daysUntilTravel}d ahead).`
                        : `Opens in ${daysUntilTravel - 30} days (SLR opens 30 days prior).`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Seat Class Cards */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#5A5751] block mb-2">
                  Select Reserved Class
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {selectedTrain.classes.map((cls) => {
                    const isSelected = seatClass === cls;
                    const base = getBaseFare(selectedTrain, cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => {
                          setSeatClass(cls);
                          setSelectedSeats([]);
                        }}
                        className={`min-h-[54px] p-3 rounded-xl text-left border transition-colors ${
                          isSelected
                            ? 'bg-[#173024] text-white border-[#173024]'
                            : 'bg-[#F2ECE0] text-[#1F2923] border-[#D5CAA4] hover:bg-[#EAE2D2]'
                        }`}
                      >
                        <div className="text-xs font-bold">{cls}</div>
                        <div
                          className={`text-xs font-mono tabular-nums mt-0.5 ${
                            isSelected ? 'text-[#D4A359]' : 'text-[#5B7B6E] font-semibold'
                          }`}
                        >
                          ~{base.toLocaleString()} LKR
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Interactive Coach Seat Map */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Scenic Window Hint */}
              <div className="bg-[#EFE9DC] rounded-xl p-3 border border-[#D5CCB8] flex items-start gap-2.5 text-xs text-[#2D2A26]">
                <Eye className="w-4 h-4 text-[#B87D28] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#173024] block">
                    Scenic Window Recommendation ({scenicAdvice.recommendedSide === 'right' ? 'Right Side' : 'Left Side'})
                  </span>
                  <p className="text-[#5A5751] mt-0.5 leading-relaxed">{scenicAdvice.note}</p>
                </div>
              </div>

              {/* Coach Header & Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#173024]">{coachMeta.coachName}</span>
                  <span className="text-[#6E685D] ml-2">({availableSeatsCount} seats available)</span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[#5A5751]">
                  <span className="flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded bg-[#FAF7F2] border border-[#B5AB97] inline-block" />
                    Available
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded bg-[#173024] border border-[#D4A359] inline-block" />
                    Selected
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded bg-[#D7CFC0] inline-block opacity-60" />
                    Reserved
                  </span>
                </div>
              </div>

              {/* Interactive Carriage Seat Grid */}
              <div className="bg-[#F2ECE0] rounded-2xl p-4 border border-[#D5CAA4]">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#6E685D] pb-2 mb-3 border-b border-[#DFD5C2]">
                  <span>
                    Left Window {scenicAdvice.recommendedSide === 'left' ? '(Scenic View)' : ''}
                  </span>
                  <span>Direction ➔ {toStop?.station_name}</span>
                  <span>
                    Right Window {scenicAdvice.recommendedSide === 'right' ? '(Scenic View)' : ''}
                  </span>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {seatGrid.map((rowSeats, rIdx) => (
                    <div key={`row-${rIdx}`} className="flex items-center justify-center gap-1.5 sm:gap-2">
                      {rowSeats.map((seat, cIdx) => {
                        const isChosen = selectedSeats.includes(seat.id);
                        return (
                          <React.Fragment key={seat.id}>
                            <button
                              type="button"
                              disabled={seat.isOccupied}
                              onClick={() => handleToggleSeat(seat)}
                              title={`Seat ${seat.id} · ${seat.side === 'left' ? 'Left' : 'Right'} ${seat.isWindow ? 'Window' : 'Aisle'}`}
                              className={`min-h-[40px] min-w-[44px] sm:min-w-[52px] px-2 py-1.5 rounded-lg text-xs font-mono font-bold transition-all border flex items-center justify-center gap-1 ${
                                seat.isOccupied
                                  ? 'bg-[#D7CFC0] text-[#8E877B] border-[#C8BFB0] cursor-not-allowed opacity-60'
                                  : isChosen
                                  ? 'bg-[#173024] text-[#D4A359] border-[#D4A359] shadow-xs'
                                  : seat.side === scenicAdvice.recommendedSide && seat.isWindow
                                  ? 'bg-[#FFFDF9] text-[#173024] border-[#C88A35] hover:bg-[#F5EFE3]'
                                  : 'bg-[#FAF7F2] text-[#1F2923] border-[#C5BAA7] hover:bg-[#EFE9DC]'
                              }`}
                            >
                              <Armchair className="w-3 h-3 shrink-0" />
                              <span>{seat.id}</span>
                            </button>
                            {cIdx === coachMeta.aisleAfterIndex && (
                              <div className="w-5 sm:w-8 text-center text-[10px] font-mono text-[#9B9385]">
                                {rIdx + 1}
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Selected Seat Bar */}
              <div className="flex items-center justify-between text-xs bg-[#EFE9DC] px-4 py-3 rounded-xl border border-[#D5CCB8]">
                <div>
                  <span className="text-[#5A5751]">Selected Seats (Max 5 per NIC): </span>
                  <strong className="text-[#173024] font-mono">
                    {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None selected'}
                  </strong>
                </div>
                <div className="font-mono font-bold text-[#173024] tabular-nums">
                  {totalFareLkr.toLocaleString()} LKR
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Passenger & ID Verification */}
          {step === 3 && (
            <form id="reservation-passenger-form" onSubmit={handleConfirmBooking} className="space-y-4">
              <div className="bg-[#EFE9DC] rounded-xl p-3.5 border border-[#D5CCB8] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#173024]">
                    #{selectedTrain.train_id} {selectedTrain.train_name} · {seatClass}
                  </div>
                  <div className="text-[#5A5751]">
                    {fromStop?.station_name} ({fromStop?.departure_time}) ➔ {toStop?.station_name} ({toStop?.arrival_time}) · {travelDate}
                  </div>
                </div>
                <div className="font-mono font-bold text-[#173024]">
                  Seats: {selectedSeats.join(', ')}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-[#4A463F] block mb-1">
                    Primary Passenger Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    placeholder="e.g. Kasun Perera"
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3.5 py-2 text-sm text-[#1F2923] outline-none focus:border-[#173024]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#4A463F] block mb-1">
                    NIC or Passport Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={nicOrPassport}
                    onChange={(e) => setNicOrPassport(e.target.value)}
                    placeholder="e.g. 199512345678 or N7654321"
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3.5 py-2 text-sm font-mono text-[#1F2923] outline-none focus:border-[#173024]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#4A463F] block mb-1">
                    Mobile Number (for mTicketing SMS) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +94 77 123 4567"
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3.5 py-2 text-sm font-mono text-[#1F2923] outline-none focus:border-[#173024]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#4A463F] block mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="passenger@example.com"
                    className="w-full min-h-[44px] bg-[#F2ECE0] border border-[#D5CAA4] rounded-xl px-3.5 py-2 text-sm text-[#1F2923] outline-none focus:border-[#173024]"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Fare Breakdown */}
              <div className="bg-[#FAF7F2] rounded-xl p-4 border border-[#DFD5C2] space-y-2 text-xs">
                <div className="flex justify-between text-[#5A5751]">
                  <span>
                    Base Reserved Fare ({selectedSeats.length} × {farePerSeat.toLocaleString()} LKR)
                  </span>
                  <span className="font-mono tabular-nums">
                    {(selectedSeats.length * farePerSeat).toLocaleString()} LKR
                  </span>
                </div>
                <div className="flex justify-between text-[#5A5751]">
                  <span>
                    SLR Online Booking Fee ({selectedSeats.length} × {serviceFeePerSeat} LKR)
                  </span>
                  <span className="font-mono tabular-nums">
                    {(selectedSeats.length * serviceFeePerSeat).toLocaleString()} LKR
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#173024] pt-2 border-t border-[#E8E1D3]">
                  <span>Estimated Total Payable</span>
                  <span className="font-mono tabular-nums">{totalFareLkr.toLocaleString()} LKR</span>
                </div>
              </div>
            </form>
          )}

          {/* STEP 4: Confirmed Pass Summary & Official SLR Handoff */}
          {step === 4 && confirmedReservation && (
            <div className="space-y-4">
              <div className="bg-[#E8EFE9] border border-[#BCD4C1] rounded-xl p-4 flex items-start gap-3 text-xs text-[#1E5434]">
                <CheckCircle2 className="w-5 h-5 text-[#2E7D32] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-[#173024]">
                    Seat Plan & Reservation Slip Ready
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    Your booking summary has been saved locally to your <strong>Saved</strong> tab.
                    Use the details below to complete official ticket payment on the Sri Lanka Railways
                    portal or at any computerized station counter.
                  </p>
                </div>
              </div>

              {/* Ticket Card Preview */}
              <div className="bg-[#FAF7F2] rounded-2xl border-2 border-[#173024] overflow-hidden shadow-sm">
                <div className="bg-[#173024] text-white px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-mono text-[#D4A359] uppercase tracking-wider">
                      Booking Reference
                    </div>
                    <div className="font-mono font-bold text-base">
                      {confirmedReservation.referenceCode}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold">#{confirmedReservation.trainId}</div>
                    <div className="text-[11px] text-[#A7C2B3]">{confirmedReservation.trainName}</div>
                  </div>
                </div>

                <div className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[#E8E1D3]">
                    <div>
                      <span className="text-[#7A7468] block">Departure</span>
                      <span className="font-bold text-sm text-[#173024]">
                        {confirmedReservation.fromStation}
                      </span>
                      <span className="font-mono block text-[#5B7B6E] font-bold">
                        {confirmedReservation.departureTime} · {confirmedReservation.travelDate}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#7A7468] block">Arrival</span>
                      <span className="font-bold text-sm text-[#173024]">
                        {confirmedReservation.toStation}
                      </span>
                      <span className="font-mono block text-[#5B7B6E] font-bold">
                        {confirmedReservation.arrivalTime}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-[#7A7468] block">Class</span>
                      <span className="font-bold text-[#173024]">{confirmedReservation.seatClass}</span>
                    </div>
                    <div>
                      <span className="text-[#7A7468] block">Coach</span>
                      <span className="font-bold text-[#173024]">{confirmedReservation.coachName}</span>
                    </div>
                    <div>
                      <span className="text-[#7A7468] block">Seats</span>
                      <span className="font-mono font-bold text-[#173024]">
                        {confirmedReservation.seats.join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#7A7468] block">Total LKR</span>
                      <span className="font-mono font-bold text-[#173024] tabular-nums">
                        {confirmedReservation.totalFareLkr.toLocaleString()} LKR
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E8E1D3] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A5751]">
                    <span>
                      Passenger: <strong className="text-[#173024]">{confirmedReservation.passengerName}</strong>
                    </span>
                    <span className="font-mono">
                      NIC/Passport: <strong className="text-[#173024]">{confirmedReservation.nicOrPassport}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopySlip}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 bg-[#EFE9DC] hover:bg-[#E2DACB] text-[#173024] border border-[#D5CAA4] rounded-xl text-xs font-semibold px-3 py-2 transition-colors"
                >
                  {copiedSlip ? <Check className="w-4 h-4 text-[#2E7D32]" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedSlip ? 'Summary Copied' : 'Copy Details'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSlip}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 bg-[#EFE9DC] hover:bg-[#E2DACB] text-[#173024] border border-[#D5CAA4] rounded-xl text-xs font-semibold px-3 py-2 transition-colors"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download Pass (.txt)</span>
                </button>

                <a
                  href={generateGoogleCalendarUrl(selectedTrain, travelDate, seatClass)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] flex items-center justify-center gap-1.5 bg-[#5B7B6E] hover:bg-[#4E6B5F] text-white rounded-xl text-xs font-semibold px-3 py-2 transition-colors"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Add to Calendar</span>
                </a>
              </div>

              <a
                href="https://seatreservation.railway.gov.lk"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] flex items-center justify-center gap-2 bg-[#173024] hover:bg-[#234534] text-white font-bold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-sm transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4A359]" />
                <span>Complete Payment at Official SLR Portal</span>
                <ExternalLink className="w-4 h-4 text-[#D4A359]" />
              </a>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer Navigation */}
        <div className="px-5 py-3.5 bg-[#EDE7DA] border-t border-[#D5CCB8] flex items-center justify-between gap-3">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#DCD4C3] hover:bg-[#CEC3B0] text-[#3A3731] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isRouteValid}
                onClick={() => setStep(2)}
                className="min-h-[42px] flex items-center gap-2 bg-[#173024] hover:bg-[#234534] disabled:opacity-40 text-white font-semibold text-xs sm:text-sm px-5 py-2 rounded-xl shadow-xs transition-colors"
              >
                <span>Choose Seats</span>
                <ArrowRight className="w-4 h-4 text-[#D4A359]" />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#DCD4C3] hover:bg-[#CEC3B0] text-[#3A3731] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={selectedSeats.length === 0}
                onClick={() => setStep(3)}
                className="min-h-[42px] flex items-center gap-2 bg-[#173024] hover:bg-[#234534] disabled:opacity-40 text-white font-semibold text-xs sm:text-sm px-5 py-2 rounded-xl shadow-xs transition-colors"
              >
                <span>
                  Continue ({selectedSeats.length} {selectedSeats.length === 1 ? 'Seat' : 'Seats'})
                </span>
                <ArrowRight className="w-4 h-4 text-[#D4A359]" />
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#DCD4C3] hover:bg-[#CEC3B0] text-[#3A3731] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Change Seats</span>
              </button>
              <button
                type="submit"
                form="reservation-passenger-form"
                className="min-h-[42px] flex items-center gap-2 bg-[#173024] hover:bg-[#234534] text-white font-semibold text-xs sm:text-sm px-5 py-2 rounded-xl shadow-xs transition-colors"
              >
                <UserCheck className="w-4 h-4 text-[#D4A359]" />
                <span>Confirm Seat Plan</span>
              </button>
            </>
          )}

          {step === 4 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setConfirmedReservation(null);
                  setSelectedSeats([]);
                  setStep(1);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#DCD4C3] hover:bg-[#CEC3B0] text-[#3A3731] transition-colors"
              >
                Book Another Train
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#173024] hover:bg-[#234534] text-white transition-colors"
              >
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
