function number(n) {
  const b = Buffer.alloc(4);
  b.writeInt32LE(n);
  return b;
}
function frame(op, ...parts) {
  const b = Buffer.concat(parts);
  const h = Buffer.alloc(3);
  h.writeUInt16LE(b.length + 1);
  h[2] = op;
  return Buffer.concat([h, b]);
}
function nav(tab, index, url) {
  const str = Buffer.from(url),
    pad = Buffer.alloc((4 - (str.length % 4)) % 4);
  const payload = Buffer.concat([
    number(tab),
    number(index),
    number(str.length),
    str,
    pad,
    number(4),
    Buffer.from('Test', 'utf16le'),
  ]);
  return frame(6, number(payload.length), payload);
}
module.exports = function fixture() {
  const group = Buffer.alloc(16, 3);
  return Buffer.concat([
    Buffer.from('SNSS'),
    number(3),
    frame(0, number(1), number(4)),
    nav(4, 0, 'https://example.net/old'),
    nav(4, 1, 'https://example.com/open-tab'),
    frame(7, number(4), number(1)),
    frame(12, number(4), number(1)),
    frame(25, number(4), number(0), group, number(1), number(0)),
    frame(27, number(36), group, number(4), Buffer.from('Work', 'utf16le'), number(1), number(0)),
    nav(6, 0, 'https://example.net/closed'),
    frame(16, number(6)),
    nav(8, 0, 'edge://settings'),
  ]);
};
