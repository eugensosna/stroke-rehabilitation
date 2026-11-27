export interface Brick {
  x: number
  y: number
  width: number
  height: number
  color: string
}

export interface Paddle {
  x: number
  y: number
  width: number
  height: number
  dx: number
}

export interface Ball {
  x: number
  y: number
  width: number
  height: number
  speed: number
  dx: number
  dy: number
}

export interface GameState {
  playing: boolean
  bricks: Brick[]
}

export interface Point2D {
  x: number;
  y: number;
  timestamp: number; // in milliseconds
}


export interface Point3D {
  x: number;
  y: number;
  z: number;
  timestamp: number; // in milliseconds
}


export interface MotionResult {
  startPoint: Point2D;
  endPoint: Point2D;
  durationMs: number;
  distance: number;       // movement length
  speed: number;          // speed (distance / durationMs)
}

// Movement sent to the server. Coordinates are normalised (0..1).
export interface GameMotionRecord {
  startOffsetMs: number; // offset from the session start
  durationMs: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface GameSessionRequest {
  gameName: string;
  start: string; // ISO-8601
  durationMs: number;
  motions: GameMotionRecord[];
}

export interface GameSessionResponse {
  id: number;
  gameName: string;
  start: string;
  duration: number; // seconds
  motionsCount: number;
  totalDistance: number;
  averageDistance: number;
  maxDistance: number;
  averageSpeed: number;
  maxSpeed: number;
}

// Save status of the game session statistics shown to the user
export interface SaveStatus {
  type: 'info' | 'success' | 'error';
  text: string;
}
