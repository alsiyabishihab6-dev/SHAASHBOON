import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ensurePlayerIdClaim } from '../../game/firebase/firebaseClient';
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
  authUser: User | null;
  onlineUsername: string | null;
  authBusy: boolean;
  authError: string | null;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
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
  authBusy,
  authError,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSignOut,
  onSaveUsername,
  onUpdateSettings,
  onExitToHub,
}) => {
  const [stage, setStage] = useState<'splash' | 'menu' | 'story_intro' | 'play'>('splash');
  const [storyIntroMode, setStoryIntroMode] = useState<'before_play' | 'replay'>('before_play');
  const [jafaritoSave, setJafaritoSave] = useState<JafaritoSaveData>(() => loadJafaritoSave());
  const [activeDifficulty, setActiveDifficulty] = useState<JafaritoDifficulty>(
    () => loadJafaritoSave().lastDifficulty || 'medium'
  );
  const [activeCheckpoint, setActiveCheckpoint] = useState<JafaritoCheckpointData | null>(null);
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [coopSession, setCoopSession] = useState<{
    roomCode: string;
    isHost: boolean;
    uid: string;
    username: string;
  } | null>(null);

  useEffect(() => {
    jafaritoAudio.applySettings(settings);
  }, [settings]);

  // Claim / fetch immutable JAF-XXXXXX Player ID once signed in with username
  useEffect(() => {
    if (!authUser || !onlineUsername) {
      setPlayerId(null);
      return;
    }
    let cancelled = false;
    void ensurePlayerIdClaim(authUser, onlineUsername)
      .then((pid) => {
        if (!cancelled) setPlayerId(pid);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authUser, onlineUsername]);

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
        onRecordEscape={(elapsedSec) => {
          commitJafSave((prev) => {
            const prevBest = prev.bestEscapeSecByDifficulty[activeDifficulty];
            return {
              ...prev,
              totalEscapes: prev.totalEscapes + 1,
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
          onLoginWithUsername={onLoginWithUsername}
          onRegisterWithUsername={onRegisterWithUsername}
          onSignOut={onSignOut}
          onSaveUsername={onSaveUsername}
          onLaunchCoopMatch={({ roomCode, difficulty, isHost }) => {
            if (!authUser || !onlineUsername) return;
            setShowOnlineModal(false);
            setActiveDifficulty(difficulty);
            setActiveCheckpoint(null);
            setCoopSession({
              roomCode,
              isHost,
              uid: authUser.uid,
              username: onlineUsername,
            });
            setStage('play');
          }}
          onClose={() => setShowOnlineModal(false)}
        />
      )}
    </>
  );
};
