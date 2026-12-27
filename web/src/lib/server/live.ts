import type { Samples } from '@/lib/audio/pcm';

/** Where live words come from. `next.config.ts` works it out from the server's address. */
const LIVE_URL = process.env.LIVE_URL;

// The server's host ends every connection after 5 minutes, so move to a new one before that.
const REFRESH_MS = 240_000;

/**
 * Sends audio to the server while someone talks, and hands over the words heard so far. If
 * anything here fails, the only thing lost is seeing the words early.
 */
export class LiveWords {
  private readonly url: string | undefined;
  private readonly onWords: (id: number, text: string) => void;
  private socket: WebSocket | null = null;
  private refresh: ReturnType<typeof setTimeout> | undefined;
  private talking = false;
  /** Everything for the server that was ready before the connection was. */
  private waiting: (string | Samples)[] = [];
  /** The phrases sent on this connection. The server counts them from 1. */
  private ids: number[] = [];

  constructor(onWords: (id: number, text: string) => void, url = LIVE_URL) {
    this.onWords = onWords;
    this.url = url;
  }

  /** Connects early, so the first words don't wait for it. */
  open() {
    if (this.socket || !this.url) return;
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.waiting = [];
    this.ids = [];
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.waiting.forEach((message) => socket.send(message));
      this.waiting = [];
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) return;
      const { phrase, text } = JSON.parse(data);
      this.onWords(this.ids[phrase - 1], text);
    };
    // The next phrase connects again.
    socket.onclose = () => {
      if (this.socket === socket) this.close();
    };
    this.refresh = setTimeout(() => this.renew(), REFRESH_MS);
  }

  close() {
    clearTimeout(this.refresh);
    const { socket } = this;
    this.socket = null;
    this.talking = false;
    this.waiting = [];
    socket?.close();
  }

  /** Starts a phrase, with the audio from just before it. */
  begin(id: number, samples: Samples) {
    this.open();
    if (!this.socket) return;
    this.talking = true;
    this.ids.push(id);
    this.send('start');
    this.send(samples);
  }

  add(samples: Samples) {
    if (this.talking) this.send(samples);
  }

  end() {
    if (this.talking) this.send('stop');
    this.talking = false;
  }

  private send(message: string | Samples) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(message);
    else this.waiting.push(message);
  }

  private renew() {
    if (this.talking) {
      this.refresh = setTimeout(() => this.renew(), 1000);
      return;
    }
    this.close();
    this.open();
  }
}
