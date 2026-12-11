import React, { useEffect, useState } from 'react';
import {
  GuestSessionUser,
  recordMatchResultOnline,
} from '../../game/platform/guestClient';
import { jafaritoAudio } from '../../game/jafarito3d/jafaritoAudio';
import { loadJafaritoSave, persistJafaritoSave } from '../../game/systems/saveSystem';
import {
  GameSettings,
  JafaritoCheckpointData,
  JafaritoDifficulty,
  JafaritoSaveData,
} from '../../game/types';
import { JafaritoMenuView } from './JafaritoMenuView';
import { JafaritoOnlineHubModal } from './JafaritoOnlineHubModal';
import { JafaritoPlayView } from './JafaritoPlayView';
import { JafaritoSplashScreen } from './JafaritoSplashScreen';
import { JafaritoStoryIntroModal } from './JafaritoStoryIntroModal';

interface JafaritoAppProps {
  settings: GameSettings;
  psConnected: boolean;
  isCoarsePointer: boolean;
  authUser: GuestSessionUser | null;
  onlineUsername: string | null;
  playerIdOverride?: string | null;
  autoLaunchCoop?: {
    roomCode: string;
    difficulty: JafaritoDifficulty;
    isHost: boolean;
    transport: 'online' | 'nearby';
  } | null;
  authBusy: boolean;
  authError: string | null;
  onBootstrapSession?: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onUpdateSettings: (next: GameSettings) => void;
  onExitToHub: () => void;
}

/**
 * Completely Standalone Wrapper for Game 3:
 * THE BUTCHER JAFARITO (السفاح جعفريتو) — Developer: SXF4.
 */
export const JafaritoApp: React.FC<JafaritoAppProps> = ({
  settings,
  psConnected,
  isCoarsePointer,
  authUser,
  onlineUsername,
  playerIdOverride = null,
  autoLaunchCoop = null,
  authBusy,
  authError,
  onBootstrapSession,
  onSaveUsername,
  onUpdateSettings,
  onExitToHub,
}) => {
  const [stage, setStage] = useState<'splash' | 'menu' | 'story_intro' | 'play'>(
    autoLaunchCoop ? 'play' : 'splash'
  );
  const [storyIntroMode, setStoryIntroMode] = useState<'before_play' | 'replay'>('before_play');
  const [jafaritoSave, setJafaritoSave] = useState<JafaritoSaveData>(() => loadJafaritoSave());
  const [activeDifficulty, setActiveDifficulty] = useState<JafaritoDifficulty>(
    () => autoLaunchCoop?.difficulty || loadJafaritoSave().lastDifficulty || 'medium'
  );
  const [activeCheckpoint, setActiveCheckpoint] = useState<JafaritoCheckpointData | null>(null);
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(playerIdOverride);
  const [coopSession, setCoopSession] = useState<{
    roomCode: string;
    isHost: boolean;
    uid: string;
    username: string;
    transport?: 'online' | 'nearby';
  } | null>(() =>
    autoLaunchCoop
      ? {
          roomCode: autoLaunchCoop.roomCode,
          isHost: autoLaunchCoop.isHost,
          uid: authUser?.uid || `local_${onlineUsername || 'survivor'}`,
          username: onlineUsername || 'بطل شعشبون',
          transport: autoLaunchCoop.transport,
        }
      : null
  );

  useEffect(() => {
    jafaritoAudio.applySettings(settings);
  }, [settings]);

  // Derive immutable SHA-XXXXXX Player ID from active guest account
  useEffect(() => {
    setPlayerId(playerIdOverride || authUser?.playerId || null);
  }, [authUser?.playerId, playerIdOverride]);

  const commitJafSave = (updater: (prev: JafaritoSaveData) => JafaritoSaveData) => {
    setJafaritoSave((prev) => {
      const next = updater(prev);
      persistJafaritoSave(next);
      return next;
    });
  };

  if (stage === 'splash') {
    return (
      <JafaritoSplashScreen
        onFinish={() => {
          jafaritoAudio.unlock();
          setStage('menu');
        }}
      />
    );
  }

  if (stage === 'story_intro') {
    return (
      <JafaritoStoryIntroModal
        mode={storyIntroMode}
        onComplete={() => {
          setStage(storyIntroMode === 'before_play' ? 'play' : 'menu');
        }}
      />
    );
  }

  if (stage === 'play') {
    return (
      <JafaritoPlayView
        difficulty={activeDifficulty}
        settings={settings}
        psConnected={psConnected}
        isCoarsePointer={isCoarsePointer}
        initialCheckpoint={activeCheckpoint}
        coopSession={coopSession}
        onUpdateSettings={onUpdateSettings}
        onCheckpointUpdate={(cp) => {
          commitJafSave((prev) => ({
            ...prev,
            lastDifficulty: cp.difficulty,
            highestCheckpoint: cp,
          }));
        }}
        onRecordCapture={() => {
          commitJafSave((prev) => ({
            ...prev,
            totalCaptures: prev.totalCaptures + 1,
          }));
        }}
        onRecordEscape={(elapsedSec, endingType) => {
          commitJafSave((prev) => {
            const prevBest = prev.bestEscapeSecByDifficulty[activeDifficulty];
            const prevEndings = prev.escapesByEnding ?? { car: 0, main_door: 0 };
            return {
              ...prev,
              totalEscapes: prev.totalEscapes + 1,
              escapesByEnding: {
                ...prevEndings,
                [endingType]: (prevEndings[endingType] || 0) + 1,
              },
              highestCheckpoint: null,
              winsByDifficulty: {
                ...prev.winsByDifficulty,
                [activeDifficulty]: (prev.winsByDifficulty[activeDifficulty] || 0) + 1,
              },
              bestEscapeSecByDifficulty: {
                ...prev.bestEscapeSecByDifficulty,
                [activeDifficulty]:
                  prevBest === undefined ? elapsedSec : Math.min(prevBest, elapsedSec),
              },
            };
          });
          if (!coopSession || coopSession.transport === 'nearby') {
            void recordMatchResultOnline({
              gameId: 'jafarito',
              roomCode: coopSession?.roomCode || `SOLO_${activeDifficulty.toUpperCase()}`,
              mode: activeDifficulty,
              won: true,
              participants: authUser
                ? [{ uid: authUser.uid, displayName: onlineUsername || authUser.displayName, playerId: playerId ?? undefined }]
                : [],
              summary: { elapsedSec: Math.max(0, Math.floor(elapsedSec)), endingType },
            }).catch(() => {});
          }
        }}
        onExitToMenu={() => {
          setCoopSession(null);
          setStage('menu');
        }}
      />
    );
  }

  return (
    <>
      <JafaritoMenuView
        save={jafaritoSave}
        settings={settings}
        psConnected={psConnected}
        onlineUsername={onlineUsername}
        playerId={playerId}
        onStartSolo={(diff, useCheckpoint) => {
          setCoopSession(null);
          setActiveDifficulty(diff);
          setActiveCheckpoint(useCheckpoint ? jafaritoSave.highestCheckpoint : null);
          commitJafSave((prev) => ({ ...prev, lastDifficulty: diff }));
          if (useCheckpoint) {
            setStage('play');
          } else {
            setStoryIntroMode('before_play');
            setStage('story_intro');
          }
        }}
        onWatchStoryIntro={() => {
          setStoryIntroMode('replay');
          setStage('story_intro');
        }}
        onOpenOnline={() => setShowOnlineModal(true)}
        onUpdateSettings={onUpdateSettings}
        onRequestExitToHub={() => {
          jafaritoAudio.stopAmbience();
          onExitToHub();
        }}
      />

      {showOnlineModal && (
        <JafaritoOnlineHubModal
          authUser={authUser}
          onlineUsername={onlineUsername}
          playerId={playerId}
          authBusy={authBusy}
          authError={authError}
          onBootstrapSession={onBootstrapSession}
          onSaveUsername={onSaveUsername}
          onLaunchCoopMatch={({ roomCode, difficulty, isHost, transport }) => {
            setShowOnlineModal(false);
            setActiveDifficulty(difficulty);
            setActiveCheckpoint(null);
            setCoopSession({
              roomCode,
              isHost,
              uid: authUser?.uid || `local_${onlineUsername || 'survivor'}`,
              username: onlineUsername || 'لاعب شعشبون',
              transport: transport ?? 'nearby',
            });
            setStage('play');
          }}
          onClose={() => setShowOnlineModal(false)}
        />
      )}
    </>
  );
};
