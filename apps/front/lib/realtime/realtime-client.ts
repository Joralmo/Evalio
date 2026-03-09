import { publicEnv } from "@/lib/env";
import { io, type Socket } from "socket.io-client";

export interface ScanRealtimeEvent {
  id: string;
  examId: string;
  examSheetId: string | null;
  status: string;
  scannedAt: string | null;
}

export interface GradeRealtimeEvent {
  id: string;
  examId: string;
  examSheetId: string;
  score: string;
  maxScore: string;
  percentage: number;
  reviewedAt: string | null;
}

const apiPathSuffixPattern = /\/api\/?$/;

export function resolveRealtimeUrl(): string {
  return publicEnv.apiUrl.replace(apiPathSuffixPattern, "");
}

export function createRealtimeSocket(): Socket {
  return io(`${resolveRealtimeUrl()}/realtime`, {
    reconnection: true,
    timeout: 5000,
    transports: ["websocket", "polling"],
  });
}
