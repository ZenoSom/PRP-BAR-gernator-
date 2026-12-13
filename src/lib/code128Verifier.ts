/**
 * ISO/IEC 15417 Code 128 independent binary decoder & checksum verifier.
 * Verifies that any encoded 1/0 module bitstring produced by JsBarcode
 * decodes back to the exact human-readable serial number with a valid
 * modulo-103 check character and stop pattern.
 */

// Official ISO/IEC 15417 11-module patterns for symbol values 0..105
// plus the 13-module STOP pattern at index 106.
const CODE128_PATTERNS: readonly string[] = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011',
];

const PATTERN_TO_VALUE = new Map<string, number>();
CODE128_PATTERNS.forEach((pattern, idx) => {
  PATTERN_TO_VALUE.set(pattern, idx);
});

const STOP_PATTERN = CODE128_PATTERNS[106];

export interface Code128DecodeResult {
  valid: boolean;
  checksumValid: boolean;
  decodedText: string | null;
  error?: string;
}

export function decodeAndVerifyCode128(binary: string): Code128DecodeResult {
  if (!binary || binary.length < 35) {
    return { valid: false, checksumValid: false, decodedText: null, error: 'Binary stream too short' };
  }

  if (!binary.endsWith(STOP_PATTERN)) {
    return { valid: false, checksumValid: false, decodedText: null, error: 'Missing Code 128 stop symbol' };
  }

  const body = binary.slice(0, binary.length - STOP_PATTERN.length);
  if (body.length % 11 !== 0) {
    return { valid: false, checksumValid: false, decodedText: null, error: 'Invalid module count' };
  }

  const symbolCount = body.length / 11;
  if (symbolCount < 2) {
    return { valid: false, checksumValid: false, decodedText: null, error: 'Missing start or checksum symbol' };
  }

  const values: number[] = [];
  for (let i = 0; i < symbolCount; i++) {
    const chunk = body.slice(i * 11, (i + 1) * 11);
    const val = PATTERN_TO_VALUE.get(chunk);
    if (val === undefined || val === 106) {
      return { valid: false, checksumValid: false, decodedText: null, error: `Unknown symbol at position ${i}` };
    }
    values.push(val);
  }

  const startCode = values[0];
  if (startCode !== 103 && startCode !== 104 && startCode !== 105) {
    return { valid: false, checksumValid: false, decodedText: null, error: 'Invalid Code 128 start symbol' };
  }

  const providedChecksum = values[values.length - 1];
  const dataValues = values.slice(1, values.length - 1);

  let weightedSum = startCode;
  for (let i = 0; i < dataValues.length; i++) {
    weightedSum += dataValues[i] * (i + 1);
  }
  const expectedChecksum = weightedSum % 103;
  const checksumValid = providedChecksum === expectedChecksum;

  if (!checksumValid) {
    return {
      valid: false,
      checksumValid: false,
      decodedText: null,
      error: `Checksum mismatch (expected ${expectedChecksum}, got ${providedChecksum})`,
    };
  }

  let mode: 'A' | 'B' | 'C' = startCode === 103 ? 'A' : startCode === 104 ? 'B' : 'C';
  let shiftOnce = false;
  let output = '';

  for (let i = 0; i < dataValues.length; i++) {
    const v = dataValues[i];
    const activeMode: 'A' | 'B' | 'C' = shiftOnce
      ? mode === 'A'
        ? 'B'
        : 'A'
      : mode;

    if (shiftOnce) {
      shiftOnce = false;
    }

    if (activeMode === 'C') {
      if (v <= 99) {
        output += v.toString().padStart(2, '0');
      } else if (v === 100) {
        mode = 'B';
      } else if (v === 101) {
        mode = 'A';
      } else if (v === 102) {
        // FNC1
      } else {
        return { valid: false, checksumValid, decodedText: null, error: `Invalid Code C value ${v}` };
      }
    } else if (activeMode === 'B') {
      if (v <= 94) {
        output += String.fromCharCode(v + 32);
      } else if (v === 98) {
        shiftOnce = true;
      } else if (v === 99) {
        mode = 'C';
      } else if (v === 101) {
        mode = 'A';
      } else if (v === 95 || v === 96 || v === 97 || v === 100 || v === 102) {
        // Control / FNC codes
      } else {
        return { valid: false, checksumValid, decodedText: null, error: `Invalid Code B value ${v}` };
      }
    } else {
      // Mode A
      if (v <= 63) {
        output += String.fromCharCode(v + 32);
      } else if (v <= 95) {
        output += String.fromCharCode(v - 64);
      } else if (v === 98) {
        shiftOnce = true;
      } else if (v === 99) {
        mode = 'C';
      } else if (v === 100) {
        mode = 'B';
      } else if (v === 96 || v === 97 || v === 101 || v === 102) {
        // Control / FNC codes
      } else {
        return { valid: false, checksumValid, decodedText: null, error: `Invalid Code A value ${v}` };
      }
    }
  }

  return {
    valid: true,
    checksumValid: true,
    decodedText: output,
  };
}
