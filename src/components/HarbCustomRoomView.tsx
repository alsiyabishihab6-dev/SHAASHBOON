import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  Check,
  Clock,
  Copy,
  Crown,
  Globe,
  Lock,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Users,
  UserX,
  Wifi,
  X,
} from 'lucide-react';
import { getCharacterById } from '../game/characters/characterRegistry';
import { soundEngine } from '../game/audio/soundEngine';
import { FPS_MAPS } from '../game/fps3d/HarbShaashboonEngine';
import {
  CustomMapDef,
  FpsCustomRoomMode,
  FpsCustomRoomState,
  FpsMapId,
  FpsWeaponId,
} from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { Import3DMapModal } from './Import3DMapModal';

export interface PublicCustomRoomListing {
  roomCode: string;
  roomName: string;
  mode: FpsCustomRoomMode;
  mapId: FpsMapId;
  hasPassword: boolean;
  durationSec: number;
  playerCount: number;
  maxPlayers: number;
}

interface CustomRoomFriendLite {
  uid: string;
  username: string;
  characterId?: string;
}

interface CustomRoomOnlinePeerLite {
  uid: string;
  username: string;
  status: string;
}

interface HarbCustomRoomViewProps {
  onSendPacket: (type: string, payload: Record<string, unknown>) => void;
  effectiveUid: string;
  effectiveName: string;
  selectedCharacterId: string;
  weaponId: FpsWeaponId;
  skinHex: string;
  friends: CustomRoomFriendLite[];
  onlinePeers: CustomRoomOnlinePeerLite[];
  currentRoom: FpsCustomRoomState | null;
  publicRooms: PublicCustomRoomListing[];
  customMaps?: CustomMapDef[];
  selectedCustomMapId?: string | null;
  onSelectCustomMap?: (mapId: string) => void;
  onOpenMapBuilder?: () => void;
  onSaveCustomMap?: (mapDef: CustomMapDef) => Promise<void> | void;
  onDeleteCustomMap?: (mapId: string) => Promise<void> | void;
  roomFeedback: string | null;
  onClearFeedback: () => void;
  onClose: () => void;
}

const CUSTOM_MODES: Array<{ id: FpsCustomRoomMode; label: string; desc: string }> = [
  { id: '1v1', label: '1 ضد 1', desc: 'مبارزة فردية خالصة' },
  { id: '2v2', label: '2 ضد 2', desc: 'ثنائي ضد ثنائي' },
  { id: '3v3', label: '3 ضد 3', desc: 'فرقتان ثلاثيتان' },
  { id: '5v5', label: '5 ضد 5', desc: 'مواجهة تكتيكية كاملة' },
  { id: '10v10', label: '10 ضد 10', desc: 'معركة شاملة كبرى' },
];

const DURATION_OPTIONS = [
  { sec: 180, label: '3 دقائق' },
  { sec: 300, label: '5 دقائق' },
  { sec: 420, label: '7 دقائق' },
  { sec: 600, label: '10 دقائق' },
];

export const HarbCustomRoomView: React.FC<HarbCustomRoomViewProps> = ({
  onSendPacket,
  effectiveUid,
  effectiveName,
  selectedCharacterId,
  weaponId,
  skinHex,
  friends,
  onlinePeers,
  currentRoom,
  publicRooms,
  customMaps = [],
  selectedCustomMapId,
  onSelectCustomMap,
  onOpenMapBuilder,
  onSaveCustomMap,
  onDeleteCustomMap,
  roomFeedback,
  onClearFeedback,
  onClose,
}) => {
  const [roomName, setRoomName] = useState(`غرفة ${effectiveName}`);
  const [mode, setMode] = useState<FpsCustomRoomMode>('2v2');
  const [mapId, setMapId] = useState<FpsMapId>('mega_city');
  const [chosenCustomMapId, setChosenCustomMapId] = useState<string>(
    selectedCustomMapId || customMaps[0]?.id || ''
  );
  const [showImportModal, setShowImportModal] = useState(false);
  const [justImportedMap, setJustImportedMap] = useState<CustomMapDef | null>(null);
  const [password, setPassword] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [durationSec, setDurationSec] = useState(300);

  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const sendPacket = (type: string, payload: Record<string, unknown>) => {
    onSendPacket(type, payload);
  };

  useEffect(() => {
    sendPacket('custom_room_list', {});
    if (currentRoom) return;
    const timer = window.setInterval(() => {
      sendPacket('custom_room_list', {});
    }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(currentRoom)]);

  const handleCreateRoom = () => {
    soundEngine.playUiClick();
    onClearFeedback();
    const mergedCustomMaps = justImportedMap && !customMaps.some((m) => m.id === justImportedMap.id)
      ? [justImportedMap, ...customMaps]
      : customMaps;
    const chosenCustomMap =
      mapId === 'custom_map'
        ? mergedCustomMaps.find((m) => m.id === chosenCustomMapId) ?? mergedCustomMaps[0] ?? null
        : null;
    sendPacket('custom_room_create', {
      uid: effectiveUid,
      username: effectiveName,
      characterId: selectedCharacterId,
      weaponId,
      skinHex,
      roomName: roomName.trim() || `غرفة ${effectiveName}`,
      mode,
      mapId,
      customMapData: chosenCustomMap,
      password: password.trim(),
      isPrivate,
      durationSec,
    });
  };

  const handleJoinRoom = (code: string, pw = '') => {
    const clean = code.trim();
    if (!clean) return;
    soundEngine.playUiClick();
    onClearFeedback();
    sendPacket('custom_room_join', {
      roomCode: clean,
      password: pw.trim(),
      uid: effectiveUid,
      username: effectiveName,
      characterId: selectedCharacterId,
      weaponId,
      skinHex,
    });
  };

  const handleLeaveRoom = () => {
    soundEngine.playUiClick();
    sendPacket('custom_room_leave', {});
    onClose();
  };

  const handleInviteUser = (toUid: string) => {
    if (!currentRoom) return;
    soundEngine.playUiClick();
    sendPacket('custom_room_invite', {
      toUid,
      roomCode: currentRoom.roomCode,
      fromUsername: effectiveName,
    });
  };

  const isOwner = Boolean(currentRoom && currentRoom.ownerUid === effectiveUid);
  const me = currentRoom?.members.find((m) => m.uid === effectiveUid);
  const blueMembers = currentRoom?.members.filter((m) => m.team === 'blue') ?? [];
  const redMembers = currentRoom?.members.filter((m) => m.team === 'red') ?? [];
  const roomMapMeta =
    currentRoom?.mapId === 'custom_map' && currentRoom.customMapData
      ? { id: 'custom_map' as FpsMapId, nameAr: currentRoom.customMapData.name, accentHex: '#a855f7' }
      : FPS_MAPS.find((m) => m.id === (currentRoom?.mapId ?? mapId)) ?? FPS_MAPS[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-2.5 sm:p-5">
      <div className="bg-zinc-950 border-2 border-amber-400/70 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-zinc-800 bg-zinc-900/90">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base sm:text-lg font-black text-amber-300">
                {currentRoom ? `غرفة مخصصة · ${currentRoom.roomName}` : 'إنشاء أو دخول غرفة مخصصة (CREATE ROOM)'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                لاعبون حقيقيون فقط عبر الإنترنت (بدون أي بوتات وهمية)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentRoom && (
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-xs font-black cursor-pointer"
              >
                مغادرة الغرفة
              </button>
            )}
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
        </div>

        {roomFeedback && (
          <div className="mx-4 mt-3 bg-amber-500/15 border border-amber-400/60 text-amber-200 rounded-xl px-3.5 py-2 text-xs font-bold flex items-center justify-between">
            <span>{roomFeedback}</span>
            <button
              type="button"
              onClick={onClearFeedback}
              className="text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 game-scroll">
          {!currentRoom ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Left: Create Room Form */}
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-black text-amber-300">
                  <Plus className="w-4 h-4" />
                  <span>إعداد غرفة جديدة</span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-zinc-300">اسم الغرفة</label>
                  <input
                    type="text"
                    value={roomName}
                    maxLength={30}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                    عدد اللاعبين والنظام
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
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                    <label className="text-[11px] font-bold text-zinc-300">
                      الخريطة ({FPS_MAPS.filter((m) => m.id !== 'custom_map').length + customMaps.length} خريطة متاحة)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShowImportModal(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Box className="w-3 h-3" />
                        <span>استيراد خريطة 3D</span>
                      </button>
                      {onOpenMapBuilder && (
                        <button
                          type="button"
                          onClick={onOpenMapBuilder}
                          className="px-2 py-1 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-white text-[10px] font-black cursor-pointer"
                        >
                          + إنشاء خريطة 3D
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto game-scroll">
                    {FPS_MAPS.filter((m) => m.id !== 'custom_map').map((m) => (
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
                    {customMaps.map((cm) => {
                      const activeCustom = mapId === 'custom_map' && chosenCustomMapId === cm.id;
                      return (
                        <button
                          key={cm.id}
                          type="button"
                          onClick={() => {
                            setMapId('custom_map');
                            setChosenCustomMapId(cm.id);
                            onSelectCustomMap?.(cm.id);
                          }}
                          className={`p-2 rounded-xl border text-right cursor-pointer ${
                            activeCustom
                              ? 'bg-purple-500/25 border-purple-400 text-white'
                              : 'bg-zinc-950 border-purple-900/60 text-purple-200 hover:border-purple-400'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-black">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-purple-400" />
                            <span className="truncate">{cm.name} (مخصصة)</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-zinc-300 block mb-1">
                      كلمة المرور (اختياري)
                    </label>
                    <input
                      type="password"
                      value={password}
                      maxLength={32}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="بدون كلمة سر"
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-zinc-300 block mb-1">الخصوصية</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsPrivate(true)}
                        className={`py-2 rounded-xl border text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                          isPrivate
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" /> خاصة
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPrivate(false)}
                        className={`py-2 rounded-xl border text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                          !isPrivate
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" /> عامة
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">مدة المواجهة</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DURATION_OPTIONS.map((d) => (
                      <button
                        key={d.sec}
                        type="button"
                        onClick={() => setDurationSec(d.sec)}
                        className={`py-1.5 rounded-xl border text-[11px] font-black cursor-pointer ${
                          durationSec === d.sec
                            ? 'bg-sky-500 text-zinc-950 border-sky-300'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCreateRoom}
                  className="w-full py-3 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 font-black text-sm cursor-pointer shadow-lg"
                >
                  إنشاء الغرفة الآن
                </button>
              </div>

              {/* Right: Join by Code + Public Room List */}
              <div className="space-y-4">
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
                  <div className="text-sm font-black text-sky-300">الانضمام بكود الغرفة</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="كود الغرفة (CR1234)"
                      maxLength={12}
                      className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-black uppercase"
                    />
                    <input
                      type="password"
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="كلمة السر (إن وجدت)"
                      maxLength={32}
                      className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleJoinRoom(joinCode, joinPassword)}
                      className="py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black cursor-pointer"
                    >
                      دخول الغرفة
                    </button>
                  </div>
                </div>

                <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
                      <Globe className="w-4 h-4" /> الغرف العامة المفتوحة ({publicRooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => sendPacket('custom_room_list', {})}
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                      title="تحديث القائمة"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {publicRooms.length === 0 ? (
                    <p className="text-xs text-zinc-500 bg-zinc-950 rounded-xl p-4 text-center">
                      لا توجد غرف عامة مفتوحة حالياً — أنشئ غرفتك من اليسار أو انضم بكود خاص!
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto game-scroll">
                      {publicRooms.map((pr) => {
                        const mInfo = FPS_MAPS.find((x) => x.id === pr.mapId);
                        return (
                          <div
                            key={pr.roomCode}
                            className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white flex items-center gap-1.5 truncate">
                                {pr.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                <span className="truncate">{pr.roomName}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-amber-300">
                                  {pr.roomCode}
                                </span>
                              </div>
                              <div className="text-[10px] text-zinc-400 mt-0.5">
                                {pr.mode.toUpperCase()} · {mInfo?.nameAr ?? pr.mapId} · {pr.playerCount}/{pr.maxPlayers} لاعبين
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleJoinRoom(pr.roomCode, joinPassword)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black shrink-0 cursor-pointer"
                            >
                              انضمام
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top Active Room Summary Banner */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <div className="flex items-center gap-1.5 bg-zinc-950 border border-amber-400/60 rounded-xl px-3 py-1.5">
                    <span className="text-zinc-400">الكود:</span>
                    <span className="font-black text-amber-300 tracking-wider">{currentRoom.roomCode}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(currentRoom.roomCode).catch(() => {});
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1800);
                      }}
                      className="text-sky-300 hover:text-white cursor-pointer"
                      title="نسخ كود الغرفة"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <span className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-300 font-black">
                    {currentRoom.mode.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-200 font-bold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    {roomMapMeta.nameAr}
                  </span>
                  <span className="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-200 font-bold flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    {Math.round(currentRoom.durationSec / 60)} دقائق
                  </span>
                  <span className="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-300 font-bold flex items-center gap-1">
                    {currentRoom.isPrivate ? <Lock className="w-3.5 h-3.5 text-rose-400" /> : <Globe className="w-3.5 h-3.5 text-emerald-400" />}
                    {currentRoom.isPrivate ? 'غرفة خاصة' : 'غرفة عامة'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => sendPacket('custom_room_switch_team', {})}
                    className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-sky-300" />
                    <span>تبديل الفريق</span>
                  </button>
                  {!isOwner && me && (
                    <button
                      type="button"
                      onClick={() => sendPacket('custom_room_ready', { ready: !me.ready })}
                      className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                        me.ready
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-amber-400 text-zinc-950'
                      }`}
                    >
                      {me.ready ? '✓ جاهز' : 'اضغط للاستعداد'}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => sendPacket('custom_room_start', {})}
                      className="px-5 py-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 text-zinc-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>بدء المباراة ({currentRoom.members.length}/{currentRoom.maxPerTeam * 2})</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Blue vs Red Team Rosters (Real Users Only) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    {
                      team: 'blue' as const,
                      title: 'الفريق الأزرق',
                      members: blueMembers,
                      borderCls: 'border-sky-500/50 bg-sky-950/20',
                      titleCls: 'text-sky-300',
                    },
                    {
                      team: 'red' as const,
                      title: 'الفريق الأحمر',
                      members: redMembers,
                      borderCls: 'border-rose-500/50 bg-rose-950/20',
                      titleCls: 'text-rose-300',
                    },
                  ] as const
                ).map((col) => (
                  <div key={col.team} className={`rounded-2xl border p-3.5 space-y-2 ${col.borderCls}`}>
                    <div className={`flex items-center justify-between text-xs font-black ${col.titleCls}`}>
                      <span>{col.title}</span>
                      <span className="tabular-nums">
                        {col.members.length} / {currentRoom.maxPerTeam}
                      </span>
                    </div>

                    {col.members.length === 0 ? (
                      <div className="text-xs text-zinc-500 bg-zinc-950/70 rounded-xl p-4 text-center">
                        بانتظار انضمام لاعب حقيقي لهذا الفريق...
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {col.members.map((m) => (
                          <div
                            key={m.uid}
                            className="bg-zinc-950/90 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <CharacterAvatar
                                character={getCharacterById(m.characterId)}
                                size={32}
                                className="rounded-lg border border-zinc-700 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-black text-white flex items-center gap-1 truncate">
                                  {m.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                  <span className="truncate">{m.username}</span>
                                </div>
                                <div className="text-[10px] text-zinc-400">
                                  {m.isOwner ? 'قائد الغرفة' : m.ready ? 'جاهز للقتال' : 'في الانتظار'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                                  m.ready || m.isOwner
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                {m.isOwner ? 'المضيف' : m.ready ? 'جاهز' : 'انتظار'}
                              </span>
                              {isOwner && !m.isOwner && (
                                <button
                                  type="button"
                                  onClick={() => sendPacket('custom_room_kick', { targetUid: m.uid })}
                                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white cursor-pointer"
                                  title="استبعاد اللاعب"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Owner Live Settings & Friend Invite Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {isOwner && (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-300">تعديل إعدادات الغرفة (المضيف)</span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShowImportModal(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Box className="w-3 h-3" />
                        <span>استيراد خريطة 3D</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {CUSTOM_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => sendPacket('custom_room_update', { mode: m.id })}
                          className={`py-1.5 rounded-lg border text-[10px] font-black cursor-pointer ${
                            currentRoom.mode === m.id
                              ? 'bg-amber-400 text-zinc-950 border-amber-200'
                              : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                          }`}
                        >
                          {m.id.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {FPS_MAPS.filter((mp) => mp.id !== 'custom_map').map((mp) => (
                        <button
                          key={mp.id}
                          type="button"
                          onClick={() =>
                            sendPacket('custom_room_update', { mapId: mp.id, customMapData: null })
                          }
                          className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold truncate cursor-pointer ${
                            currentRoom.mapId === mp.id
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          {mp.nameAr}
                        </button>
                      ))}
                      {customMaps.map((cm) => {
                        const isSel =
                          currentRoom.mapId === 'custom_map' && currentRoom.customMapData?.id === cm.id;
                        return (
                          <button
                            key={cm.id}
                            type="button"
                            onClick={() => {
                              onSelectCustomMap?.(cm.id);
                              sendPacket('custom_room_update', {
                                mapId: 'custom_map',
                                customMapData: cm,
                              });
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold truncate cursor-pointer ${
                              isSel
                                ? 'bg-purple-500/25 border-purple-400 text-white'
                                : 'bg-zinc-950 border-purple-900/60 text-purple-200'
                            }`}
                          >
                            {cm.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-2">
                  <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>دعوة الأصدقاء والمتصلين للغرفة</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto game-scroll">
                    {[
                      ...friends.map((f) => ({ uid: f.uid, username: f.username, tag: 'صديق' })),
                      ...onlinePeers
                        .filter((op) => !friends.some((f) => f.uid === op.uid))
                        .map((op) => ({ uid: op.uid, username: op.username, tag: op.status })),
                    ]
                      .filter((u) => !currentRoom.members.some((m) => m.uid === u.uid))
                      .map((u) => (
                        <div
                          key={u.uid}
                          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="font-bold text-white truncate">@{u.username}</span>
                            <span className="text-[10px] text-zinc-400 truncate">{u.tag}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleInviteUser(u.uid)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Send className="w-3 h-3" />
                            <span>دعوة</span>
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Import3DMapModal
        open={showImportModal}
        ownerUid={effectiveUid}
        ownerName={effectiveName}
        savedMaps={customMaps}
        onSaveMap={async (mapDef) => {
          setJustImportedMap(mapDef);
          if (onSaveCustomMap) await onSaveCustomMap(mapDef);
        }}
        onDeleteMap={async (id) => {
          if (onDeleteCustomMap) await onDeleteCustomMap(id);
        }}
        onSelectForRoom={(mapDef) => {
          setJustImportedMap(mapDef);
          setMapId('custom_map');
          setChosenCustomMapId(mapDef.id);
          onSelectCustomMap?.(mapDef.id);
          if (currentRoom && isOwner) {
            sendPacket('custom_room_update', {
              mapId: 'custom_map',
              customMapData: mapDef,
            });
          }
        }}
        onClose={() => setShowImportModal(false)}
      />
    </div>
  );
};
