import { useState, useRef, useEffect, useCallback } from 'react';
import { STATIONS } from '../data/timetableData';
import { Language } from '../types';

export type VoiceTarget = 'from' | 'to' | 'both';

export interface VoiceMatchResult {
  from?: string;
  to?: string;
  transcript: string;
}

const STATION_ALIASES: Record<string, string> = {
  colombo: 'Colombo Fort',
  fort: 'Colombo Fort',
  'colombo fort': 'Colombo Fort',
  kandy: 'Kandy',
  mahanuwara: 'Kandy',
  ella: 'Ella',
  galle: 'Galle',
  gaalla: 'Galle',
  badulla: 'Badulla',
  jaffna: 'Jaffna',
  yapanya: 'Jaffna',
  nanu: 'Nanu Oya (Nuwara Eliya)',
  'nanu oya': 'Nanu Oya (Nuwara Eliya)',
  'nuwara eliya': 'Nanu Oya (Nuwara Eliya)',
  matara: 'Matara',
  anuradhapura: 'Anuradhapura',
  trinco: 'Trincomalee',
  trincomalee: 'Trincomalee',
  batti: 'Batticaloa',
  batticaloa: 'Batticaloa',
  beliatta: 'Beliatta',
  polgahawela: 'Polgahawela',
  hatton: 'Hatton',
  hikkaduwa: 'Hikkaduwa',
  peradeniya: 'Peradeniya Junction',
  nawalapitiya: 'Nawalapitiya',
  haputale: 'Haputale',
  bandarawela: 'Bandarawela',
  demodara: 'Demodara',
  'nine arch': 'Ella',
  pattipola: 'Pattipola',
  ohiya: 'Ohiya',
  ambewela: 'Ambewela',
  kurunegala: 'Kurunegala',
  vavuniya: 'Vavuniya',
  kilinochchi: 'Kilinochchi',
  kankesanthurai: 'Kankesanthurai',
  kks: 'Kankesanthurai',
  mannar: 'Mannar',
  polonnaruwa: 'Polonnaruwa',
  habarana: 'Habarana',
  kalutara: 'Kalutara South',
  aluthgama: 'Aluthgama',
  bentota: 'Aluthgama',
  panadura: 'Panadura',
  negombo: 'Negombo',
  chilaw: 'Chilaw',
  puttalam: 'Puttalam',
  avissawella: 'Avissawella',
  maradana: 'Maradana',
  ragama: 'Ragama',
  gampaha: 'Gampaha',
  vevangoda: 'Veyangoda',
  veyangoda: 'Veyangoda',
  mirigama: 'Mirigama',
  rambukkana: 'Rambukkana',
  kadugannawa: 'Kadugannawa',
  weligama: 'Weligama',
  mount: 'Mount Lavinia',
  lavinia: 'Mount Lavinia',
};

/**
 * Matches spoken text against station aliases, codes, and multilingual names
 */
export function matchSpokenStation(spoken: string): string {
  const clean = spoken
    .toLowerCase()
    .replace(/^(from|to|at|departing|going to|trains to|search|find)\s+/i, '')
    .replace(/[.,!?]/g, '')
    .trim();

  if (!clean) return spoken.trim();

  // Direct alias match
  if (STATION_ALIASES[clean]) {
    return STATION_ALIASES[clean];
  }

  // Substring alias match (longest match wins)
  const sortedAliases = Object.keys(STATION_ALIASES).sort((a, b) => b.length - a.length);
  for (const alias of sortedAliases) {
    if (clean.includes(alias)) {
      return STATION_ALIASES[alias];
    }
  }

  // Exact code or English/Sinhala/Tamil station match
  const matched = STATIONS.find(
    (s) =>
      s.code.toLowerCase() === clean ||
      s.name_en.toLowerCase().includes(clean) ||
      clean.includes(s.name_en.toLowerCase()) ||
      s.name_si.toLowerCase().includes(clean) ||
      s.name_ta.toLowerCase().includes(clean)
  );

  return matched ? matched.name_en : spoken.trim();
}

export function parseSpokenRoute(transcript: string, target: VoiceTarget): VoiceMatchResult {
  const clean = transcript.trim();

  if (target === 'from') {
    return { from: matchSpokenStation(clean), transcript: clean };
  }
  if (target === 'to') {
    return { to: matchSpokenStation(clean), transcript: clean };
  }

  // Target is 'both' — parse phrases like "Colombo Fort to Ella", "from Kandy to Badulla", "trains to Galle"
  const lower = clean.toLowerCase();
  const routeSplit = lower.split(/\s+(?:to|towards|until|and)\s+/i);

  if (routeSplit.length >= 2) {
    const rawFrom = routeSplit[0].replace(/^(?:find\s+trains?|search\s+trains?|trains?|from|departing)\s+/i, '').trim();
    const rawTo = routeSplit.slice(1).join(' ').replace(/^(?:station)\s+/i, '').trim();

    if (rawFrom && rawTo) {
      return {
        from: matchSpokenStation(rawFrom),
        to: matchSpokenStation(rawTo),
        transcript: clean,
      };
    }
    if (!rawFrom && rawTo) {
      return {
        to: matchSpokenStation(rawTo),
        transcript: clean,
      };
    }
  }

  // Single destination intent like "Trains to Kandy"
  if (/^(?:trains?\s+to|go\s+to|going\s+to)\s+/i.test(lower)) {
    const dest = lower.replace(/^(?:trains?\s+to|go\s+to|going\s+to)\s+/i, '').trim();
    return { to: matchSpokenStation(dest), transcript: clean };
  }

  // Single station spoken
  return {
    from: matchSpokenStation(clean),
    transcript: clean,
  };
}

interface UseVoiceStationSearchOptions {
  language: Language;
  onResult: (match: VoiceMatchResult, target: VoiceTarget) => void;
}

export function useVoiceStationSearch({ language, onResult }: UseVoiceStationSearchOptions) {
  const [isListening, setIsListening] = useState<VoiceTarget | null>(null);
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [finalTranscript, setFinalTranscript] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(null);
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(
    (target: VoiceTarget) => {
      setVoiceError(null);
      setFinalTranscript(null);
      setInterimTranscript('');

      if (!isSupported) {
        setVoiceError(
          'Voice recognition is not supported in this browser. Try Chrome, Edge, or Safari, or type a station name.'
        );
        setTimeout(() => setVoiceError(null), 5000);
        return;
      }

      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      try {
        if (recognitionRef.current) {
          recognitionRef.current.abort();
        }

        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.lang = language === 'si' ? 'si-LK' : language === 'ta' ? 'ta-LK' : 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

        setIsListening(target);

        recognition.onresult = (event: any) => {
          let interim = '';
          let finalStr = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalStr += res[0].transcript;
            } else {
              interim += res[0].transcript;
            }
          }

          if (interim) {
            setInterimTranscript(interim);
          }

          if (finalStr) {
            setInterimTranscript('');
            setFinalTranscript(finalStr.trim());
            const parsed = parseSpokenRoute(finalStr, target);
            onResult(parsed, target);

            setTimeout(() => {
              setIsListening(null);
              setFinalTranscript(null);
            }, 2200);
          }
        };

        recognition.onerror = (event: any) => {
          setIsListening(null);
          setInterimTranscript('');
          if (event.error === 'not-allowed') {
            setVoiceError('Microphone access was denied. Please allow mic permission in your browser.');
          } else if (event.error === 'no-speech') {
            setVoiceError('No speech detected. Tap the microphone and speak a station name.');
          } else if (event.error !== 'aborted') {
            setVoiceError(`Voice input error (${event.error}). Please try again.`);
          }
          setTimeout(() => setVoiceError(null), 4500);
        };

        recognition.onend = () => {
          setIsListening(null);
          setInterimTranscript('');
        };

        recognition.start();
      } catch {
        setIsListening(null);
        setVoiceError('Unable to access microphone.');
        setTimeout(() => setVoiceError(null), 4500);
      }
    },
    [isSupported, language, onResult]
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    finalTranscript,
    voiceError,
    startListening,
    stopListening,
  };
}
