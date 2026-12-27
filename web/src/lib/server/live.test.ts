import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

import { LiveWords } from './live.ts';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen = () => {};
  onclose = () => {};
  onmessage: (event: { data: string }) => void = () => {};
  constructor() {
    FakeSocket.all.push(this);
  }
  send(message: unknown) {
    this.sent.push(typeof message === 'string' ? message : 'audio');
  }
  connect() {
    this.readyState = 1;
    this.onopen();
  }
  close() {
    this.readyState = 3;
    this.onclose();
  }
  words(phrase: number, text: string) {
    this.onmessage({ data: JSON.stringify({ phrase, text }) });
  }
}
globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;

const audio = new Int16Array(1600);
let heard: [number, string][];
let live: LiveWords;

beforeEach(() => {
  FakeSocket.all = [];
  heard = [];
  live = new LiveWords((id, text) => heard.push([id, text]), 'ws://test');
});

test('audio from before the connection is ready is kept, in order', () => {
  live.begin(7, audio);
  live.add(audio);
  const [socket] = FakeSocket.all;
  assert.deepEqual(socket.sent, []);
  socket.connect();
  live.end();
  live.add(audio);
  assert.deepEqual(socket.sent, ['start', 'audio', 'audio', 'stop']);
  socket.words(1, 'Khana');
  assert.deepEqual(heard, [[7, 'Khana']]);
  live.close();
});

test('a lost connection comes back with the next phrase, and counts from 1 again', () => {
  live.begin(1, audio);
  FakeSocket.all[0].connect();
  FakeSocket.all[0].close();
  live.add(audio);
  live.end();
  assert.equal(FakeSocket.all.length, 1);
  live.begin(2, audio);
  FakeSocket.all[1].connect();
  FakeSocket.all[1].words(1, 'Chai');
  FakeSocket.all[0].words(1, 'Old');
  assert.deepEqual(heard, [[2, 'Chai']]);
  live.close();
});

test('it moves to a new connection before the limit, but not in the middle of a phrase', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  live.begin(1, audio);
  FakeSocket.all[0].connect();
  mock.timers.tick(241_000);
  assert.equal(FakeSocket.all.length, 1);
  live.end();
  mock.timers.tick(1000);
  assert.equal(FakeSocket.all.length, 2);
  assert.equal(FakeSocket.all[0].readyState, 3);
  live.close();
  mock.timers.tick(300_000);
  assert.equal(FakeSocket.all.length, 2);
  mock.timers.reset();
});

test('without an address nothing connects', () => {
  const off = new LiveWords(() => {}, undefined);
  off.open();
  off.begin(1, audio);
  off.add(audio);
  off.end();
  assert.equal(FakeSocket.all.length, 0);
});
