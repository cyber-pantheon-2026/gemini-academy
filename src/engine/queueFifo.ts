import type { RoomId } from '../types';

export type QueueStage =
  | 'walking'
  | 'queuing'
  | 'training'
  | 'examining'
  | 'resting'
  | 'deploying'
  | 'leaving';

export interface QueueCandidate {
  id: number;
  roomId: RoomId;
  stage: QueueStage;
  seatIndex: number;
  benchId?: string;
}

const SEAT_HOLDING_STAGES: ReadonlySet<QueueStage> = new Set([
  'training',
  'examining',
  'resting',
  'deploying',
  'walking',
]);

/**
 * Returns true if this student currently occupies (or is walking directly to) a reserved seat in `roomId`.
 * Matches the exact occupancy semantics of `allocateFifoSeat` 1:1 so active/walking seat holders and
 * queue-head promotion NEVER disagree or deadlock.
 */
export function isHoldingRoomSeat(st: QueueCandidate, roomId: RoomId): boolean {
  return (
    st.roomId === roomId &&
    !st.benchId &&
    st.seatIndex >= 0 &&
    SEAT_HOLDING_STAGES.has(st.stage)
  );
}

/**
 * Counts how many seats in `roomId` are currently occupied or reserved by incoming walking students.
 */
export function countSeatHolders(students: readonly QueueCandidate[], roomId: RoomId): number {
  let count = 0;
  for (const st of students) {
    if (isHoldingRoomSeat(st, roomId)) count += 1;
  }
  return count;
}

/**
 * Strict FIFO seat allocator (universal across Admissions, Classrooms, Dining, Exam & Portal).
 *
 * Anti-Line-Jumping Rule:
 * - If `!fromQueueHead` and ANY peer is already queuing for `roomId`, returns `-1` immediately so a
 *   distant newly-spawned/routed student can NEVER steal an open seat ahead of waiting queue peers.
 * - If `fromQueueHead` is true (or no peer is queuing), returns the lowest unoccupied seat index
 *   `0..cap-1`, or `-1` if all seats are occupied/reserved.
 */
export function allocateFifoSeat(
  students: readonly QueueCandidate[],
  studentId: number,
  roomId: RoomId,
  cap: number,
  fromQueueHead = false
): number {
  if (cap <= 0) return -1;

  if (!fromQueueHead) {
    const hasQueuingPeer = students.some(
      (o) => o.id !== studentId && o.roomId === roomId && o.stage === 'queuing'
    );
    if (hasQueuingPeer) {
      return -1;
    }
  }

  const taken = new Set<number>();
  for (const o of students) {
    if (o.id === studentId) continue;
    if (isHoldingRoomSeat(o, roomId)) {
      taken.add(o.seatIndex);
    }
  }

  for (let i = 0; i < cap; i++) {
    if (!taken.has(i)) return i;
  }
  return -1;
}
