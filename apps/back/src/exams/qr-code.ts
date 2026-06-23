const QR_VERSION_ONE_SIZE = 21;
const QR_DATA_CODEWORDS = 16;
const QR_ERROR_CORRECTION_CODEWORDS = 10;
const QR_MASK_PATTERN = 0;
const QR_FORMAT_MASK = 0x5412;
const QR_FORMAT_POLYNOMIAL = 0x537;
const QR_ERROR_CORRECTION_LEVEL_M = 0b00;
const ALPHANUMERIC_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

type ModuleMatrix = (boolean | null)[][];

const GF_EXP: number[] = Array<number>(512).fill(0);
const GF_LOG: number[] = Array<number>(256).fill(0);

let fieldInitialized = false;

export function buildQrCodeMatrix(value: string): boolean[][] {
  const normalizedValue = value.trim().toUpperCase();
  if (!normalizedValue) {
    throw new Error('El QR requiere un valor no vacío.');
  }
  if (normalizedValue.length > 20) {
    throw new Error(
      'El QR soporta hasta 20 caracteres alfanuméricos en la versión actual.',
    );
  }
  for (const character of normalizedValue) {
    if (!ALPHANUMERIC_CHARSET.includes(character)) {
      throw new Error(
        `El carácter "${character}" no es válido para el QR actual.`,
      );
    }
  }

  const dataCodewords = buildDataCodewords(normalizedValue);
  const errorCodewords = buildErrorCorrectionCodewords(
    dataCodewords,
    QR_ERROR_CORRECTION_CODEWORDS,
  );
  const dataBits = codewordsToBits([...dataCodewords, ...errorCodewords]);
  const modules = createMatrix(QR_VERSION_ONE_SIZE, null);
  const functionModules = createMatrix(QR_VERSION_ONE_SIZE, false);

  placeFunctionPatterns(modules, functionModules);
  placeDataBits(modules, functionModules, dataBits);
  placeFormatBits(modules, functionModules);

  return modules.map((row) =>
    row.map((cell) => {
      if (cell === null) {
        return false;
      }
      return cell;
    }),
  );
}

export function addQrQuietZone(
  matrix: boolean[][],
  quietZoneSize = 2,
): boolean[][] {
  const paddedSize = matrix.length + quietZoneSize * 2;
  const padded = createMatrix<boolean>(paddedSize, false);

  for (let row = 0; row < matrix.length; row += 1) {
    for (let column = 0; column < matrix[row].length; column += 1) {
      padded[row + quietZoneSize][column + quietZoneSize] = matrix[row][column];
    }
  }

  return padded;
}

function buildDataCodewords(value: string): number[] {
  const bits: number[] = [];
  appendBits(bits, 0b0010, 4);
  appendBits(bits, value.length, 9);

  for (let index = 0; index < value.length; index += 2) {
    const firstValue = ALPHANUMERIC_CHARSET.indexOf(value[index]);
    const secondCharacter = value[index + 1];
    if (secondCharacter) {
      const secondValue = ALPHANUMERIC_CHARSET.indexOf(secondCharacter);
      appendBits(bits, firstValue * 45 + secondValue, 11);
    } else {
      appendBits(bits, firstValue, 6);
    }
  }

  const capacityBits = QR_DATA_CODEWORDS * 8;
  const terminatorLength = Math.min(4, capacityBits - bits.length);
  appendBits(bits, 0, terminatorLength);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataCodewords: number[] = [];
  for (let index = 0; index < bits.length; index += 8) {
    let valueByte = 0;
    for (let bitIndex = 0; bitIndex < 8; bitIndex += 1) {
      valueByte = (valueByte << 1) | bits[index + bitIndex];
    }
    dataCodewords.push(valueByte);
  }

  const padBytes: number[] = [0xec, 0x11];
  let padIndex = 0;
  while (dataCodewords.length < QR_DATA_CODEWORDS) {
    dataCodewords.push(padBytes[padIndex % padBytes.length]);
    padIndex += 1;
  }

  return dataCodewords;
}

function appendBits(target: number[], value: number, length: number) {
  for (let shift = length - 1; shift >= 0; shift -= 1) {
    target.push((value >>> shift) & 1);
  }
}

function buildErrorCorrectionCodewords(
  dataCodewords: number[],
  degree: number,
): number[] {
  initializeFieldTables();
  const generator = buildGeneratorPolynomial(degree);
  const remainder: number[] = Array<number>(degree).fill(0);

  for (const value of dataCodewords) {
    const factor = value ^ remainder[0];
    remainder.shift();
    remainder.push(0);

    if (factor === 0) {
      continue;
    }

    for (let index = 0; index < degree; index += 1) {
      remainder[index] ^= multiplyInField(generator[index + 1], factor);
    }
  }

  return remainder;
}

function initializeFieldTables() {
  if (fieldInitialized) {
    return;
  }

  let value = 1;
  for (let index = 0; index < 255; index += 1) {
    GF_EXP[index] = value;
    GF_LOG[value] = index;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }

  for (let index = 255; index < GF_EXP.length; index += 1) {
    GF_EXP[index] = GF_EXP[index - 255];
  }

  fieldInitialized = true;
}

function buildGeneratorPolynomial(degree: number): number[] {
  let polynomial: number[] = [1];
  for (let index = 0; index < degree; index += 1) {
    polynomial = multiplyPolynomials(polynomial, [1, GF_EXP[index]]);
  }
  return polynomial;
}

function multiplyPolynomials(left: number[], right: number[]): number[] {
  const result: number[] = Array<number>(left.length + right.length - 1).fill(
    0,
  );
  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      result[leftIndex + rightIndex] ^= multiplyInField(
        left[leftIndex],
        right[rightIndex],
      );
    }
  }
  return result;
}

function multiplyInField(left: number, right: number): number {
  if (left === 0 || right === 0) {
    return 0;
  }
  return GF_EXP[GF_LOG[left] + GF_LOG[right]];
}

function codewordsToBits(codewords: number[]): number[] {
  const bits: number[] = [];
  for (const codeword of codewords) {
    appendBits(bits, codeword, 8);
  }
  return bits;
}

function placeFunctionPatterns(
  modules: ModuleMatrix,
  functionModules: boolean[][],
) {
  placeFinderPattern(modules, functionModules, 0, 0);
  placeFinderPattern(modules, functionModules, QR_VERSION_ONE_SIZE - 7, 0);
  placeFinderPattern(modules, functionModules, 0, QR_VERSION_ONE_SIZE - 7);

  for (let index = 8; index < QR_VERSION_ONE_SIZE - 8; index += 1) {
    const dark = index % 2 === 0;
    setFunctionModule(modules, functionModules, index, 6, dark);
    setFunctionModule(modules, functionModules, 6, index, dark);
  }

  for (const [x, y] of getFormatPositionsA()) {
    reserveFunctionModule(modules, functionModules, x, y);
  }
  for (const [x, y] of getFormatPositionsB()) {
    reserveFunctionModule(modules, functionModules, x, y);
  }
  setFunctionModule(modules, functionModules, 8, QR_VERSION_ONE_SIZE - 8, true);
}

function placeFinderPattern(
  modules: ModuleMatrix,
  functionModules: boolean[][],
  startX: number,
  startY: number,
) {
  for (let deltaY = -1; deltaY <= 7; deltaY += 1) {
    for (let deltaX = -1; deltaX <= 7; deltaX += 1) {
      const x = startX + deltaX;
      const y = startY + deltaY;
      if (
        x < 0 ||
        y < 0 ||
        x >= QR_VERSION_ONE_SIZE ||
        y >= QR_VERSION_ONE_SIZE
      ) {
        continue;
      }

      const isSeparator =
        deltaX === -1 || deltaX === 7 || deltaY === -1 || deltaY === 7;
      const isBorder =
        deltaX === 0 || deltaX === 6 || deltaY === 0 || deltaY === 6;
      const isCenter = deltaX >= 2 && deltaX <= 4 && deltaY >= 2 && deltaY <= 4;
      setFunctionModule(
        modules,
        functionModules,
        x,
        y,
        !isSeparator && (isBorder || isCenter),
      );
    }
  }
}

function reserveFunctionModule(
  modules: ModuleMatrix,
  functionModules: boolean[][],
  x: number,
  y: number,
) {
  if (functionModules[y][x]) {
    return;
  }
  modules[y][x] = false;
  functionModules[y][x] = true;
}

function setFunctionModule(
  modules: ModuleMatrix,
  functionModules: boolean[][],
  x: number,
  y: number,
  dark: boolean,
) {
  modules[y][x] = dark;
  functionModules[y][x] = true;
}

function placeDataBits(
  modules: ModuleMatrix,
  functionModules: boolean[][],
  dataBits: number[],
) {
  let bitIndex = 0;
  let upward = true;

  for (let column = QR_VERSION_ONE_SIZE - 1; column >= 1; column -= 2) {
    if (column === 6) {
      column -= 1;
    }

    for (let index = 0; index < QR_VERSION_ONE_SIZE; index += 1) {
      const row = upward ? QR_VERSION_ONE_SIZE - 1 - index : index;
      for (let columnOffset = 0; columnOffset < 2; columnOffset += 1) {
        const currentColumn = column - columnOffset;
        if (functionModules[row][currentColumn]) {
          continue;
        }
        const rawBit = bitIndex < dataBits.length ? dataBits[bitIndex] : 0;
        const maskedBit = applyMask(currentColumn, row, rawBit);
        modules[row][currentColumn] = maskedBit === 1;
        bitIndex += 1;
      }
    }

    upward = !upward;
  }
}

function applyMask(x: number, y: number, bit: number): number {
  const invert = (x + y) % 2 === 0;
  return invert ? bit ^ 1 : bit;
}

function placeFormatBits(modules: ModuleMatrix, functionModules: boolean[][]) {
  const formatBits = buildFormatBits(QR_MASK_PATTERN);
  const positionsA = getFormatPositionsA();
  const positionsB = getFormatPositionsB();

  for (let index = 0; index < positionsA.length; index += 1) {
    const [x, y] = positionsA[index];
    setFunctionModule(
      modules,
      functionModules,
      x,
      y,
      getBit(formatBits, index) === 1,
    );
  }

  for (let index = 0; index < positionsB.length; index += 1) {
    const [x, y] = positionsB[index];
    setFunctionModule(
      modules,
      functionModules,
      x,
      y,
      getBit(formatBits, index) === 1,
    );
  }

  setFunctionModule(modules, functionModules, 8, QR_VERSION_ONE_SIZE - 8, true);
}

function buildFormatBits(maskPattern: number): number {
  const formatData = (QR_ERROR_CORRECTION_LEVEL_M << 3) | maskPattern;
  let bits = formatData << 10;
  for (let shift = 14; shift >= 10; shift -= 1) {
    if (((bits >>> shift) & 1) === 1) {
      bits ^= QR_FORMAT_POLYNOMIAL << (shift - 10);
    }
  }
  return ((formatData << 10) | bits) ^ QR_FORMAT_MASK;
}

function getBit(value: number, index: number): number {
  return (value >>> index) & 1;
}

function getFormatPositionsA(): Array<[number, number]> {
  return [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
}

function getFormatPositionsB(): Array<[number, number]> {
  return [
    [QR_VERSION_ONE_SIZE - 1, 8],
    [QR_VERSION_ONE_SIZE - 2, 8],
    [QR_VERSION_ONE_SIZE - 3, 8],
    [QR_VERSION_ONE_SIZE - 4, 8],
    [QR_VERSION_ONE_SIZE - 5, 8],
    [QR_VERSION_ONE_SIZE - 6, 8],
    [QR_VERSION_ONE_SIZE - 7, 8],
    [QR_VERSION_ONE_SIZE - 8, 8],
    [8, QR_VERSION_ONE_SIZE - 7],
    [8, QR_VERSION_ONE_SIZE - 6],
    [8, QR_VERSION_ONE_SIZE - 5],
    [8, QR_VERSION_ONE_SIZE - 4],
    [8, QR_VERSION_ONE_SIZE - 3],
    [8, QR_VERSION_ONE_SIZE - 2],
    [8, QR_VERSION_ONE_SIZE - 1],
  ];
}

function createMatrix<T>(size: number, value: T): T[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => value),
  );
}
