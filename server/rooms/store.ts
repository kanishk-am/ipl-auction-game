import type { RoomRecord } from './roomTypes.js';

/**
 * Storage abstraction so version 1 uses server memory,
 * and Redis/Postgres can be swapped in later without changing auction logic.
 */
export interface RoomStore {
  get(code: string): RoomRecord | undefined;
  set(code: string, room: RoomRecord): void;
  delete(code: string): boolean;
  values(): IterableIterator<RoomRecord>;
  size(): number;
}

export class InMemoryRoomStore implements RoomStore {
  private map = new Map<string, RoomRecord>();

  get(code: string): RoomRecord | undefined {
    return this.map.get(code.toUpperCase());
  }

  set(code: string, room: RoomRecord): void {
    this.map.set(code.toUpperCase(), room);
  }

  delete(code: string): boolean {
    return this.map.delete(code.toUpperCase());
  }

  values(): IterableIterator<RoomRecord> {
    return this.map.values();
  }

  size(): number {
    return this.map.size;
  }
}
