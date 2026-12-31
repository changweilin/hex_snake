// Fixed-version QR writer for short LAN invite URLs; avoids an external runtime dependency.
const qrInviteConfig = Object.freeze({
  version: 5,
  size: 37,
  dataCodewords: 108,
  ecCodewords: 26,
  mask: 0,
  alignment: Object.freeze([6, 30]),
});

let qrGaloisTables = null;

function textBytes(text) {
  if (typeof TextEncoder !== "undefined") return [...new TextEncoder().encode(text)];
  return [...unescape(encodeURIComponent(text))].map((char) => char.charCodeAt(0));
}

function pushQrBits(bits, value, length) {
  for (let shift = length - 1; shift >= 0; shift -= 1) {
    bits.push((value >>> shift) & 1);
  }
}

function qrGalois() {
  if (qrGaloisTables) return qrGaloisTables;
  const exp = new Array(512).fill(0);
  const log = new Array(256).fill(0);
  let value = 1;
  for (let index = 0; index < 255; index += 1) {
    exp[index] = value;
    log[value] = index;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let index = 255; index < exp.length; index += 1) {
    exp[index] = exp[index - 255];
  }
  qrGaloisTables = { exp, log };
  return qrGaloisTables;
}

function qrGaloisMultiply(left, right) {
  if (!left || !right) return 0;
  const tables = qrGalois();
  return tables.exp[tables.log[left] + tables.log[right]];
}

function qrPolynomialMultiply(left, right) {
  const result = new Array(left.length + right.length - 1).fill(0);
  left.forEach((leftValue, leftIndex) => {
    right.forEach((rightValue, rightIndex) => {
      result[leftIndex + rightIndex] ^= qrGaloisMultiply(leftValue, rightValue);
    });
  });
  return result;
}

function qrGeneratorPolynomial(degree) {
  let result = [1];
  const tables = qrGalois();
  for (let index = 0; index < degree; index += 1) {
    result = qrPolynomialMultiply(result, [1, tables.exp[index]]);
  }
  return result;
}

function qrErrorCorrectionCodewords(dataCodewords) {
  const generator = qrGeneratorPolynomial(qrInviteConfig.ecCodewords);
  const remainder = new Array(qrInviteConfig.ecCodewords).fill(0);
  dataCodewords.forEach((codeword) => {
    const factor = codeword ^ remainder.shift();
    remainder.push(0);
    for (let index = 0; index < remainder.length; index += 1) {
      remainder[index] ^= qrGaloisMultiply(generator[index + 1], factor);
    }
  });
  return remainder;
}

function qrDataCodewords(text) {
  const bytes = textBytes(text);
  const capacityBits = qrInviteConfig.dataCodewords * 8;
  const bits = [];
  if (bytes.length > 255) throw new Error("Invite link is too long for this QR code.");
  pushQrBits(bits, 0b0100, 4);
  pushQrBits(bits, bytes.length, 8);
  bytes.forEach((byte) => pushQrBits(bits, byte, 8));
  if (bits.length > capacityBits) throw new Error("Invite link is too long for this QR code.");
  const terminator = Math.min(4, capacityBits - bits.length);
  for (let index = 0; index < terminator; index += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const codewords = [];
  for (let index = 0; index < bits.length; index += 8) {
    let codeword = 0;
    for (let offset = 0; offset < 8; offset += 1) {
      codeword = (codeword << 1) | bits[index + offset];
    }
    codewords.push(codeword);
  }
  for (let pad = 0xec; codewords.length < qrInviteConfig.dataCodewords; pad ^= 0xfd) {
    codewords.push(pad);
  }
  return codewords;
}

function createQrMatrix() {
  return Array.from({ length: qrInviteConfig.size }, () => new Array(qrInviteConfig.size).fill(false));
}

function setQrFunctionModule(matrix, reserved, x, y, dark) {
  if (x < 0 || y < 0 || x >= qrInviteConfig.size || y >= qrInviteConfig.size) return;
  matrix[y][x] = Boolean(dark);
  reserved[y][x] = true;
}

function drawQrFinder(matrix, reserved, left, top) {
  for (let y = -1; y <= 7; y += 1) {
    for (let x = -1; x <= 7; x += 1) {
      const xx = left + x;
      const yy = top + y;
      const inPattern = x >= 0 && x <= 6 && y >= 0 && y <= 6;
      const dark =
        inPattern &&
        (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
      setQrFunctionModule(matrix, reserved, xx, yy, dark);
    }
  }
}

function drawQrAlignment(matrix, reserved, centerX, centerY) {
  if (reserved[centerY]?.[centerX]) return;
  for (let y = -2; y <= 2; y += 1) {
    for (let x = -2; x <= 2; x += 1) {
      const distance = Math.max(Math.abs(x), Math.abs(y));
      setQrFunctionModule(matrix, reserved, centerX + x, centerY + y, distance === 2 || distance === 0);
    }
  }
}

function qrFormatBits() {
  const errorCorrectionLevel = 1;
  const data = (errorCorrectionLevel << 3) | qrInviteConfig.mask;
  let bits = data << 10;
  const generator = 0x537;
  for (let shift = 14; shift >= 10; shift -= 1) {
    if ((bits >>> shift) & 1) bits ^= generator << (shift - 10);
  }
  return ((data << 10) | bits) ^ 0x5412;
}

function drawQrFormatBits(matrix, reserved) {
  const bits = qrFormatBits();
  const bit = (index) => Boolean((bits >>> index) & 1);
  const size = qrInviteConfig.size;
  for (let index = 0; index <= 5; index += 1) setQrFunctionModule(matrix, reserved, 8, index, bit(index));
  setQrFunctionModule(matrix, reserved, 8, 7, bit(6));
  setQrFunctionModule(matrix, reserved, 8, 8, bit(7));
  setQrFunctionModule(matrix, reserved, 7, 8, bit(8));
  for (let index = 9; index < 15; index += 1) setQrFunctionModule(matrix, reserved, 14 - index, 8, bit(index));
  for (let index = 0; index < 8; index += 1) setQrFunctionModule(matrix, reserved, size - 1 - index, 8, bit(index));
  for (let index = 8; index < 15; index += 1) setQrFunctionModule(matrix, reserved, 8, size - 15 + index, bit(index));
  setQrFunctionModule(matrix, reserved, 8, size - 8, true);
}

function drawQrFunctionPatterns(matrix, reserved) {
  const size = qrInviteConfig.size;
  drawQrFinder(matrix, reserved, 0, 0);
  drawQrFinder(matrix, reserved, size - 7, 0);
  drawQrFinder(matrix, reserved, 0, size - 7);
  for (let index = 8; index < size - 8; index += 1) {
    const dark = index % 2 === 0;
    setQrFunctionModule(matrix, reserved, index, 6, dark);
    setQrFunctionModule(matrix, reserved, 6, index, dark);
  }
  qrInviteConfig.alignment.forEach((centerY) => {
    qrInviteConfig.alignment.forEach((centerX) => drawQrAlignment(matrix, reserved, centerX, centerY));
  });
  drawQrFormatBits(matrix, reserved);
}

function qrMaskApplies(x, y) {
  return (x + y) % 2 === 0;
}

function drawQrCodewords(matrix, reserved, codewords) {
  const bits = [];
  codewords.forEach((codeword) => pushQrBits(bits, codeword, 8));
  const size = qrInviteConfig.size;
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (reserved[y][x]) continue;
        let dark = bitIndex < bits.length ? Boolean(bits[bitIndex]) : false;
        bitIndex += 1;
        if (qrMaskApplies(x, y)) dark = !dark;
        matrix[y][x] = dark;
      }
    }
  }
}

export function createInviteQrSvg(text) {
  const dataCodewords = qrDataCodewords(text);
  const codewords = [...dataCodewords, ...qrErrorCorrectionCodewords(dataCodewords)];
  const matrix = createQrMatrix();
  const reserved = createQrMatrix();
  drawQrFunctionPatterns(matrix, reserved);
  drawQrCodewords(matrix, reserved, codewords);
  const quiet = 4;
  const viewSize = qrInviteConfig.size + quiet * 2;
  const cells = [];
  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) cells.push(`M${x + quiet},${y + quiet}h1v1h-1z`);
    });
  });
  return `<svg viewBox="0 0 ${viewSize} ${viewSize}" role="img" aria-label="加入區域連線 QR Code" xmlns="http://www.w3.org/2000/svg"><rect width="${viewSize}" height="${viewSize}" fill="#fff"/><path d="${cells.join("")}" fill="#000"/></svg>`;
}
