import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Smile,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, ELEMENT_COLORS, getCharacterById } from '../data/characters';
import type { ActiveRoomState } from '../network/multiplayerClient';
import type { RoomSummary } from '../types/game';

interface MultiplayerLobbyModalProps {
  isOpen: boolean;
  connected: boolean;
  playerId: string | null;
  playerName: string;
  selectedCharacterId: string;
  rooms: RoomSummary[];
  activeRoom: ActiveRoomState | null;
  roomError: string | null;
  onClose: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (opts: { roomName: string; isPrivate: boolean; password?: string }) => void;
  onJoinRoom: (roomId: string, password?: string) => void;
  onLeaveRoom: () => void;
  onSelectCharacter: (characterId: string) => void;
  onToggleReady: () => void;
  onStartAdventure: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (emote: string) => void;
  onUpdateName: (name: string) => void;
}

const EMOTES = ['Wave', 'Cheer', 'Battle Cry', 'Heart', 'Bow'];

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  isOpen,
  connected,
  playerId,
  playerName,
  selectedCharacterId,
  rooms,
  activeRoom,
  roomError,
  onClose,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSelectCharacter,
  onToggleReady,
  onStartAdventure,
  onSendChat,
  onSendEmote,
  onUpdateName,
}) => {
  const [tab, setTab] = useState<'browse' | 'create'>('browse');
  const [roomName, setRoomName] = useState(`${playerName}'s Party`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [createPassword, setCreatePassword] = useState('');
  const [joinId, setJoinId] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [nameDraft, setNameDraft] = useState(playerName);

  if (!isOpen) return null;

  const isLeader = activeRoom && activeRoom.leaderId === playerId;
  const selfMember = activeRoom?.members.find((m) => m.id === playerId);
  const allMembersReady =
    activeRoom?.members.every((m) => m.isLeader || m.ready) ?? false;

  const handleCopyRoomId = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.id).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Online Co-op Multiplayer Lobby
              </h2>
              <p className="text-xs text-slate-400">
                {connected ? 'Connected to Aetheria Co-op Relay' : 'Connecting to server...'} · 1–4 Players
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close Multiplayer Lobby"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {roomError && (
          <div className="px-6 py-2.5 bg-rose-950/70 border-b border-rose-500/40 text-xs text-rose-200">
            {roomError}
          </div>
        )}

        {/* Body */}
        {!activeRoom ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Player Profile Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#111827] border border-slate-800">
              <div className="flex items-center gap-3">
                <label className="text-xs text-slate-400">Traveler Name</label>
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={() => onUpdateName(nameDraft)}
                  maxLength={20}
                  className="px-3 py-1.5 rounded-lg bg-[#090d16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setTab('browse')}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'browse'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Join / Browse Rooms
                </button>
                <button
                  onClick={() => setTab('create')}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'create'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Create New Room
                </button>
              </div>
            </div>

            {tab === 'browse' ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Join by Room ID */}
                <div className="p-5 rounded-xl bg-[#111827] border border-slate-800 space-y-4">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Join by Room ID
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Room ID</label>
                      <input
                        value={joinId}
                        onChange={(e) => setJoinId(e.target.value.toUpperCase())}
                        placeholder="e.g. A7K9P2"
                        className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-slate-700 text-sm font-mono-num text-slate-100 uppercase focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Password (if required)
                      </label>
                      <input
                        type="password"
                        value={joinPassword}
                        onChange={(e) => setJoinPassword(e.target.value)}
                        placeholder="Optional"
                        className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <button
                      onClick={() => joinId.trim() && onJoinRoom(joinId.trim(), joinPassword)}
                      className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                </div>

                {/* Public Rooms List */}
                <div className="lg:col-span-2 p-5 rounded-xl bg-[#111827] border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-100">
                      Public Adventures ({rooms.length})
                    </h3>
                    <button
                      onClick={onRefreshRooms}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {rooms.length === 0 ? (
                    <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                      No public rooms active right now. Create one to begin a co-op adventure.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {rooms.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-4 p-3.5 rounded-lg bg-[#090d16] border border-slate-800 hover:border-amber-400/50 transition-colors"
                        >
                          <div>
                            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                              <span>{r.name}</span>
                              {r.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-300" />}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Host: {r.hostName} · ID: <span className="font-mono-num text-amber-300">{r.id}</span> ·{' '}
                              {r.status === 'playing' ? 'In World (Hot-Join)' : 'In Lobby'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-mono-num text-slate-300">
                              {r.memberCount}/{r.maxMembers}
                            </span>
                            <button
                              onClick={() => onJoinRoom(r.id, joinPassword)}
                              className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Join
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Create Room Panel */
              <div className="max-w-lg mx-auto p-6 rounded-xl bg-[#111827] border border-slate-800 space-y-4">
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  Create Co-op Room
                </h3>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Room Name</label>
                  <input
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    maxLength={32}
                    className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div className="flex items-center justify-between py-2">
                  <div>
                    <div className="text-sm font-medium text-slate-200">Private Room</div>
                    <div className="text-xs text-slate-400">
                      Hidden from public list; joinable only by Room ID
                    </div>
                  </div>
                  <button
                    onClick={() => setIsPrivate(!isPrivate)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      isPrivate ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {isPrivate ? 'Private' : 'Public'}
                  </button>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Room Password (Optional)
                  </label>
                  <input
                    type="password"
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Leave blank for open entry"
                    className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  onClick={() =>
                    onCreateRoom({
                      roomName: roomName.trim() || `${playerName}'s Party`,
                      isPrivate,
                      password: createPassword,
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Room</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Active Party Room Screen */
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left/Center: 4 Party Slots + Character Selector */}
            <div className="lg:col-span-2 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#111827] border border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-100">
                      {activeRoom.name}
                    </h3>
                    <span className="text-xs text-slate-400">
                      {activeRoom.isPrivate ? '· Private' : '· Public'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                    <span>Room ID:</span>
                    <span className="font-mono-num text-amber-300 font-semibold">{activeRoom.id}</span>
                    <button
                      onClick={handleCopyRoomId}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId ? 'Copied' : 'Invite'}</span>
                    </button>
                  </div>
                </div>
                <button
                  onClick={onLeaveRoom}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-950/70 text-xs text-slate-200 hover:text-rose-200 border border-slate-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Party</span>
                </button>
              </div>

              {/* 1-4 Party Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((slotIdx) => {
                  const member = activeRoom.members[slotIdx];
                  if (!member) {
                    return (
                      <div
                        key={slotIdx}
                        className="h-24 rounded-xl border border-dashed border-slate-800 bg-[#090d16]/60 flex items-center justify-center text-xs text-slate-500"
                      >
                        Open Party Slot ({slotIdx + 1}/4)
                      </div>
                    );
                  }
                  const mChar = getCharacterById(member.characterId);
                  const eCol = ELEMENT_COLORS[mChar.element];
                  return (
                    <div
                      key={member.id}
                      className="p-4 rounded-xl bg-[#111827] border border-slate-700/80 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 truncate">
                          {member.isLeader && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                          <span className="truncate">{member.name}</span>
                        </div>
                        <div className="text-xs mt-1" style={{ color: eCol.hex }}>
                          {mChar.name} · {mChar.element} · Lv.{member.level}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded ${
                          member.isLeader
                            ? 'bg-amber-400/20 text-amber-300'
                            : member.ready
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {member.isLeader ? 'Leader' : member.ready ? 'Ready' : 'Not Ready'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Quick Party Character Switch */}
              <div className="p-4 rounded-xl bg-[#111827] border border-slate-800 space-y-3">
                <div className="text-xs font-medium text-slate-300">
                  Select Your Party Hero
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CHARACTERS.map((c) => {
                    const active = (selfMember?.characterId || selectedCharacterId) === c.id;
                    const eCol = ELEMENT_COLORS[c.element];
                    return (
                      <button
                        key={c.id}
                        onClick={() => onSelectCharacter(c.id)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-400 text-slate-100'
                            : 'bg-[#090d16] border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-100 truncate">{c.name}</div>
                        <div className="text-[11px]" style={{ color: eCol.hex }}>
                          {c.element} · {c.weaponType}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ready / Start Adventure Footer Controls */}
              <div className="flex flex-wrap items-center justify-end gap-3">
                {!isLeader && (
                  <button
                    onClick={onToggleReady}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      selfMember?.ready
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    <span>{selfMember?.ready ? 'Ready (Click to Unready)' : 'Ready Up'}</span>
                  </button>
                )}

                {isLeader && (
                  <button
                    onClick={onStartAdventure}
                    disabled={!allMembersReady}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      allMembersReady
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      {activeRoom.status === 'playing' ? 'Enter Active World' : 'Start Adventure'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Right: Live Party Chat & Emotes */}
            <div className="flex flex-col h-[420px] lg:h-auto rounded-xl bg-[#111827] border border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <MessageSquare className="w-4 h-4 text-amber-300" />
                <span>Party Chat & Emotes</span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                {activeRoom.chat.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.type === 'system'
                        ? 'text-slate-400 italic'
                        : m.type === 'emote'
                          ? 'text-amber-300'
                          : 'text-slate-200'
                    }
                  >
                    {m.type === 'chat' && (
                      <span className="font-semibold text-sky-300 mr-1.5">{m.senderName}:</span>
                    )}
                    {m.type === 'emote' && (
                      <span className="font-semibold mr-1">{m.senderName}</span>
                    )}
                    <span>{m.text}</span>
                  </div>
                ))}
              </div>

              {/* Emote Quick Bar */}
              <div className="px-3 py-2 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto">
                <Smile className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {EMOTES.map((em) => (
                  <button
                    key={em}
                    onClick={() => onSendEmote(em)}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>

              {/* Chat Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  onSendChat(chatInput);
                  setChatInput('');
                }}
                className="p-2.5 border-t border-slate-800 flex items-center gap-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Message party..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#090d16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="p-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
