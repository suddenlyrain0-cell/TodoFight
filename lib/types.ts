export type UserProfile = {
  uid: string;
  name: string;
  points: number;
  streak: number;
  streakShield: number;
  roomId?: string;
};

export type Room = {
  id: string;
  name: string;
  password: string;
  createdAt: number;
};

export type Todo = {
  id: string;
  title: string;
  done: boolean;
  difficulty?: Difficulty;
  userId: string;
  userName: string;
  roomId: string;
  dateKey: string;
  routineId?: string;
  pointAwarded?: boolean;
  createdAt: number;
};

export type Routine = {
  id: string;
  title: string;
  difficulty?: Difficulty;
  userId: string;
  userName: string;
  roomId: string;
  active: boolean;
  createdAt: number;
};

export type Difficulty = 'easy' | 'normal' | 'hard';

export type ChatMessage = {
  id: string;
  roomId: string;
  text: string;
  type: 'user' | 'system';
  userId?: string;
  userName?: string;
  createdAt: number;
};
