import { useState, useCallback } from 'react';
import type { TrackData, RaceConfig, RaceResults } from './types';
import DrawScreen from './components/DrawScreen';
import ConfigScreen from './components/ConfigScreen';
import RaceScreen from './components/RaceScreen';
import ResultsScreen from './components/ResultsScreen';

type Screen = 'draw' | 'config' | 'race' | 'results';

export default function App() {
  const [screen, setScreen] = useState<Screen>('draw');
  const [track, setTrack] = useState<TrackData | null>(null);
  const [raceConfig, setRaceConfig] = useState<RaceConfig | null>(null);
  const [raceResults, setRaceResults] = useState<RaceResults | null>(null);

  const handleTrackComplete = useCallback((t: TrackData) => {
    setTrack(t);
    setScreen('config');
  }, []);

  const handleRaceStart = useCallback((config: RaceConfig) => {
    setRaceConfig(config);
    setScreen('race');
  }, []);

  const handleRaceComplete = useCallback((results: RaceResults) => {
    setRaceResults(results);
    setScreen('results');
  }, []);

  const handleRaceAgain = useCallback(() => {
    if (track && raceConfig) {
      setRaceResults(null);
      setScreen('race');
    }
  }, [track, raceConfig]);

  const handleNewTrack = useCallback(() => {
    setTrack(null);
    setRaceConfig(null);
    setRaceResults(null);
    setScreen('draw');
  }, []);

  return (
    <>
      {screen === 'draw' && (
        <DrawScreen onTrackComplete={handleTrackComplete} />
      )}

      {screen === 'config' && track && (
        <ConfigScreen
          track={track}
          onStart={handleRaceStart}
          onBack={() => setScreen('draw')}
        />
      )}

      {screen === 'race' && track && raceConfig && (
        <RaceScreen
          key={`race-${Date.now()}`}       // force remount for "Race Again"
          track={track}
          config={raceConfig}
          onRaceComplete={handleRaceComplete}
        />
      )}

      {screen === 'results' && raceResults && (
        <ResultsScreen
          results={raceResults}
          onRaceAgain={handleRaceAgain}
          onNewTrack={handleNewTrack}
        />
      )}
    </>
  );
}
