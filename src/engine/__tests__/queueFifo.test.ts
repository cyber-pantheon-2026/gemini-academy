import { describe, expect, it } from 'vitest';
import { allocateFifoSeat, countSeatHolders, type QueueCandidate } from '../queueFifo';

describe('queueFifo — strict FIFO anti-line-jumping & unified seat occupancy', () => {
  it('blocks a newly-spawned distant freshman from stealing an open counter seat when peers are queuing', () => {
    // Counter 0 just became free (previous student finished), student #2 is queuing at slot 0,
    // student #3 is queuing at slot 1, and distant student #99 just spawned on the forest road.
    const students: QueueCandidate[] = [
      { id: 2, roomId: 'admissions', stage: 'queuing', seatIndex: -1 },
      { id: 3, roomId: 'admissions', stage: 'queuing', seatIndex: -1 },
      { id: 99, roomId: 'admissions', stage: 'walking', seatIndex: -1 },
    ];

    // Newcomer (#99, fromQueueHead=false) MUST NOT steal seat 0!
    expect(allocateFifoSeat(students, 99, 'admissions', 1, false)).toBe(-1);

    // Head of queue (#2, fromQueueHead=true) immediately claims seat 0!
    expect(allocateFifoSeat(students, 2, 'admissions', 1, true)).toBe(0);
  });

  it('matches countSeatHolders 1:1 with walking + active seat holders (prevents deadlock)', () => {
    const students: QueueCandidate[] = [
      { id: 1, roomId: 'admissions', stage: 'walking', seatIndex: 0 },
      { id: 2, roomId: 'admissions', stage: 'queuing', seatIndex: -1 },
    ];

    expect(countSeatHolders(students, 'admissions')).toBe(1);
    // Even for the queue head, seat 0 is held by walking student #1 -> returns -1 cleanly
    expect(allocateFifoSeat(students, 2, 'admissions', 1, true)).toBe(-1);

    // Once student #1 finishes and leaves admissions, occupancy drops to 0 and #2 immediately claims seat 0
    students[0] = { id: 1, roomId: 'pretraining', stage: 'walking', seatIndex: 0 };
    expect(countSeatHolders(students, 'admissions')).toBe(0);
    expect(allocateFifoSeat(students, 2, 'admissions', 1, true)).toBe(0);
  });

  it('ignores garden bench resting students so they never block room seats', () => {
    const students: QueueCandidate[] = [
      { id: 10, roomId: 'admissions', stage: 'resting', seatIndex: -1, benchId: 'bench_ne' },
    ];

    expect(countSeatHolders(students, 'admissions')).toBe(0);
    expect(allocateFifoSeat(students, 11, 'admissions', 1, false)).toBe(0);
  });

  it('allocates seats across multi-seat rooms in deterministic lowest-index order without stacking', () => {
    const students: QueueCandidate[] = [
      { id: 1, roomId: 'pretraining', stage: 'training', seatIndex: 0 },
      { id: 2, roomId: 'pretraining', stage: 'walking', seatIndex: 2 },
    ];

    expect(countSeatHolders(students, 'pretraining')).toBe(2);
    expect(allocateFifoSeat(students, 3, 'pretraining', 4, false)).toBe(1);
  });

  it('Hub Master Queue: Queue #0 monitors ALL slots (0..3) and immediately claims whichever counter frees up first', () => {
    // Counters 0, 1, 3 are busy; Counter 2 just freed up! Queue #0 (#10) and Queue #1 (#11) wait in the single Hub queue.
    const students: QueueCandidate[] = [
      { id: 1, roomId: 'admissions', stage: 'training', seatIndex: 0 },
      { id: 2, roomId: 'admissions', stage: 'training', seatIndex: 1 },
      { id: 4, roomId: 'admissions', stage: 'training', seatIndex: 3 },
      { id: 10, roomId: 'admissions', stage: 'queuing', seatIndex: -1 },
      { id: 11, roomId: 'admissions', stage: 'queuing', seatIndex: -1 },
    ];

    expect(countSeatHolders(students, 'admissions')).toBe(3);
    // Hub Queue Head (#10) immediately dispatches straight to the newly freed Counter #2!
    expect(allocateFifoSeat(students, 10, 'admissions', 4, true)).toBe(2);
    // Newcomer (#99) still cannot jump ahead of Hub Queue!
    expect(allocateFifoSeat(students, 99, 'admissions', 4, false)).toBe(-1);
  });
});
