import { Injectable, Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

interface ExamRoomPayload {
  examId: string;
}

interface ScanEventPayload {
  id: string;
  examId: string;
  examSheetId: string | null;
  status: string;
  scannedAt: string | null;
}

interface GradeEventPayload {
  id: string;
  examId: string;
  examSheetId: string;
  score: string;
  maxScore: string;
  percentage: number;
  reviewedAt: string | null;
}

@Injectable()
@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: true,
    credentials: false,
  },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  handleConnection(client: Socket): void {
    this.logger.debug(`Socket connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  @SubscribeMessage('exam.subscribe')
  subscribeToExam(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ExamRoomPayload,
  ): { ok: true; room: string } {
    const room = this.getExamRoom(payload.examId);
    void client.join(room);

    return {
      ok: true,
      room,
    };
  }

  @SubscribeMessage('exam.unsubscribe')
  unsubscribeFromExam(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ExamRoomPayload,
  ): { ok: true; room: string } {
    const room = this.getExamRoom(payload.examId);
    void client.leave(room);

    return {
      ok: true,
      room,
    };
  }

  emitScanCreated(payload: ScanEventPayload): void {
    this.server.emit('scan.created', payload);
    this.server
      .to(this.getExamRoom(payload.examId))
      .emit('scan.created', payload);
  }

  emitScanReviewed(payload: ScanEventPayload): void {
    this.server.emit('scan.reviewed', payload);
    this.server
      .to(this.getExamRoom(payload.examId))
      .emit('scan.reviewed', payload);
  }

  emitGradeGenerated(payload: GradeEventPayload): void {
    this.server.emit('grade.generated', payload);
    this.server
      .to(this.getExamRoom(payload.examId))
      .emit('grade.generated', payload);
  }

  private getExamRoom(examId: string): string {
    return `exam:${examId}`;
  }
}
