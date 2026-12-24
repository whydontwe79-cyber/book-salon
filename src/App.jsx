import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  BookOpen,
  Archive,
  Plus,
  Search,
  Send,
  RotateCcw,
  User,
  X,
  Calendar,
  MessageSquare,
  Lock,
  Trash2,
  Image,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadChatImage } from './utils/uploadChatImage';

const INITIAL_ROOMS = [
  {
    id: 'room-demian',
    title: '데미안',
    author: '헤르만 헤세',
    description:
      '새는 알에서 나오려고 투쟁한다. 각자의 시선에서 가장 인상 깊었던 구절과 성장의 의미를 나눠봐요.',
    meetingDate: '2026-12-28',
    isArchived: false,
    messages: [
      {
        id: 'm1',
        sender: '서연',
        text: '이번 모임 책 데미안 다시 읽는데 어릴 때랑 느낌이 완전히 다르네요.',
        imageUrl: null,
        time: '오후 8:12',
      },
      {
        id: 'm2',
        sender: '민지',
        text: '맞아요! 크로머 이야기 부분에서 싱클레어의 심리가 너무 생생하게 다가왔어요.',
        imageUrl: null,
        time: '오후 8:15',
      },
    ],
  },
  {
    id: 'room-fish',
    title: '물고기는 존재하지 않는다',
    author: '룰루 밀러',
    description:
      '분류와 질서에 대한 집착, 그리고 그 너머의 희망에 대해 이야기 나눈 방입니다.',
    meetingDate: '2026-11-20',
    isArchived: true,
    messages: [
      {
        id: 'm3',
        sender: '지훈',
        text: '후반부 반전이 정말 충격적이었어요. 과학적 사실과 믿음에 대해 오래 생각하게 되네요.',
        imageUrl: null,
        time: '오후 9:04',
      },
      {
        id: 'm4',
        sender: '서연',
        text: '좋은 대화 감사했습니다! 이 방은 오늘로 보관해 둘게요.',
        imageUrl: null,
        time: '오후 9:40',
      },
    ],
  },
];

const URL_REGEX = /(https?:\/\/[^\s<]+)/g;

function renderTextWithLinks(text, isMine) {
  if (!text) return null;
  const parts = text.split(URL_REGEX);

  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s<]+$/.test(part)) {
      const match = part.match(/^(.*?)([.,!?)]*)$/);
      const cleanUrl = match?.[1] || part;
      const trailing = match?.[2] || '';

      return (
        <React.Fragment key={idx}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline underline-offset-2 break-all ${
              isMine
                ? 'text-[#F6E7D7] hover:text-white'
                : 'text-[#5A3E28] hover:text-[#2E2620]'
            }`}
          >
            {cleanUrl}
          </a>
          {trailing}
        </React.Fragment>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function formatTime(value) {
  if (!value) {
    return new Date().toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapRoomRow(row, messages = []) {
  return {
    id: row.id,
    title: row.title,
    author: row.author || '작자 미상',
    description: row.description || '함께 읽고 자유롭게 감상을 나누는 공간입니다.',
    meetingDate: row.meeting_date || new Date().toISOString().split('T')[0],
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at || '',
    messages,
  };
}

function mapMessageRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    sender: row.sender,
    text: row.content ?? row.text ?? '',
    imageUrl: row.image_url || null,
    time: row.time_label || formatTime(row.created_at),
    createdAt: row.created_at || '',
  };
}

export default function App() {
  const [rooms, setRooms] = useState(() => {
    const saved = localStorage.getItem('book_salon_rooms');
    return saved ? JSON.parse(saved) : INITIAL_ROOMS;
  });

  const [nickname, setNickname] = useState(() => {
    return localStorage.getItem('book_salon_nickname') || '';
  });

  const [tempNickname, setTempNickname] = useState('');
  const [showNicknameModal, setShowNicknameModal] = useState(() => {
    return !localStorage.getItem('book_salon_nickname');
  });

  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'archived'
  const [selectedRoomId, setSelectedRoomId] = useState(() => INITIAL_ROOMS[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 새 책방 만들기 모달 상태
  const [showNewRoomModal, setShowNewRoomModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDate, setNewDate] = useState('');

  // 책방 삭제 확인 모달 상태
  const [roomToDelete, setRoomToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const clearSelectedFile = useCallback(() => {
    setSelectedFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // 로컬 백업 저장
  useEffect(() => {
    localStorage.setItem('book_salon_rooms', JSON.stringify(rooms));
  }, [rooms]);

  // Supabase 초기 데이터 로드 (비어 있으면 초기 방 시드)
  const loadFromSupabase = useCallback(async () => {
    if (!supabase) return;

    setIsLoading(true);
    try {
      const { data: roomRows, error: roomsError } = await supabase
        .from('salon_rooms')
        .select('*')
        .order('created_at', { ascending: false });

      if (roomsError) throw roomsError;

      const { data: msgRows, error: msgsError } = await supabase
        .from('salon_messages')
        .select('*')
        .order('created_at', { ascending: true });

      if (msgsError) throw msgsError;

      if (!roomRows || roomRows.length === 0) {
        for (const room of INITIAL_ROOMS) {
          await supabase.from('salon_rooms').upsert({
            id: room.id,
            title: room.title,
            author: room.author,
            description: room.description,
            meeting_date: room.meetingDate,
            is_archived: room.isArchived,
          });

          for (const msg of room.messages) {
            await supabase.from('salon_messages').upsert({
              id: msg.id,
              room_id: room.id,
              sender: msg.sender,
              content: msg.text,
              image_url: msg.imageUrl || null,
              time_label: msg.time,
            });
          }
        }
        setRooms(INITIAL_ROOMS);
        return;
      }

      const groupedMessages = {};
      for (const row of msgRows || []) {
        const mapped = mapMessageRow(row);
        if (!groupedMessages[mapped.roomId]) groupedMessages[mapped.roomId] = [];
        groupedMessages[mapped.roomId].push(mapped);
      }

      const hydratedRooms = roomRows.map((row) =>
        mapRoomRow(row, groupedMessages[row.id] || [])
      );

      setRooms(hydratedRooms);
      setSelectedRoomId((prev) => {
        if (hydratedRooms.some((r) => r.id === prev)) return prev;
        return hydratedRooms[0]?.id || '';
      });
    } catch (err) {
      console.error('Supabase 초기 로드 실패:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFromSupabase();
  }, [loadFromSupabase]);

  // Realtime 구독 (방 생성/수정/삭제, 메시지 추가)
  useEffect(() => {
    if (!supabase) return;

    const channel = supabase
      .channel('book-salon-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'salon_rooms' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const incoming = payload.new;
            setRooms((prev) => {
              const exists = prev.some((r) => r.id === incoming.id);
              if (!exists) {
                return [mapRoomRow(incoming, []), ...prev];
              }
              return prev.map((r) =>
                r.id === incoming.id
                  ? mapRoomRow(incoming, r.messages || [])
                  : r
              );
            });
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.id;
            if (!deletedId) return;
            setRooms((prev) => {
              const remaining = prev.filter((r) => r.id !== deletedId);
              setSelectedRoomId((curr) => {
                if (curr !== deletedId) return curr;
                return remaining[0]?.id || '';
              });
              return remaining;
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'salon_messages' },
        (payload) => {
          const mapped = mapMessageRow(payload.new);
          setRooms((prev) =>
            prev.map((room) => {
              if (room.id !== mapped.roomId) return room;
              if (room.messages.some((m) => m.id === mapped.id)) return room;
              return { ...room, messages: [...room.messages, mapped] };
            })
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // 현재 선택된 방
  const selectedRoom =
    rooms.find((r) => r.id === selectedRoomId) ||
    rooms.find((r) => (activeTab === 'active' ? !r.isArchived : r.isArchived)) ||
    rooms[0];

  // 메시지 스크롤 하단 고정
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedRoom?.messages?.length, selectedRoomId]);

  // 탭 + 검색 필터링
  const filteredRooms = rooms.filter((room) => {
    const matchesTab = activeTab === 'active' ? !room.isArchived : room.isArchived;
    const matchesSearch =
      room.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.author.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const handleSaveNickname = (e) => {
    e.preventDefault();
    const trimmed = tempNickname.trim();
    if (!trimmed) return;
    setNickname(trimmed);
    localStorage.setItem('book_salon_nickname', trimmed);
    setShowNicknameModal(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('이미지 파일만 올릴 수 있습니다.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('이미지는 5MB 이하로 올려 주세요.');
      e.target.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const roomId = `room-${Date.now()}`;
    const welcomeId = `msg-${Date.now()}`;
    const timeLabel = formatTime();
    const meetingDate = newDate || new Date().toISOString().split('T')[0];
    const welcomeText = `《${newTitle.trim()}》 책방이 열렸습니다. 편하게 첫인사를 남겨주세요!`;

    const newRoom = {
      id: roomId,
      title: newTitle.trim(),
      author: newAuthor.trim() || '작자 미상',
      description:
        newDescription.trim() || '함께 읽고 자유롭게 감상을 나누는 공간입니다.',
      meetingDate,
      isArchived: false,
      messages: [
        {
          id: welcomeId,
          sender: '안내',
          text: welcomeText,
          imageUrl: null,
          time: timeLabel,
        },
      ],
    };

    try {
      if (supabase) {
        const { error: roomError } = await supabase.from('salon_rooms').insert({
          id: newRoom.id,
          title: newRoom.title,
          author: newRoom.author,
          description: newRoom.description,
          meeting_date: newRoom.meetingDate,
          is_archived: false,
        });
        if (roomError) throw roomError;

        const { error: msgError } = await supabase.from('salon_messages').insert({
          id: welcomeId,
          room_id: newRoom.id,
          sender: '안내',
          content: welcomeText,
          image_url: null,
          time_label: timeLabel,
        });
        if (msgError) throw msgError;
      }

      setRooms((prev) => {
        if (prev.some((r) => r.id === newRoom.id)) return prev;
        return [newRoom, ...prev];
      });
      setActiveTab('active');
      setSelectedRoomId(newRoom.id);
      setNewTitle('');
      setNewAuthor('');
      setNewDescription('');
      setNewDate('');
      setShowNewRoomModal(false);
    } catch (err) {
      console.error('책방 생성 실패:', err);
      alert('책방을 저장하지 못했습니다. Supabase 테이블과 정책을 확인해 주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (
      (!messageInput.trim() && !selectedFile) ||
      !selectedRoom ||
      selectedRoom.isArchived ||
      isSubmitting
    ) {
      return;
    }

    setIsSubmitting(true);
    const trimmedText = messageInput.trim();
    const timeLabel = formatTime();
    const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const senderName = nickname || '익명';

    try {
      let imageUrl = null;
      if (selectedFile) {
        imageUrl = await uploadChatImage(selectedFile, selectedRoom.id);
      }

      const newMessage = {
        id: messageId,
        sender: senderName,
        text: trimmedText,
        imageUrl,
        time: timeLabel,
      };

      if (supabase) {
        const { error } = await supabase.from('salon_messages').insert({
          id: newMessage.id,
          room_id: selectedRoom.id,
          sender: newMessage.sender,
          content: newMessage.text,
          image_url: newMessage.imageUrl,
          time_label: newMessage.time,
        });
        if (error) throw error;
      }

      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== selectedRoom.id) return room;
          if (room.messages.some((m) => m.id === newMessage.id)) return room;
          return { ...room, messages: [...room.messages, newMessage] };
        })
      );
      setMessageInput('');
      clearSelectedFile();
    } catch (err) {
      console.error('메시지 전송 실패:', err);
      alert(err?.message || '메시지 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleArchive = async (roomId) => {
    const target = rooms.find((r) => r.id === roomId);
    if (!target) return;
    const nextArchived = !target.isArchived;

    try {
      if (supabase) {
        const { error } = await supabase
          .from('salon_rooms')
          .update({ is_archived: nextArchived })
          .eq('id', roomId);
        if (error) throw error;
      }

      setRooms((prev) =>
        prev.map((room) =>
          room.id === roomId ? { ...room, isArchived: nextArchived } : room
        )
      );
    } catch (err) {
      console.error('보관 상태 변경 실패:', err);
      alert('보관 상태를 변경하지 못했습니다.');
    }
  };

  const handleDeleteRoom = async (roomId) => {
    if (!roomId || isDeleting) return;

    setIsDeleting(true);
    try {
      if (supabase) {
        const { error } = await supabase
          .from('salon_rooms')
          .delete()
          .eq('id', roomId);
        if (error) throw error;
      }

      setRooms((prev) => {
        const remaining = prev.filter((r) => r.id !== roomId);
        if (selectedRoomId === roomId) {
          const nextRoom =
            remaining.find((r) =>
              activeTab === 'active' ? !r.isArchived : r.isArchived
            ) || remaining[0];
          setSelectedRoomId(nextRoom?.id || '');
        }
        return remaining;
      });
      setRoomToDelete(null);
    } catch (err) {
      console.error('책방 삭제 실패:', err);
      alert('책방을 삭제하지 못했습니다. Supabase 권한(RLS)을 확인해 주세요.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#F7F3EE] text-[#2E2620] font-sans">
      {/* 사이드바 */}
      <aside className="w-80 bg-[#EFE9E1] border-r border-[#DFD5C7] flex flex-col">
        {/* 브랜드 헤더 */}
        <div className="p-5 border-b border-[#DFD5C7] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#6B4F3A] text-[#FAF7F2] flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#2E2620]">북살롱</h1>
              <p className="text-xs text-[#7B6B5B]">우리들의 작은 책방</p>
            </div>
          </div>
          <button
            onClick={() => setShowNewRoomModal(true)}
            className="p-2 rounded-lg bg-[#6B4F3A] text-white hover:bg-[#573F2E] transition"
            title="새 책방 만들기"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* 검색창 */}
        <div className="p-3 border-b border-[#DFD5C7]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8C7A68] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="책 제목 또는 저자 검색..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#FAF7F2] border border-[#DFD5C7] focus:outline-none focus:border-[#6B4F3A]"
            />
          </div>
        </div>

        {/* 탭: 진행 중 / 보관됨 */}
        <div className="grid grid-cols-2 p-2 gap-1 border-b border-[#DFD5C7]">
          <button
            onClick={() => setActiveTab('active')}
            className={`py-2 text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 ${
              activeTab === 'active'
                ? 'bg-[#6B4F3A] text-white'
                : 'text-[#6D5D4E] hover:bg-[#E5DBD0]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            진행 중
          </button>
          <button
            onClick={() => setActiveTab('archived')}
            className={`py-2 text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 ${
              activeTab === 'archived'
                ? 'bg-[#6B4F3A] text-white'
                : 'text-[#6D5D4E] hover:bg-[#E5DBD0]'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            보관됨
          </button>
        </div>

        {/* 책방 목록 */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {isLoading ? (
            <p className="text-center text-xs text-[#8C7A68] py-8">
              책방을 불러오는 중...
            </p>
          ) : filteredRooms.length === 0 ? (
            <p className="text-center text-xs text-[#8C7A68] py-8">
              {activeTab === 'active'
                ? '진행 중인 책방이 없습니다.'
                : '보관된 책방이 없습니다.'}
            </p>
          ) : (
            filteredRooms.map((room) => (
              <button
                key={room.id}
                onClick={() => setSelectedRoomId(room.id)}
                className={`w-full text-left p-3 rounded-lg transition ${
                  selectedRoom?.id === room.id
                    ? 'bg-[#FAF7F2] border border-[#CBBBA6] shadow-xs'
                    : 'hover:bg-[#E7DED3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#2E2620] truncate">
                    {room.title}
                  </span>
                  {room.isArchived && (
                    <Lock className="w-3 h-3 text-[#8C7A68] shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[#7B6B5B] mt-0.5 truncate">{room.author}</p>
                <p className="text-[11px] text-[#9A8A78] mt-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {room.meetingDate}
                </p>
              </button>
            ))
          )}
        </div>

        {/* 하단 프로필 버튼 */}
        <div className="p-3 border-t border-[#DFD5C7]">
          <button
            onClick={() => {
              setTempNickname(nickname);
              setShowNicknameModal(true);
            }}
            className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-[#E5DBD0] transition text-left"
          >
            <div className="w-8 h-8 rounded-full bg-[#CBBBA6] text-[#2E2620] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold truncate">
                {nickname || '닉네임 설정'}
              </p>
              <p className="text-[11px] text-[#7B6B5B]">클릭해서 변경</p>
            </div>
          </button>
        </div>
      </aside>

      {/* 메인 채팅 영역 */}
      <main className="flex-1 flex flex-col bg-[#FAF7F2]">
        {selectedRoom ? (
          <>
            {/* 책방 헤더 */}
            <header className="px-6 py-4 border-b border-[#E5DBD0] bg-[#FAF7F2] flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-[#2E2620]">
                    {selectedRoom.title}
                  </h2>
                  <span className="text-sm text-[#7B6B5B]">
                    · {selectedRoom.author}
                  </span>
                  {selectedRoom.isArchived && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#E5DBD0] text-[#5C4E41] font-medium">
                      보관됨
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#6D5D4E] mt-1">
                  {selectedRoom.description}
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleArchive(selectedRoom.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CBBBA6] text-[#4A3B2F] hover:bg-[#EFE9E1] transition"
                >
                  {selectedRoom.isArchived ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      다시 열기
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      보관하기
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRoomToDelete(selectedRoom)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8B4AE] text-[#8E3B32] hover:bg-[#F7E8E6] transition"
                  title="책방 삭제"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  삭제
                </button>
              </div>
            </header>

            {/* 보관 안내 배너 */}
            {selectedRoom.isArchived && (
              <div className="px-6 py-2.5 bg-[#EFE9E1] border-b border-[#DFD5C7] text-xs text-[#5C4E41] flex items-center gap-2">
                <Lock className="w-3.5 h-3.5" />
                이 책방은 보관된 읽기 전용 상태입니다. 지난 대화를 언제든 열람할 수
                있으며, 다시 열기를 누르면 대화를 이어갈 수 있습니다.
              </div>
            )}

            {/* 메시지 목록 */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {selectedRoom.messages.map((msg) => {
                const isMine = msg.sender === nickname;
                const isSystem = msg.sender === '안내';

                if (isSystem) {
                  return (
                    <div key={msg.id} className="text-center my-2">
                      <span className="inline-block text-xs px-3 py-1 rounded-full bg-[#EFE9E1] text-[#6D5D4E]">
                        {msg.text}
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-xs text-[#7B6B5B] mb-1 px-1">
                      {msg.sender}
                    </span>
                    <div
                      className={`flex items-end gap-2 max-w-[70%] ${
                        isMine ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <div
                        className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed space-y-2 ${
                          isMine
                            ? 'bg-[#6B4F3A] text-white rounded-tr-sm'
                            : 'bg-[#EFE9E1] text-[#2E2620] rounded-tl-sm'
                        }`}
                      >
                        {msg.imageUrl && (
                          <a
                            href={msg.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-xl"
                          >
                            <img
                              src={msg.imageUrl}
                              alt="채팅 첨부 사진"
                              className="max-h-72 w-auto max-w-full object-cover rounded-xl"
                              loading="lazy"
                            />
                          </a>
                        )}
                        {msg.text && (
                          <p className="whitespace-pre-wrap break-words">
                            {renderTextWithLinks(msg.text, isMine)}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] text-[#9A8A78] shrink-0">
                        {msg.time}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* 메시지 입력창 */}
            <form
              onSubmit={handleSendMessage}
              className="p-4 border-t border-[#E5DBD0] bg-[#FAF7F2] space-y-2.5"
            >
              {previewUrl && (
                <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[#EFE9E1] border border-[#DFD5C7] w-fit">
                  <img
                    src={previewUrl}
                    alt="첨부 미리보기"
                    className="w-14 h-14 rounded-lg object-cover"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#2E2620] max-w-44 truncate">
                      {selectedFile?.name}
                    </p>
                    <p className="text-[#7B6B5B]">전송 시 함께 올라갑니다</p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="p-1 rounded-full hover:bg-[#DFD5C7] text-[#5C4E41]"
                    title="사진 선택 취소"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={selectedRoom.isArchived || isSubmitting}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={selectedRoom.isArchived || isSubmitting}
                  className="p-2.5 rounded-xl border border-[#DFD5C7] bg-white text-[#5C4E41] hover:bg-[#EFE9E1] disabled:opacity-40 transition"
                  title="사진 첨부"
                >
                  <Image className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  disabled={selectedRoom.isArchived || isSubmitting}
                  placeholder={
                    selectedRoom.isArchived
                      ? '보관된 책방에서는 메시지를 보낼 수 없습니다.'
                      : '책에 대한 생각, 링크, 사진과 함께 감상을 나눠보세요...'
                  }
                  className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A] disabled:bg-[#EFE9E1] disabled:text-[#8C7A68]"
                />
                <button
                  type="submit"
                  disabled={
                    selectedRoom.isArchived ||
                    (!messageInput.trim() && !selectedFile) ||
                    isSubmitting
                  }
                  className="p-2.5 rounded-xl bg-[#6B4F3A] text-white hover:bg-[#573F2E] disabled:opacity-40 transition"
                  title={isSubmitting ? '전송 중...' : '전송'}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[#8C7A68] text-sm">
            왼쪽에서 책방을 선택하거나 새 책방을 만들어 주세요.
          </div>
        )}
      </main>

      {/* 닉네임 설정 모달 */}
      {showNicknameModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveNickname}
            className="bg-[#FAF7F2] border border-[#DFD5C7] rounded-2xl p-6 w-full max-w-sm shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#2E2620]">북살롱 입장</h3>
            <p className="text-xs text-[#7B6B5B] mt-1">
              채팅에서 사용할 닉네임을 입력해 주세요.
            </p>
            <input
              type="text"
              value={tempNickname}
              onChange={(e) => setTempNickname(e.target.value)}
              placeholder="예: 서연, 민지"
              autoFocus
              className="w-full mt-4 px-3.5 py-2.5 text-sm rounded-lg border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A]"
            />
            <button
              type="submit"
              className="w-full mt-4 py-2.5 rounded-lg bg-[#6B4F3A] text-white text-sm font-semibold hover:bg-[#573F2E] transition"
            >
              시작하기
            </button>
          </form>
        </div>
      )}

      {/* 새 책방 만들기 모달 */}
      {showNewRoomModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleCreateRoom}
            className="bg-[#FAF7F2] border border-[#DFD5C7] rounded-2xl p-6 w-full max-w-md shadow-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#2E2620]">새 책방 만들기</h3>
              <button
                type="button"
                onClick={() => setShowNewRoomModal(false)}
                className="text-[#7B6B5B] hover:text-[#2E2620]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A3B2F] mb-1">
                  책 제목 *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="예: 채식주의자"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A3B2F] mb-1">
                  저자
                </label>
                <input
                  type="text"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="예: 한강"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A3B2F] mb-1">
                  모임 날짜
                </label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A3B2F] mb-1">
                  발제문 / 책 소개
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="함께 이야기 나누고 싶은 질문이나 소개를 적어주세요."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD5C7] bg-white focus:outline-none focus:border-[#6B4F3A] resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowNewRoomModal(false)}
                className="px-4 py-2 rounded-lg text-sm border border-[#DFD5C7] text-[#5C4E41] hover:bg-[#EFE9E1]"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-sm bg-[#6B4F3A] text-white font-semibold hover:bg-[#573F2E] disabled:opacity-50"
              >
                책방 열기
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 책방 삭제 확인 모달 */}
      {roomToDelete && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FAF7F2] border border-[#DFD5C7] rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-[#2E2620]">책방 삭제</h3>
            <p className="text-xs text-[#6D5D4E] mt-2 leading-relaxed">
              《{roomToDelete.title}》 책방과 안의 대화 내용이 모두 삭제됩니다.
              되돌릴 수 없습니다.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setRoomToDelete(null)}
                className="px-4 py-2 rounded-lg text-sm border border-[#DFD5C7] text-[#5C4E41] hover:bg-[#EFE9E1]"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => handleDeleteRoom(roomToDelete.id)}
                className="px-4 py-2 rounded-lg text-sm bg-[#8E3B32] text-white font-semibold hover:bg-[#732E27] disabled:opacity-50"
              >
                {isDeleting ? '삭제 중...' : '삭제하기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}