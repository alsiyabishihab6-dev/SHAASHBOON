import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ensurePlayerIdClaim, GuestPlayerIdentity } from '../../game/firebase/firebaseClient';
import { jafaritoAudio } from '../../game/jafarito3d/jafaritoAudio';
import {
  fetchUnifiedRoom,
  normalizeRoomCode,
} from '../../game/network/UnifiedMultiplayerTransport';
import { loadJafaritoSave, persistJafaritoSave } from '../../game/systems/saveSystem';
import {
  GameSettings,
  JafaritoCheckpointData,
  JafaritoDifficulty,
  JafaritoEndingId,
  JafaritoSaveData,
} from '../../game/types';
import { UnifiedModeSelection } from '../GameEntryModeModal';
import { JafaritoMenuView } from './JafaritoMenuView';
import { JafaritoOnlineHubModal, JafaritoRoomMeta } from './JafaritoOnlineHubModal';
import { JafaritoPlayCoopSession, JafaritoPlayView } from './JafaritoPlayView';
import { JafaritoSplashScreen } from './JafaritoSplashScreen';
import { JafaritoStoryIntroModal } from './JafaritoStoryIntroModal';

interface JafaritoAppProps {
  settings: GameSettings;
  psConnected: boolean;
  isCoarsePointer: boolean;
  authUser: User | null;
  guestIdentity: GuestPlayerIdentity | null;
  onlineUsername: string | null;
  authBusy: boolean;
  authError: string | null;
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (guestName: string) => Promise<void>;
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
  guestIdentity,
  onlineUsername,
  authBusy,
  authError,
  onLoginWithGoogle,
  onGuestLogin,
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
  const [onlineModalTab, setOnlineModalTab] = useState<'coop' | 'bluetooth' | 'friends' | 'qr'>('coop');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [coopSession, setCoopSession] = useState<JafaritoPlayCoopSession | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);

  const effectiveUid = authUser?.uid || guestIdentity?.uid || `local_${Date.now().toString(36)}`;
  const effectiveUsername = onlineUsername || guestIdentity?.username || 'ناجي_شجاع';

  useEffect(() => {
    jafaritoAudio.applySettings(settings);
  }, [settings]);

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
        onRecordEscape={(elapsedSec, endingId: JafaritoEndingId) => {
          commitJafSave((prev) => {
            const prevBest = prev.bestEscapeSecByDifficulty[activeDifficulty];
            const prevEndings = prev.endingsUnlocked ?? [];
            const nextEndings = prevEndings.includes(endingId)
              ? prevEndings
              : [...prevEndings, endingId];
            return {
              ...prev,
              totalEscapes: prev.totalEscapes + 1,
              endingsUnlocked: nextEndings,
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
        isFirebaseAuthenticated={Boolean(authUser)}
        onlineUsername={onlineUsername || guestIdentity?.username || null}
        playerId={playerId}
        entryError={entryError}
        onStartSolo={(diff, useCheckpoint) => {
          setEntryError(null);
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
        onStartMultiplayer={async (sel: UnifiedModeSelection, diff) => {
          setEntryError(null);
          const tMode = sel.transportMode ?? 'online';
          const normalizedCode = normalizeRoomCode(sel.roomCode || 'JAF101', 'JAF');
          let isHost = tMode === 'bluetooth' ? sel.bluetoothRole !== 'join' : true;
          let resolvedDiff = diff;

          if (tMode === 'online') {
            if (!authUser) {
              setEntryError('يرجى تسجيل الدخول بجوجل أو الدخول كضيف أولاً قبل دخول غرفة الأونلاين.');
              return false;
            }
            try {
              const existing = await fetchUnifiedRoom<JafaritoRoomMeta>('jafarito_3d', normalizedCode);
              if (existing) {
                isHost = !existing.hostUid || existing.hostUid === effectiveUid;
                if (existing.meta?.difficulty) {
                  resolvedDiff = existing.meta.difficulty;
                }
              }
            } catch (err) {
              setEntryError(err instanceof Error ? err.message : 'تعذر التحقق من الغرفة على Firebase.');
              return false;
            }
          }

          setActiveDifficulty(resolvedDiff);
          setActiveCheckpoint(null);
          setCoopSession({
            roomCode: normalizedCode,
            isHost,
            uid: effectiveUid,
            username: effectiveUsername,
            transportMode: tMode,
            bluetoothRole: sel.bluetoothRole,
            bluetoothEndpointId: sel.bluetoothEndpointId,
          });
          setStage('play');
          return true;
        }}
        onWatchStoryIntro={() => {
          setStoryIntroMode('replay');
          setStage('story_intro');
        }}
        onOpenOnline={(tab) => {
          setOnlineModalTab(tab || 'coop');
          setShowOnlineModal(true);
        }}
        onUpdateSettings={onUpdateSettings}
        onRequestExitToHub={() => {
          jafaritoAudio.stopAmbience();
          onExitToHub();
        }}
      />

      {showOnlineModal && (
        <JafaritoOnlineHubModal
          authUser={authUser}
          guestIdentity={guestIdentity}
          onlineUsername={onlineUsername}
          playerId={playerId}
          authBusy={authBusy}
          authError={authError}
          initialTab={onlineModalTab}
          onLoginWithGoogle={onLoginWithGoogle}
          onGuestLogin={onGuestLogin}
          onLoginWithUsername={onLoginWithUsername}
          onRegisterWithUsername={onRegisterWithUsername}
          onSignOut={onSignOut}
          onSaveUsername={onSaveUsername}
          onLaunchCoopMatch={({
            roomCode,
            difficulty,
            isHost,
            transportMode,
            bluetoothRole,
            bluetoothEndpointId,
          }) => {
            setShowOnlineModal(false);
            setActiveDifficulty(difficulty);
            setActiveCheckpoint(null);
            setCoopSession({
              roomCode,
              isHost,
              uid: effectiveUid,
              username: effectiveUsername,
              transportMode,
              bluetoothRole,
              bluetoothEndpointId,
            });
            setStage('play');
          }}
          onClose={() => setShowOnlineModal(false)}
        />
      )}
    </>
  );
};
