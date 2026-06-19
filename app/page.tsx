'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { LucideIcon } from 'lucide-react';
import { onAuthStateChanged, signInAnonymously, signOut, User } from 'firebase/auth';
import {
  CalendarDays,
  Check,
  Circle,
  Home,
  Info,
  LogOut,
  Medal,
  MessageCircle,
  Plus,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import { ChatMessage, Difficulty, Routine, Todo, UserProfile } from '@/lib/types';
import { getDateKey, getYesterdayKey } from '@/lib/date';

const START_POINTS = 1000;
const todayKey = getDateKey();
const yesterdayKey = getYesterdayKey();
const todayLabel = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
}).format(new Date());

const yesterdayDate = new Date();
yesterdayDate.setDate(yesterdayDate.getDate() - 1);
const yesterdayLabel = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
}).format(yesterdayDate);

type Tab = 'home' | 'chat' | 'shop';

const tabItems = [
  { id: 'home', label: '오늘', icon: Home },
  { id: 'chat', label: '채팅', icon: MessageCircle },
  { id: 'shop', label: '상점', icon: ShoppingBag },
] as const;

function handleSnapshotError(error: unknown) {
  if (typeof error === 'object' && error && 'code' in error && error.code === 'permission-denied') return;
  console.error(error);
}

function getRoutineTodoId(routineId: string, dateKey: string) {
  return `${routineId}_${dateKey}`;
}

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roomName, setRoomName] = useState('');
  const [tab, setTab] = useState<Tab>('home');
  const [todos, setTodos] = useState<Todo[]>([]);
  const [yesterdayTodos, setYesterdayTodos] = useState<Todo[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedMember, setSelectedMember] = useState<UserProfile | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isSettlementOpen, setIsSettlementOpen] = useState(false);
  const [brandTapCount, setBrandTapCount] = useState(0);
  const [celebratingTodoId, setCelebratingTodoId] = useState<string | null>(null);
  const [milestoneToast, setMilestoneToast] = useState<MilestoneToastData | null>(null);

  useEffect(() => {
    let profileUnsub: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        await signInAnonymously(auth);
        return;
      }
      setUser(u);
      const savedName = localStorage.getItem('todo-room-name') || '';
      const profileRef = doc(db, 'profiles', u.uid);
      await setDoc(
        profileRef,
        {
          uid: u.uid,
          name: savedName || '익명',
          points: START_POINTS,
          streak: 0,
          streakShield: 0,
        },
        { merge: true },
      );
      profileUnsub?.();
      profileUnsub = onSnapshot(
        profileRef,
        (snap) => setProfile(snap.data() as UserProfile),
        handleSnapshotError,
      );
    });
    return () => {
      profileUnsub?.();
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!profile?.roomId) return;

    const roomUnsub = onSnapshot(
      doc(db, 'rooms', profile.roomId),
      (snap) => {
        const data = snap.data();
        setRoomName(data?.name || '방');
      },
      handleSnapshotError,
    );

    const todoQ = query(collection(db, 'todos'), where('roomId', '==', profile.roomId), where('dateKey', '==', todayKey));
    const todoUnsub = onSnapshot(
      todoQ,
      (snap) => setTodos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Todo)),
      handleSnapshotError,
    );

    const yesterdayTodoQ = query(collection(db, 'todos'), where('roomId', '==', profile.roomId), where('dateKey', '==', yesterdayKey));
    const yesterdayTodoUnsub = onSnapshot(
      yesterdayTodoQ,
      (snap) => setYesterdayTodos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Todo)),
      handleSnapshotError,
    );

    const routineQ = query(collection(db, 'routines'), where('roomId', '==', profile.roomId), where('userId', '==', profile.uid));
    const routineUnsub = onSnapshot(
      routineQ,
      (snap) => setRoutines(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Routine)),
      handleSnapshotError,
    );

    const memberQ = query(collection(db, 'profiles'), where('roomId', '==', profile.roomId));
    const memberUnsub = onSnapshot(
      memberQ,
      (snap) => setMembers(snap.docs.map((d) => d.data() as UserProfile)),
      handleSnapshotError,
    );

    const chatQ = query(collection(db, 'messages'), where('roomId', '==', profile.roomId), orderBy('createdAt', 'desc'), limit(50));
    const chatUnsub = onSnapshot(
      chatQ,
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatMessage).reverse()),
      handleSnapshotError,
    );

    return () => {
      roomUnsub();
      todoUnsub();
      yesterdayTodoUnsub();
      routineUnsub();
      memberUnsub();
      chatUnsub();
    };
  }, [profile?.roomId]);

  const myTodos = useMemo(() => todos.filter((t) => t.userId === user?.uid), [todos, user?.uid]);
  const myProgress = getProgress(myTodos);
  const memberProgress = (uid: string) => getProgress(todos.filter((t) => t.userId === uid));

  useEffect(() => {
    if (!user || !profile?.roomId || !routines.length) return;

    routines
      .filter((routine) => routine.active)
      .filter((routine) => !todos.some((todo) => todo.routineId === routine.id && todo.dateKey === todayKey))
      .forEach((routine) => {
        setDoc(doc(db, 'todos', getRoutineTodoId(routine.id, todayKey)), {
          title: routine.title,
          done: false,
          difficulty: routine.difficulty || 'normal',
          userId: user.uid,
          userName: profile.name,
          roomId: profile.roomId,
          dateKey: todayKey,
          routineId: routine.id,
          pointAwarded: false,
          createdAt: Date.now(),
        });
      });
  }, [profile?.name, profile?.roomId, routines, todos, user]);

  useEffect(() => {
    if (!profile?.roomId || !members.length || !yesterdayTodos.length) return;
    const storageKey = `check-point-settlement-seen:${profile.roomId}:${todayKey}`;
    if (localStorage.getItem(storageKey)) return;
    setIsSettlementOpen(true);
    localStorage.setItem(storageKey, 'true');
  }, [members.length, profile?.roomId, yesterdayTodos.length]);

  async function joinRoom(name: string, roomNameInput: string, password: string) {
    if (!user || !name.trim() || !roomNameInput.trim() || !password.trim()) return;
    localStorage.setItem('todo-room-name', name.trim());

    const roomsQ = query(collection(db, 'rooms'), where('name', '==', roomNameInput.trim()), where('password', '==', password.trim()), limit(1));
    const found = await getDocs(roomsQ);
    let nextRoomId = found.docs[0]?.id;

    if (!nextRoomId) {
      const roomDoc = await addDoc(collection(db, 'rooms'), {
        name: roomNameInput.trim(),
        password: password.trim(),
        createdAt: Date.now(),
      });
      nextRoomId = roomDoc.id;
    }

    await setDoc(
      doc(db, 'profiles', user.uid),
      {
        uid: user.uid,
        name: name.trim(),
        roomId: nextRoomId,
        points: START_POINTS,
        streak: 0,
        streakShield: 0,
      },
      { merge: true },
    );

    await addSystemMessage(nextRoomId, `${name.trim()}님이 방에 입장했어요.`);
  }

  async function addTodo(title: string, difficulty: Difficulty) {
    if (!user || !profile?.roomId || !title.trim()) return;
    const routineRef = await addDoc(collection(db, 'routines'), {
      title: title.trim(),
      difficulty,
      userId: user.uid,
      userName: profile.name,
      roomId: profile.roomId,
      active: true,
      createdAt: Date.now(),
    });

    await setDoc(doc(db, 'todos', getRoutineTodoId(routineRef.id, todayKey)), {
      title: title.trim(),
      done: false,
      difficulty,
      userId: user.uid,
      userName: profile.name,
      roomId: profile.roomId,
      dateKey: todayKey,
      routineId: routineRef.id,
      pointAwarded: false,
      createdAt: Date.now(),
    });
  }

  async function toggleTodo(todo: Todo) {
    const nextDoneState = !todo.done;
    const shouldAwardPoint = nextDoneState && !todo.pointAwarded;

    await updateDoc(doc(db, 'todos', todo.id), {
      done: nextDoneState,
      ...(shouldAwardPoint ? { pointAwarded: true } : {}),
    });

    if (shouldAwardPoint && user) {
      await updateDoc(doc(db, 'profiles', user.uid), { points: increment(5) });
    }

    if (!todo.done && profile?.roomId) {
      setCelebratingTodoId(todo.id);
      window.setTimeout(() => setCelebratingTodoId(null), 900);
      const nextDone = myTodos.filter((t) => t.done).length + 1;
      const nextProgress = Math.round((nextDone / Math.max(myTodos.length, 1)) * 100);
      if (nextProgress >= 50 && myProgress < 50) {
        showMilestoneToast('50% 달성', '절반을 넘겼어요.');
        await addSystemMessage(profile.roomId, `${profile.name}님이 50%를 넘겼어요.`);
      }
      if (nextProgress === 100) {
        showMilestoneToast('100% 완료', '오늘 할 일을 모두 끝냈어요.');
        await addSystemMessage(profile.roomId, `${profile.name}님이 100% 달성했어요.`);
      }
    }
  }

  function showMilestoneToast(title: string, description: string) {
    setMilestoneToast({ title, description });
    window.setTimeout(() => setMilestoneToast(null), 1400);
  }

  async function buyItem(label: string, price: number) {
    if (!user || !profile || profile.points < price) return;
    await updateDoc(doc(db, 'profiles', user.uid), { points: increment(-price) });
    await addSystemMessage(profile.roomId!, `${profile.name}님이 ${label}을 사용했어요.`);
  }

  function confirmBuyItem(item: ShopItem) {
    setConfirmAction({
      title: `${item.name}을 사용할까요?`,
      description: `${item.longDescription} ${item.price}P가 차감됩니다.`,
      confirmLabel: '사용하기',
      tone: 'default',
      item,
      onConfirm: () => buyItem(item.name, item.price),
    });
  }

  async function sendChat(text: string) {
    if (!profile?.roomId || !user || !text.trim()) return;
    await addDoc(collection(db, 'messages'), {
      roomId: profile.roomId,
      text: text.trim(),
      type: 'user',
      userId: user.uid,
      userName: profile.name,
      createdAt: Date.now(),
    });
  }

  async function addSystemMessage(targetRoomId: string, text: string) {
    await addDoc(collection(db, 'messages'), {
      roomId: targetRoomId,
      text,
      type: 'system',
      createdAt: Date.now(),
    });
  }

  async function logout() {
    localStorage.removeItem('todo-room-name');
    setSelectedMember(null);
    setMessages([]);
    setMembers([]);
    setTodos([]);
    setYesterdayTodos([]);
    setRoutines([]);
    setProfile(null);
    setUser(null);
    await signOut(auth);
  }

  function confirmLogout() {
    setConfirmAction({
      title: '나가시겠어요?',
      description: '이 기기의 현재 익명 세션을 종료하고 입장 화면으로 돌아갑니다.',
      confirmLabel: '나가기',
      tone: 'danger',
      onConfirm: logout,
    });
  }

  function handleBrandTap() {
    setBrandTapCount((count) => {
      const nextCount = count + 1;
      if (nextCount >= 5) {
        setIsSettlementOpen(true);
        return 0;
      }
      window.setTimeout(() => setBrandTapCount(0), 1200);
      return nextCount;
    });
  }

  if (!profile?.roomId) return <Onboarding onJoin={joinRoom} />;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={handleBrandTap}>
          <div className="brand-icon"><Check size={18} strokeWidth={2.5} /></div>
          <div>
            <strong>Check Point</strong>
          </div>
        </button>

        <nav className="side-nav" aria-label="주요 화면">
          {tabItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              <Icon size={19} strokeWidth={2.1} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <button className="logout-button" onClick={confirmLogout}>
          <LogOut size={18} />
          <span>나가기</span>
        </button>
      </aside>

      <section className="detail">
        <header className="topbar">
          <div>
            <p className="eyebrow">{roomName}</p>
            <h1 className="title">{todayLabel}</h1>
          </div>
          <div className="top-actions">
            <div className="duo-pill" aria-label="스트릭">
              <span>스트릭</span>
              <strong>{profile.streak ?? 0}</strong>
            </div>
          </div>
        </header>

        <section className="status-grid" aria-label="내 상태">
          <div className="status-tile primary">
            <span>진행률</span>
            <strong>{myProgress}%</strong>
          </div>
          <div className="status-tile">
            <span>포인트</span>
            <strong>{profile.points ?? START_POINTS}P</strong>
            <button className="info-button" aria-label="정산 룰 보기" onClick={() => setIsRulesOpen(true)}>
              <Info size={16} />
            </button>
          </div>
        </section>

      {tab === 'home' && (
        <section className="view-stack">
          <div className="stories" aria-label="룸 멤버">
            {members.map((m) => (
              <button key={m.uid} className="story" onClick={() => setSelectedMember(m)}>
                <div className="ring" style={{ ['--progress' as string]: `${memberProgress(m.uid)}%` }}>
                  <div className="avatar">{m.name.slice(0, 1)}</div>
                </div>
                <small>{m.name}</small>
              </button>
            ))}
          </div>

          <AddTodo onAdd={addTodo} />
          <ProgressCard title="나의 할 일" progress={myProgress} todos={myTodos} celebratingTodoId={celebratingTodoId} onToggle={toggleTodo} />

          {selectedMember && (
            <div className="sheet-card">
              <div className="row">
                <strong>{selectedMember.name}님의 오늘 할 일</strong>
                <button className="icon-button" aria-label="닫기" onClick={() => setSelectedMember(null)}><X size={18} /></button>
              </div>
              <p className="muted">체크 여부는 숨김 처리됩니다.</p>
              {todos.filter((t) => t.userId === selectedMember.uid).map((t) => (
                <div className="todo static" key={t.id}><Circle size={22} /><span>{t.title}</span></div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'chat' && <Chat messages={messages} currentUserId={user?.uid} onSend={sendChat} />}
      {tab === 'shop' && <Shop points={profile.points ?? START_POINTS} onBuy={confirmBuyItem} />}
      </section>

      <nav className="mobile-nav" aria-label="하단 탭">
        {tabItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            <Icon size={21} strokeWidth={2.1} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {confirmAction && (
        <ConfirmSheet
          action={confirmAction}
          onCancel={() => setConfirmAction(null)}
          onDone={() => setConfirmAction(null)}
        />
      )}
      {isRulesOpen && <RulesSheet onClose={() => setIsRulesOpen(false)} />}
      {isSettlementOpen && (
        <SettlementModal
          members={members}
          todos={yesterdayTodos}
          dateLabel={yesterdayLabel}
          onOpenRules={() => setIsRulesOpen(true)}
          onClose={() => setIsSettlementOpen(false)}
        />
      )}
      {milestoneToast && <MilestoneToast toast={milestoneToast} />}
    </main>
  );
}

type MilestoneToastData = {
  title: string;
  description: string;
};

type ShopItem = {
  name: string;
  price: number;
  shortDescription: string;
  longDescription: string;
  icon: LucideIcon;
};

type ConfirmAction = {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'default' | 'danger';
  item?: ShopItem;
  onConfirm: () => Promise<void> | void;
};

function getProgress(items: Todo[]) {
  if (!items.length) return 0;
  return Math.round((items.filter((t) => t.done).length / items.length) * 100);
}

function MilestoneToast({ toast }: { toast: MilestoneToastData }) {
  return (
    <div className="check-toast" aria-hidden="true">
      <Check size={54} strokeWidth={2.8} />
      <strong>{toast.title}</strong>
      <span>{toast.description}</span>
    </div>
  );
}

function ConfirmSheet({ action, onCancel, onDone }: { action: ConfirmAction; onCancel: () => void; onDone: () => void }) {
  const [isWorking, setIsWorking] = useState(false);

  async function handleConfirm() {
    try {
      setIsWorking(true);
      await action.onConfirm();
      onDone();
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div className="confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
        {action.item && <ItemPreview item={action.item} />}
        <div>
          <h2 id="confirm-title">{action.title}</h2>
          <p>{action.description}</p>
        </div>
        <div className="confirm-actions">
          <button className="confirm-cancel" disabled={isWorking} onClick={onCancel}>취소</button>
          <button className={`confirm-primary ${action.tone === 'danger' ? 'danger' : ''}`} disabled={isWorking} onClick={handleConfirm}>
            {isWorking ? '처리 중...' : action.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemPreview({ item }: { item: ShopItem }) {
  const Icon = item.icon;

  return (
    <div className="item-preview">
      <div className="shop-icon large"><Icon size={42} strokeWidth={2.25} /></div>
      <div>
        <strong>{item.name}</strong>
        <span>{item.price}P</span>
      </div>
    </div>
  );
}

function RulesSheet({ onClose }: { onClose: () => void }) {
  const rules = [
    ['할 일 최초 완료', '+5P', '각 할 일은 하루에 한 번만 완료 보상이 지급됩니다'],
    ['방 1위', '+100P', '어제 완료율이 가장 높은 멤버에게 지급'],
    ['100% 달성', '+50P', '어제 모든 할 일을 완료하면 추가 보너스'],
    ['50% 이하', '-50P', '완료율이 50% 이하이면 패널티'],
    ['0% 또는 할 일 없음', '-100P', '아무것도 완료하지 않았거나 할 일이 없으면 큰 패널티'],
  ];

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="rules-sheet" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}>
        <div className="rules-header">
          <div>
            <h2 id="rules-title">정산 룰</h2>
            <p>현재 정산보드는 실제 반영 전 미리보기입니다.</p>
          </div>
          <button className="icon-button" aria-label="닫기" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="rules-list">
          {rules.map(([title, value, description]) => (
            <div className="rule-row" key={title}>
              <div>
                <strong>{title}</strong>
                <p>{description}</p>
              </div>
              <span className={value.startsWith('+') ? 'plus' : 'minus'}>{value}</span>
            </div>
          ))}
        </div>
        <button className="btn" onClick={onClose}>확인</button>
      </div>
    </div>
  );
}

function Onboarding({ onJoin }: { onJoin: (name: string, roomName: string, password: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  async function handleJoin() {
    setError('');
    if (!name.trim() || !roomName.trim() || !password.trim()) {
      setError('이름, 방 이름, 비밀번호를 모두 입력해주세요.');
      return;
    }

    try {
      setIsJoining(true);
      await onJoin(name, roomName, password);
    } catch (err) {
      console.error(err);
      setError('방 입장에 실패했어요. Firebase Authentication, Firestore Database, 보안 규칙 설정을 확인해주세요.');
    } finally {
      setIsJoining(false);
    }
  }

  return (
    <main className="onboarding-shell">
      <div className="onboarding-card">
        <div className="brand-icon large"><Check size={28} strokeWidth={2.4} /></div>
        <div>
          <p className="eyebrow">Check Point</p>
          <h1 className="title">Check Point</h1>
          <p className="sub">친구와 함께 오늘을 정리하세요.</p>
        </div>
        <div className="field-list">
          <input className="input" placeholder="내 이름" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" placeholder="방 이름 예: 개발팀" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
          <input className="input" placeholder="비밀번호" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={isJoining} onClick={handleJoin}>{isJoining ? '입장 중...' : '방 입장 / 생성'}</button>
      </div>
    </main>
  );
}

const difficultyLabels: Record<Difficulty, string> = {
  easy: '쉬움',
  normal: '보통',
  hard: '어려움',
};

function AddTodo({ onAdd }: { onAdd: (title: string, difficulty: Difficulty) => Promise<void> }) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [isFocused, setIsFocused] = useState(false);
  const [error, setError] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const isExpanded = isFocused;

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!panelRef.current?.contains(event.target as Node)) {
        setIsFocused(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  async function submit() {
    if (!title.trim() || isAdding) return;
    setError('');

    try {
      setIsAdding(true);
      await onAdd(title, difficulty);
      setTitle('');
      setDifficulty('normal');
      setIsFocused(false);
    } catch (err) {
      console.error(err);
      setError('할 일을 추가하지 못했어요. Firebase Rules를 다시 게시했는지 확인해주세요.');
      setIsFocused(true);
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <div className={`add-panel ${isExpanded ? 'expanded' : ''}`} role="group" aria-label="새 할 일" onClick={() => setIsFocused(true)} onFocusCapture={() => setIsFocused(true)} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setIsFocused(false);
    }} ref={panelRef}>
      <div className="add-row">
        <span className="add-icon"><Plus size={18} strokeWidth={2.7} /></span>
        <input placeholder="새로운 할 일" value={title} onFocus={() => setIsFocused(true)} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }} />
        <button className="text-button" disabled={isAdding} onClick={submit}>{isAdding ? '추가 중' : '추가'}</button>
      </div>
      <div className="difficulty-control" aria-label="난이도">
        {(['easy', 'normal', 'hard'] as Difficulty[]).map((level) => (
          <button key={level} className={`${level} ${difficulty === level ? 'active' : ''}`} onClick={() => setDifficulty(level)}>
            {difficultyLabels[level]}
          </button>
        ))}
      </div>
      {error && <p className="add-error">{error}</p>}
    </div>
  );
}

function ProgressCard({
  title,
  progress,
  todos,
  celebratingTodoId,
  onToggle,
}: {
  title: string;
  progress: number;
  todos: Todo[];
  celebratingTodoId: string | null;
  onToggle: (todo: Todo) => void;
}) {
  return (
    <div className="list-card">
      <div className="section-header">
        <div>
          <strong>{title}</strong>
          <span>{todos.length}개 항목 · {progress}% 완료</span>
        </div>
      </div>
      <div className="list">
        {todos.length === 0 && <p className="empty">오늘의 할 일을 추가해보세요.</p>}
        {todos.map((t) => (
          <button className={`todo ${t.done ? 'done' : ''}`} key={t.id} onClick={() => onToggle(t)}>
            <span className="checkbox">{t.done ? <Check size={16} strokeWidth={3} /> : null}</span>
            <span>{t.title}</span>
            <span className={`difficulty-tag ${t.difficulty || 'normal'}`}>{difficultyLabels[t.difficulty || 'normal']}</span>
            {celebratingTodoId === t.id && <TodoBurst />}
          </button>
        ))}
      </div>
    </div>
  );
}

function TodoBurst() {
  return (
    <span className="todo-burst" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, index) => <i key={index} />)}
    </span>
  );
}

type SettlementRow = {
  member: UserProfile;
  total: number;
  done: number;
  progress: number;
  rank: number;
  pointDelta: number;
  notes: string[];
};

function getSettlementRows(members: UserProfile[], todos: Todo[]) {
  const ranked = members
    .map((member) => {
      const memberTodos = todos.filter((todo) => todo.userId === member.uid);
      const done = memberTodos.filter((todo) => todo.done).length;
      const progress = getProgress(memberTodos);

      return {
        member,
        total: memberTodos.length,
        done,
        progress,
      };
    })
    .sort((a, b) => {
      if (b.progress !== a.progress) return b.progress - a.progress;
      if (b.done !== a.done) return b.done - a.done;
      return a.member.name.localeCompare(b.member.name);
    });

  return ranked.map((row, index) => {
    const isWinner = index === 0 && row.total > 0;
    const notes: string[] = [];
    let pointDelta = 0;

    if (isWinner) {
      pointDelta += 100;
      notes.push('방 1위');
    }

    if (row.total === 0 || row.progress === 0) {
      pointDelta -= 100;
      notes.push('0% 패널티');
    } else if (row.progress === 100) {
      pointDelta += 50;
      notes.push('100% 보너스');
    } else if (row.progress <= 50) {
      pointDelta -= 50;
      notes.push('50% 이하 패널티');
    }

    if (!notes.length) notes.push('변동 없음');

    return {
      ...row,
      rank: index + 1,
      pointDelta,
      notes,
    };
  });
}

function SettlementModal({
  members,
  todos,
  dateLabel,
  onOpenRules,
  onClose,
}: {
  members: UserProfile[];
  todos: Todo[];
  dateLabel: string;
  onOpenRules: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop settlement-backdrop" role="presentation" onClick={onClose}>
      <div className="settlement-modal" role="dialog" aria-modal="true" aria-labelledby="settlement-title" onClick={(e) => e.stopPropagation()}>
        <div className="settlement-modal-bar">
          <div>
            <span>Daily Report</span>
            <strong id="settlement-title">어제 정산 결과</strong>
          </div>
          <button className="icon-button" aria-label="닫기" onClick={onClose}><X size={18} /></button>
        </div>
        <SettlementBoard members={members} todos={todos} dateLabel={dateLabel} onOpenRules={onOpenRules} />
      </div>
    </div>
  );
}

function SettlementBoard({ members, todos, dateLabel, onOpenRules }: { members: UserProfile[]; todos: Todo[]; dateLabel: string; onOpenRules: () => void }) {
  const rows = getSettlementRows(members, todos);
  const winner = rows.find((row) => row.rank === 1 && row.total > 0);
  const average = rows.length ? Math.round(rows.reduce((sum, row) => sum + row.progress, 0) / rows.length) : 0;
  const completedCount = rows.filter((row) => row.progress === 100 && row.total > 0).length;

  return (
    <section className="settlement-view">
      <div className="settlement-hero">
        <div>
          <span>어제 정산</span>
          <h2>{dateLabel}</h2>
          <p>현재는 실제 포인트 반영 전 미리보기입니다.</p>
        </div>
        <button className="settlement-medal" aria-label="정산 룰 보기" onClick={onOpenRules}><Medal size={28} /></button>
      </div>

      <div className="settlement-summary">
        <div>
          <span>1위</span>
          <strong>{winner?.member.name || '-'}</strong>
        </div>
        <div>
          <span>평균 완료율</span>
          <strong>{average}%</strong>
        </div>
        <div>
          <span>100% 달성</span>
          <strong>{completedCount}명</strong>
        </div>
      </div>

      <div className="settlement-card">
        <div className="section-header">
          <div>
            <strong>멤버별 결과</strong>
            <span>방 1위 +100P · 100% +50P · 50% 이하 -50P · 0% -100P</span>
          </div>
          <button className="text-button" onClick={onOpenRules}>룰 보기</button>
        </div>
        <div className="settlement-list">
          {rows.length === 0 && <p className="empty">아직 정산할 멤버가 없습니다.</p>}
          {rows.map((row) => (
            <div className="settlement-row" key={row.member.uid}>
              <div className={`rank-badge ${row.rank === 1 ? 'winner' : ''}`}>{row.rank}</div>
              <div className="settlement-main">
                <div className="settlement-title">
                  <strong>{row.member.name}</strong>
                  <span className={row.pointDelta > 0 ? 'plus' : row.pointDelta < 0 ? 'minus' : ''}>
                    {row.pointDelta > 0 ? '+' : ''}{row.pointDelta}P
                  </span>
                </div>
                <div className="settlement-meter"><span style={{ width: `${row.progress}%` }} /></div>
                <p>{row.done}/{row.total}개 완료 · {row.progress}% · {row.notes.join(', ')}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Chat({ messages, currentUserId, onSend }: { messages: ChatMessage[]; currentUserId?: string; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <section className="chat-view">
      <div className="message-list">
        {messages.map((m) => (
          <div key={m.id} className={`message-row ${m.type === 'system' ? 'system' : m.userId === currentUserId ? 'mine' : 'other'}`}>
            {m.type !== 'system' && <span className="message-name">{m.userName}</span>}
            {m.type === 'system' && <span className="message-name">알림</span>}
            <div className="message-bubble">{m.text}</div>
          </div>
        ))}
      </div>
      <div className="message-composer">
        <input placeholder="메시지 입력" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter') { onSend(text); setText(''); }
        }} />
        <button onClick={() => { onSend(text); setText(''); }}>보내기</button>
      </div>
    </section>
  );
}

function Shop({ points, onBuy }: { points: number; onBuy: (item: ShopItem) => void }) {
  const items: ShopItem[] = [
    {
      name: '포인트 방어',
      price: 150,
      shortDescription: '오늘 패널티를 한 번 막아줘요',
      longDescription: '오늘 진행도가 낮아도 포인트 감소를 막는 카드입니다.',
      icon: Shield,
    },
    {
      name: '진행도 보기',
      price: 100,
      shortDescription: '친구의 정확한 완료율을 확인해요',
      longDescription: '친구의 정확한 진행도를 확인하는 카드입니다.',
      icon: Target,
    },
    {
      name: '리벤지',
      price: 200,
      shortDescription: '내일 1위 보상을 두 배로 노려요',
      longDescription: '내일 1위 달성 시 보상이 2배가 되는 카드입니다.',
      icon: Sparkles,
    },
    {
      name: '집중 공격',
      price: 250,
      shortDescription: '친구에게 100% 도전을 보내요',
      longDescription: '친구에게 100% 달성 도전을 거는 카드입니다.',
      icon: ShoppingBag,
    },
  ];
  return (
    <section className="shop-view">
      <div className="shop-section-title">
        <strong>아이템</strong>
      </div>
      <div className="shop-grid">
        {items.map((item) => {
          const Icon = item.icon;
          return (
          <button className="shop-card" disabled={points < item.price} key={item.name} onClick={() => onBuy(item)}>
            <div className="shop-icon"><Icon size={34} strokeWidth={2.25} /></div>
            <div className="shop-copy">
              <strong>{item.name}</strong>
              <p>{item.shortDescription}</p>
              <span className="price-pill">{item.price}P</span>
            </div>
          </button>
          );
        })}
      </div>
    </section>
  );
}
