import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Bot,
  Check,
  Clock,
  Copy,
  MapPin,
  Play,
  Radio,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { getCharacterById } from '../game/characters/characterRegistry';
import { soundEngine } from '../game/audio/soundEngine';
import { FPS_MAPS } from '../game/fps3d/HarbShaashboonEngine';
import {
  sharedMultiplayer,
  SharedMultiplayerSnapshot,
} from '../game/multiplayer/sharedMultiplayer';
import {
  FpsCustomRoomMode,
  FpsGameMode,
  FpsMapId,
} from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface HarbCustomRoomViewProps {
  effectiveUid: string;
  effectiveName: string;
  selectedCharacterId: string;
  onStartCustomMatch: (opts: {
    mode: FpsGameMode;
    mapId: FpsMapId;
    roomCode: string;
    customDurationSec: number;
    customNoBots: boolean;
    preferredTeam: 'blue' | 'red';
    isNearbyPlay?: boolean;
  }) => void;
  onClose: () => void;
}

const CUSTOM_MODES: Array<{ id: FpsCustomRoomMode; label: string }> = [
  { id: '1v1', label: '1 ضد 1' },
  { id: '2v2', label: '2 ضد 2' },
  { id: '3v3', label: '3 ضد 3' },
  { id: '5v5', label: '5 ضد 5' },
  { id: '10v10', label: '10 ضد 10' },
];

const DURATION_OPTIONS = [
  { sec: 180, label: '3 دقائق' },
  { sec: 300, label: '5 دقائق' },
  { sec: 420, label: '7 دقائق' },
  { sec: 600, label: '10 دقائق' },
];

export const HarbCustomRoomView: React.FC<HarbCustomRoomViewProps> = ({
  effectiveUid,
  effectiveName,
  selectedCharacterId,
  onStartCustomMatch,
  onClose,
}) => {
  const [mpState, setMpState] = useState<SharedMultiplayerSnapshot>(() =>
    sharedMultiplayer.getSnapshot()
  );
  const [mode, setMode] = useState<FpsCustomRoomMode>('2v2');
  const [mapId, setMapId] = useState<FpsMapId>('cyber_city');
  const [durationSec, setDurationSec] = useState(300);
  const [preferredTeam, setPreferredTeam] = useState<'blue' | 'red'>('blue');
  const [playMode, setPlayMode] = useState<'bots' | 'nearby'>('bots');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void sharedMultiplayer.refreshNearbyCapabilities();
    return sharedMultiplayer.subscribe(setMpState);
  }, []);

  const nearbyRoom = mpState.currentRoom?.gameId === 'harb' ? mpState.currentRoom : null;
  const isNearbyHost = Boolean(nearbyRoom && nearbyRoom.hostUid === effectiveUid);
  const roomMapMeta = FPS_MAPS.find((m) => m.id === mapId) ?? FPS_MAPS[0];
  const harbDiscoveredRooms = mpState.nearbyDiscoveredRooms.filter(
    (r) => r.gameId === 'harb' || r.gameId === 'shaashboon'
  );

  const handleLaunch = () => {
    soundEngine.playUiClick();
    if (playMode === 'nearby' && nearbyRoom) {
      if (isNearbyHost) {
        sharedMultiplayer.setNearbyGame('harb', 'tdm');
        sharedMultiplayer.startMatch();
      }
      onStartCustomMatch({
        mode: 'tdm',
        mapId,
        roomCode: `NB_${nearbyRoom.roomCode}`,
        customDurationSec: durationSec,
        customNoBots: true,
        preferredTeam,
        isNearbyPlay: true,
      });
      return;
    }

    onStartCustomMatch({
      mode: 'tdm',
      mapId,
      roomCode: `CR_${mode.toUpperCase()}_${Math.floor(100 + Math.random() * 899)}`,
      customDurationSec: durationSec,
      customNoBots: false,
      preferredTeam,
      isNearbyPlay: false,
    });
  };

  return (
    <div className="absolute inset-0 z-50 bg-black/88 flex items-center justify-center p-2.5 sm:p-5">
      <div className="bg-zinc-950 border-2 border-amber-400/70 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-zinc-800 bg-zinc-900/90">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base sm:text-lg font-black text-amber-300">
                إنشاء غرفة مواجهة مخصصة (CREATE ROOM)
              </h2>
              <p className="text-[11px] text-zinc-400">
                اختر الخريطة والفريق والمدة — مع البوتات التكتيكية أو عبر البلوتوث القريب (NEARBY PLAY)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 game-scroll">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: Match Rules, Team & Map */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                  نمط المواجهة المخصصة
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {CUSTOM_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`py-2 rounded-xl border text-center cursor-pointer ${
                        mode === m.id
                          ? 'bg-amber-400 text-zinc-950 border-amber-200 font-black'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800 font-bold'
                      }`}
                    >
                      <div className="text-xs">{m.id.toUpperCase()}</div>
                      <div className="text-[9px] opacity-80">{m.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                  الخريطة ({FPS_MAPS.length} خرائط متاحة)
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto game-scroll">
                  {FPS_MAPS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMapId(m.id)}
                      className={`p-2 rounded-xl border text-right cursor-pointer ${
                        mapId === m.id
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-black">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: m.accentHex }}
                        />
                        <span className="truncate">{m.nameAr}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">فريقك</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreferredTeam('blue')}
                      className={`py-2 rounded-xl border text-xs font-black cursor-pointer ${
                        preferredTeam === 'blue'
                          ? 'bg-sky-500 text-zinc-950 border-sky-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      الفريق الأزرق
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredTeam('red')}
                      className={`py-2 rounded-xl border text-xs font-black cursor-pointer ${
                        preferredTeam === 'red'
                          ? 'bg-rose-500 text-white border-rose-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      الفريق الأحمر
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">مدة المواجهة</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DURATION_OPTIONS.map((d) => (
                      <button
                        key={d.sec}
                        type="button"
                        onClick={() => setDurationSec(d.sec)}
                        className={`py-2 rounded-xl border text-[11px] font-black cursor-pointer ${
                          durationSec === d.sec
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-300'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">وضع الغرفة</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPlayMode('bots')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      playMode === 'bots'
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <Bot className="w-4 h-4" />
                    <span>مواجهة فردية مع البوتات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayMode('nearby')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      playMode === 'nearby'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <Bluetooth className="w-4 h-4" />
                    <span>لعب قريب (بلوتوث)</span>
                  </button>
                </div>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-zinc-200 font-bold">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  <span>{roomMapMeta.nameAr}</span>
                </span>
                <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
                  <Clock className="w-4 h-4" />
                  <span>{Math.round(durationSec / 60)} دقائق · {mode.toUpperCase()}</span>
                </span>
              </div>

              <button
                type="button"
                disabled={playMode === 'nearby' && !nearbyRoom}
                onClick={handleLaunch}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 disabled:opacity-50 text-zinc-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {playMode === 'nearby'
                    ? nearbyRoom
                      ? 'بدء المواجهة القريبة الآن'
                      : 'أنشئ أو انضم لغرفة قريبة من اليمين أولاً'
                    : 'بدء المواجهة المخصصة الآن'}
                </span>
              </button>
            </div>

            {/* Right: Nearby Bluetooth Room Controls */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-black text-sky-300">
                  <Bluetooth className="w-4 h-4" />
                  <span>غرفة البلوتوث القريبة (بدون إنترنت)</span>
                </div>
                {nearbyRoom && (
                  <button
                    type="button"
                    onClick={() => sharedMultiplayer.leaveRoom()}
                    className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-[11px] font-black cursor-pointer"
                  >
                    مغادرة
                  </button>
                )}
              </div>

              {mpState.lastError && (
                <div className="bg-rose-950/90 border border-rose-500/70 rounded-xl px-3 py-2 text-[11px] font-bold text-rose-200">
                  {mpState.lastError}
                </div>
              )}

              {!nearbyRoom ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPlayMode('nearby');
                        void sharedMultiplayer.hostNearbyRoom('harb');
                      }}
                      className="py-3 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      <span>إنشاء غرفة قريبة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayMode('nearby');
                        void sharedMultiplayer.discoverNearbyRooms();
                      }}
                      className="py-3 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>البحث عن أجهزة</span>
                    </button>
                  </div>

                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
                    <div className="text-xs font-black text-zinc-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-sky-400" />
                      <span>الأجهزة القريبة المكتشفة ({harbDiscoveredRooms.length})</span>
                    </div>
                    {harbDiscoveredRooms.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-4 text-center">
                        لا توجد غرف قريبة مكتشفة حالياً. فعّل البلوتوث والموقع ثم اضغط «البحث عن أجهزة».
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto game-scroll">
                        {harbDiscoveredRooms.map((r) => (
                          <div
                            key={r.endpointId}
                            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-black text-amber-300">{r.roomCode}</span>
                              <span className="text-zinc-400 mx-1.5">·</span>
                              <span className="font-bold text-white">{r.hostName}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setPlayMode('nearby');
                                void sharedMultiplayer.joinDiscoveredNearbyRoom(r);
                              }}
                              className="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-black cursor-pointer"
                            >
                              انضمام
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="bg-zinc-950 border border-emerald-500/50 rounded-2xl p-3 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-400 font-bold">رمز الغرفة القريبة</div>
                      <div className="text-xl font-black text-amber-300 tabular-nums">
                        {nearbyRoom.roomCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(nearbyRoom.roomCode).catch(() => {});
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1800);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-zinc-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {nearbyRoom.participants.map((m) => (
                      <div
                        key={m.uid}
                        className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <CharacterAvatar
                            character={getCharacterById(m.avatarId || selectedCharacterId)}
                            size={30}
                            className="rounded-lg"
                          />
                          <div className="text-xs font-black text-white">
                            @{m.displayName || effectiveName}{' '}
                            {m.isHost && <span className="text-amber-300">(المضيف)</span>}
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-emerald-400">متصل بالبلوتوث</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
