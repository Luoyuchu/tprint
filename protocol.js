"use strict";

const M1Raster = (() => {
  const headWidth = 384;
  const headRowBytes = headWidth / 8; // 48 bytes per 384-dot printhead row
  const maxBlockBytes = 1024;
  const DOTS_PER_MM = 8;
  const LZO_HASH_BITS = 13;
  const LZO_HASH_SIZE = 1 << LZO_HASH_BITS; // 8192 entries (reused across calls)
  const lzoDict = new Int32Array(LZO_HASH_SIZE);

  /**
   * Pack an RGBA image into a full 384-dot (48-byte/row) 1-bit raster buffer
   * for `1B 61 00` (left-aligned) printing on HPRT M1.
   *
   * M1's paper tray is right-referenced against printhead dot ~383, so
   * `alignMode = "right"` (default) places narrower rolls flush-right
   * (`padLeft = 384 - width`) to align physically centered on the sticker.
   *
   * @param {Uint8ClampedArray|Uint8Array} rgba
   * @param {number} width
   * @param {number} height
   * @param {{ alignMode?: "right"|"center"|"left", offsetXMm?: number, offsetYMm?: number }} [options]
   */
  function rasterize(rgba, width, height, options = {}) {
    if (!Number.isInteger(width) || width < 1 || width > headWidth ||
        !Number.isInteger(height) || height < 1 || height > 640 ||
        rgba.length !== width * height * 4) {
      throw new RangeError("标签像素尺寸无效");
    }

    const opts = options && typeof options === "object" ? options : {};
    const alignMode =
      opts.alignMode === "center" || opts.alignMode === "left" ? opts.alignMode : "right";
    const offsetXMm = Number.isFinite(Number(opts.offsetXMm)) ? Number(opts.offsetXMm) : 0;
    const offsetYMm = Number.isFinite(Number(opts.offsetYMm)) ? Number(opts.offsetYMm) : 0;

    const basePadLeft =
      alignMode === "right"
        ? headWidth - width
        : alignMode === "center"
          ? Math.round((headWidth - width) / 2)
          : 0;
    const shiftX = basePadLeft + Math.round(offsetXMm * DOTS_PER_MM);
    const shiftY = Math.round(offsetYMm * DOTS_PER_MM);
    const outHeight = Math.min(640, Math.max(1, height + shiftY));

    const rowBytes = headRowBytes;
    const bytes = new Uint8Array(rowBytes * outHeight);

    const srcYStart = Math.max(0, -shiftY);
    const srcYEnd = Math.min(height, outHeight - shiftY);
    const srcXStart = Math.max(0, -shiftX);
    const srcXEnd = Math.min(width, headWidth - shiftX);

    for (let y = srcYStart; y < srcYEnd; y++) {
      const dstY = y + shiftY;
      const dstRowOff = dstY * rowBytes;
      const srcRowOff = y * width;
      for (let x = srcXStart; x < srcXEnd; x++) {
        const index = (srcRowOff + x) * 4;
        const alpha = rgba[index + 3] / 255;
        const luma = rgba[index] * 0.299 + rgba[index + 1] * 0.587 + rgba[index + 2] * 0.114;
        if (luma * alpha + 255 * (1 - alpha) < 170) {
          const dstX = x + shiftX;
          bytes[dstRowOff + (dstX >> 3)] |= 0x80 >> (dstX & 7);
        }
      }
    }

    return {
      bytes,
      rowBytes,
      height: outHeight,
      width: headWidth,
      alignMode,
      shiftX,
      shiftY,
    };
  }

  // A single literal run followed by the LZO1X end marker.
  function lzoLiteral(bytes) {
    const n = bytes.length;
    if (n === 0) {
      return Uint8Array.of(0x11, 0, 0);
    }
    const prefix = [];
    if (n <= 238) {
      prefix.push(17 + n);
    } else {
      prefix.push(0);
      let remaining = n - 18;
      while (remaining > 255) {
        prefix.push(0);
        remaining -= 255;
      }
      prefix.push(remaining);
    }
    const result = new Uint8Array(prefix.length + n + 3);
    result.set(prefix);
    result.set(bytes, prefix.length);
    result.set([0x11, 0, 0], result.length - 3);
    return result;
  }

  function pushLitLength(out, count, isFirst) {
    if (isFirst) {
      if (count <= 238) {
        out.push(17 + count);
      } else {
        out.push(0);
        let rem = count - 18;
        while (rem > 255) {
          out.push(0);
          rem -= 255;
        }
        out.push(rem);
      }
    } else if (count <= 18) {
      out.push(count - 3);
    } else {
      out.push(0);
      let rem = count - 18;
      while (rem > 255) {
        out.push(0);
        rem -= 255;
      }
      out.push(rem);
    }
  }

  /**
   * Pure-JS LZO1X-1 compressor compatible with miniLZO `lzo1x_decompress` /
   * `lzo1x_decompress_safe`. Falls back to `lzoLiteral` if incompressible.
   */
  function lzoCompress(bytes) {
    const n = bytes.length;
    if (n < 8) {
      return lzoLiteral(bytes);
    }

    const literalLen =
      n <= 238 ? 1 + n + 3 : 2 + Math.floor((n - 19) / 255) + n + 3;

    lzoDict.fill(-1);
    const out = [];
    let ii = 0;
    let firstLiteral = true;

    const hash4 = (pos) => {
      const v =
        bytes[pos] |
        (bytes[pos + 1] << 8) |
        (bytes[pos + 2] << 16) |
        (bytes[pos + 3] << 24);
      return ((Math.imul(v, 0x1824429d) >>> (32 - LZO_HASH_BITS)) & (LZO_HASH_SIZE - 1));
    };

    // Seed hash table with index 0 so RLE runs (m_off = 1, e.g. blank white rows)
    // match immediately starting at ip = 1.
    lzoDict[hash4(0)] = 0;

    let ip = 1;
    const ipLimit = n - 4;

    while (ip <= ipLimit) {
      const h = hash4(ip);
      const mPos = lzoDict[h];
      lzoDict[h] = ip;

      if (
        mPos < 0 ||
        ip - mPos > 0xbfff ||
        bytes[mPos] !== bytes[ip] ||
        bytes[mPos + 1] !== bytes[ip + 1] ||
        bytes[mPos + 2] !== bytes[ip + 2] ||
        bytes[mPos + 3] !== bytes[ip + 3]
      ) {
        ip++;
        continue;
      }

      const mOff = ip - mPos;
      let mLen = 4;
      while (ip + mLen < n && bytes[mPos + mLen] === bytes[ip + mLen]) {
        mLen++;
      }

      // Emit pending literal run [ii..ip)
      const litCount = ip - ii;
      if (firstLiteral) {
        // Initial literal run: 1..238 uses (17 + count), >238 uses 0-extended run.
        // Note: count >= 1 is guaranteed because ip starts at 1 and ii = 0.
        pushLitLength(out, litCount, true);
        for (let k = ii; k < ip; k++) out.push(bytes[k]);
        firstLiteral = false;
      } else if (litCount >= 4) {
        pushLitLength(out, litCount, false);
        for (let k = ii; k < ip; k++) out.push(bytes[k]);
      } else if (litCount > 0) {
        // Patch the previous match token's 2-bit trailing-literal slot (ip[-2] & 3).
        out[out.length - 2] |= litCount;
        for (let k = ii; k < ip; k++) out.push(bytes[k]);
      }

      // Emit match token (M2, M3, or M4) with trailing_lit bits = 0.
      if (mLen <= 8 && mOff <= 0x0800) {
        const off = mOff - 1;
        out.push(((mLen - 1) << 5) | ((off & 7) << 2));
        out.push(off >> 3);
      } else if (mOff <= 0x4000) {
        const off = mOff - 1;
        if (mLen <= 33) {
          out.push(32 | (mLen - 2));
        } else {
          out.push(32);
          let rem = mLen - 33;
          while (rem > 255) {
            out.push(0);
            rem -= 255;
          }
          out.push(rem);
        }
        out.push((off & 63) << 2);
        out.push(off >> 6);
      } else {
        const off = mOff - 0x4000;
        const hiBit = (off & 0x4000) >> 11;
        if (mLen <= 9) {
          out.push(16 | hiBit | (mLen - 2));
        } else {
          out.push(16 | hiBit);
          let rem = mLen - 9;
          while (rem > 255) {
            out.push(0);
            rem -= 255;
          }
          out.push(rem);
        }
        out.push((off & 63) << 2);
        out.push((off >> 6) & 0xff);
      }

      ip += mLen;
      ii = ip;

      // Keep hash table warm near end of match for consecutive patterns.
      if (ip <= ipLimit && ip >= 2) {
        lzoDict[hash4(ip - 2)] = ip - 2;
        lzoDict[hash4(ip - 1)] = ip - 1;
      }

      // Early exit if already no smaller than literal-only encoding.
      if (out.length + (n - ii) + 3 >= literalLen) {
        return lzoLiteral(bytes);
      }
    }

    if (firstLiteral) {
      return lzoLiteral(bytes);
    }

    const tail = n - ii;
    if (tail >= 4) {
      pushLitLength(out, tail, false);
      for (let k = ii; k < n; k++) out.push(bytes[k]);
    } else if (tail > 0) {
      out[out.length - 2] |= tail;
      for (let k = ii; k < n; k++) out.push(bytes[k]);
    }

    out.push(0x11, 0, 0);

    if (out.length >= literalLen) {
      return lzoLiteral(bytes);
    }
    return Uint8Array.from(out);
  }

  function printCommands({ bytes, rowBytes, height }) {
    // Always left-align (1B 61 00) on the full 384-dot printhead;
    // horizontal positioning & calibration are baked into the 48 B/row raster.
    const commands = [Uint8Array.of(0x1b, 0x61, 0x00)];
    const rowsPerBlock = Math.max(1, Math.floor(maxBlockBytes / rowBytes));
    for (let row = 0; row < height; row += rowsPerBlock) {
      const rows = Math.min(rowsPerBlock, height - row);
      const data = lzoCompress(bytes.subarray(row * rowBytes, (row + rows) * rowBytes));
      const frame = new Uint8Array(12 + data.length);
      frame.set([0x1d, 0x76, 0x30, 0x30]);
      const header = new DataView(frame.buffer);
      header.setUint16(4, rowBytes, true);
      header.setUint16(6, rows, true);
      header.setUint32(8, data.length, true);
      frame.set(data, 12);
      commands.push(frame);
    }
    // Advance to the next gap on die-cut labels.
    commands.push(Uint8Array.of(0x1d, 0x66, 0xc0, 0x03));
    return commands;
  }

  function concatCommands(commands) {
    let total = 0;
    for (let i = 0; i < commands.length; i++) {
      total += commands[i].length;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < commands.length; i++) {
      merged.set(commands[i], offset);
      offset += commands[i].length;
    }
    return merged;
  }

  function cmdGetConcentration() {
    return Uint8Array.of(0x1d, 0x67, 0x65, 0x74, 0x63); // 1D "getc" -> 1 byte (35..95)
  }

  function cmdSetConcentration(level) {
    const clamped = Math.min(95, Math.max(35, Math.round(Number(level) || 75)));
    return Uint8Array.of(0x1d, 0x73, 0x65, 0x74, 0x63, clamped); // 1D "setc" n -> "OK" / "NG"
  }

  function cmdGetBattery() {
    return Uint8Array.of(0x1d, 0x67, 0x65, 0x74, 0x76); // 1D "getv" -> 1 byte %
  }

  function cmdGetStatus() {
    return Uint8Array.of(0x1b, 0x12, 0x73); // 1B 12 73 -> 17-byte status reply
  }

  function cmdGetDeviceInfo() {
    return Uint8Array.of(0x1b, 0x12, 0x64); // 1B 12 64 -> 143-byte device info reply
  }

  function parseStatus(input) {
    if (!input) return null;
    const bytes =
      input instanceof Uint8Array
        ? input
        : ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : input instanceof ArrayBuffer
            ? new Uint8Array(input)
            : null;
    if (!bytes || bytes.length < 8) return null;
    const statusCode = bytes[0] | (bytes[1] << 8);
    const battery = bytes[3] <= 100 ? bytes[3] : null;
    const concentration = bytes[6];
    const paperType = bytes[7];
    const tempC = bytes.length > 12 ? bytes[12] : null;
    return {
      statusCode,
      ok: statusCode === 0,
      battery,
      concentration,
      paperType,
      paper: paperType === 0 ? "continuous" : "gap",
      tempC,
    };
  }

  return {
    rasterize,
    printCommands,
    concatCommands,
    lzoCompress,
    lzoLiteral,
    headWidth,
    maxBlockBytes,
    cmdGetConcentration,
    cmdSetConcentration,
    cmdGetBattery,
    cmdGetStatus,
    cmdGetDeviceInfo,
    parseStatus,
  };
})();
