import type { FrustrationPattern } from '../types.js';

export const patterns: FrustrationPattern[] = [
  // explicit — direct expressions of dissatisfaction
  { regex: /不對|錯了|又錯|搞什麼|有沒有在聽|聽不懂/u, type: 'explicit', weight: 0.7 },
  { regex: /廢話|沒用|白痴|智障|垃圾/u, type: 'explicit', weight: 0.9 },
  { regex: /你(到底|究竟)(在|有沒有)/u, type: 'explicit', weight: 0.75 },
  { regex: /做(的|得)(也)?太(差|爛|糟)/u, type: 'explicit', weight: 0.8 },
  { regex: /看不懂(你|嗎)|什麼(東西|鬼)/u, type: 'explicit', weight: 0.7 },

  // abandonment — giving up signals
  { regex: /算了|不用了|我自己來|別管了/u, type: 'abandonment', weight: 0.8 },
  { regex: /放棄|懶得|不想(再|繼續)/u, type: 'abandonment', weight: 0.7 },

  // escalation — increasing frustration markers
  { regex: /我(已經|都)(說了|講了|提過)/u, type: 'escalation', weight: 0.6 },
  { regex: /第[三四五六七八九十\d]+次/u, type: 'escalation', weight: 0.7 },
  { regex: /再(說|講|問)(一|１)次/u, type: 'escalation', weight: 0.6 },
  { regex: /怎麼(還是|又|一直)/u, type: 'escalation', weight: 0.5 },

  // repetition support markers (lower weight, used in conjunction)
  { regex: /一樣(的)?問題|同樣(的)?錯/u, type: 'repetition', weight: 0.5 },
];

// Positive signals that should decay frustration
export const positivePatterns: RegExp[] = [
  /謝謝|感謝|不錯|好的|對了|可以|讚|很好|太好了|完美/u,
  /沒問題|了解|OK|ok|Ok/u,
];
