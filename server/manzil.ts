// Chegaralar uchun tarmoq manzili. IPv6 da bitta uyga butun /64 beriladi, shuning uchun faqat shu qismi olinadi:
// aks holda bir odam manzilini almashtirib, chegarani cheksiz aylanib o'tardi.
import { isIPv4, isIPv6 } from 'node:net';

export function network(raw: string): string {
  const ip = raw.split('%')[0].trim().toLowerCase(), old = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/);
  if (old && isIPv4(old[1])) return old[1];
  if (!isIPv6(ip)) return 'nomalum';
  const [head, tail] = ip.split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : 8 - left.length - right.reduce((n, x) => n + (x.includes('.') ? 2 : 1), 0);
  return [...left, ...Array<string>(Math.max(0, gap)).fill('0'), ...right].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':') + '::/64';
}
