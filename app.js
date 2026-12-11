"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const DOTS_PER_MM = M1Templates.DOTS_PER_MM;
  const SERVICE_ID = 0xff00;
  const RX_ID = 0xff01;
  const TX_ID = 0xff02;
  const FLOW_ID = 0xff03;
  const CALIBRATION_KEY = "hprt_m1_calibration_v1";
  const SAFE_ZONE_KEY = "hprt_m1_safe_zone_v1";
  const DEFAULT_CALIBRATION = { alignMode: "right", offsetXMm: 0, offsetYMm: 0 };
  const SAFE_BOTTOM_DOTS = 18; // ~2.25 mm bottom die-cut clip margin after 1D 66 C0 03

  // DOM References
  const connectButton = $("connect");
  const printButton = $("print");
  const testButton = $("test");
  const copiesInput = $("copies");
  const statusPill = $("status");
  const statusText = $("status-text");
  const widthSelect = $("width");
  const heightInput = $("height");

  const viewport = $("viewport");
  const paperSurface = $("paper-surface");
  const labelCanvas = $("label");
  const overlaySvg = $("overlay-svg");
  const handlesLayer = $("handles-layer");
  const inlineEditor = $("inline-editor");
  const hudBadge = $("hud-badge");
  const dropOverlay = $("drop-overlay");
  const rulerTop = $("ruler-top");
  const rulerLeft = $("ruler-left");
  const canvasStats = $("canvas-stats");
  const previewError = $("preview-error");

  const fileImageInput = $("file-image");
  const fileTemplateInput = $("file-template");

  // BLE state
  let printer = null;
  let transmitter = null;
  let receiver = null;
  let flowControl = null;
  let bleBusy = false;
  let printerBattery = null;
  let printerConcentration = null;
  let printerTempC = null;
  let pendingReplyResolve = null;
  let pendingFinishResolve = null;

  // FF03 flow-control state (M1 defaults: 4 credits, 170-byte chunks)
  let flowEnabled = false;
  let flowBurstPhase = false;
  let flowMaxCredits = 4;
  let flowCredits = 4;
  let flowChunkSize = 170;
  let creditWaiters = [];

  // Calibration & Editor state
  function sanitizeCalibration(raw) {
    const mode = raw?.alignMode === "center" || raw?.alignMode === "left" ? raw.alignMode : "right";
    const xRaw = Number(raw?.offsetXMm);
    const yRaw = Number(raw?.offsetYMm);
    const offsetXMm = Number.isFinite(xRaw) ? Math.round(M1Templates.clamp(xRaw, -6, 6) * 2) / 2 : 0;
    const offsetYMm = Number.isFinite(yRaw) ? Math.round(M1Templates.clamp(yRaw, -4, 6) * 2) / 2 : 0;
    return { alignMode: mode, offsetXMm, offsetYMm };
  }

  function loadCalibration() {
    try {
      const raw = localStorage.getItem(CALIBRATION_KEY);
      if (!raw) return { ...DEFAULT_CALIBRATION };
      return sanitizeCalibration(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_CALIBRATION };
    }
  }

  function saveCalibration(cal) {
    try {
      localStorage.setItem(CALIBRATION_KEY, JSON.stringify(cal));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadSafeZoneEnabled() {
    try {
      const v = localStorage.getItem(SAFE_ZONE_KEY);
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  }

  function saveSafeZoneEnabled(enabled) {
    try {
      localStorage.setItem(SAFE_ZONE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage quota errors
    }
  }

  let calibration = loadCalibration();
  let safeZoneEnabled = loadSafeZoneEnabled();
  let doc = M1Templates.loadLastDoc() || M1Templates.buildFreeDoc(40, 30, "汉印 M1\n拖拽 · 缩放 · 倾斜");
  let selectedId = doc.elements[0]?.id || null;
  let hoveredId = null;
  let customTemplates = M1Templates.loadCustomTemplates();
  let lastRenderResult = null;
  let thermalPreview = true;
  let snapEnabled = true;
  let autoFitZoom = true;
  let zoom = 2;
  let snapGuides = [];
  let replacingImageId = null;
  let inlineEditingId = null;

  // Undo / Redo history
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 60;
  let pendingHistoryTimer = null;
  let pendingHistoryBefore = null;

  // Active pointer interaction
  let interaction = null;

  // --- Helpers ---

  function report(message, type = "idle") {
    statusText.textContent = message;
    statusPill.toggleAttribute("data-error", type === "error");
    statusPill.toggleAttribute("data-connected", type === "connected");
  }

  function getSelected() {
    return doc.elements.find((el) => el.id === selectedId) || null;
  }

  function toMm(dots) {
    return Number((dots / DOTS_PER_MM).toFixed(1));
  }

  function fromMm(mm) {
    return Number(mm) * DOTS_PER_MM;
  }

  function pushUndoSnapshot(beforeDoc) {
    undoStack.push(beforeDoc ? M1Templates.cloneDoc(beforeDoc) : M1Templates.cloneDoc(doc));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    updateToolbarButtons();
  }

  function commitChange(mutator) {
    flushPendingHistory();
    const before = M1Templates.cloneDoc(doc);
    mutator();
    pushUndoSnapshot(before);
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  function mutateSoft(mutator) {
    if (!pendingHistoryBefore) {
      pendingHistoryBefore = M1Templates.cloneDoc(doc);
    }
    mutator();
    clearTimeout(pendingHistoryTimer);
    pendingHistoryTimer = setTimeout(() => {
      flushPendingHistory();
    }, 450);
    M1Templates.saveLastDoc(doc);
    renderCanvasOnly();
    syncCellInputsValues();
  }

  function flushPendingHistory() {
    if (pendingHistoryTimer) {
      clearTimeout(pendingHistoryTimer);
      pendingHistoryTimer = null;
    }
    if (pendingHistoryBefore) {
      pushUndoSnapshot(pendingHistoryBefore);
      pendingHistoryBefore = null;
    }
  }

  function undo() {
    flushPendingHistory();
    if (!undoStack.length) return;
    redoStack.push(M1Templates.cloneDoc(doc));
    doc = undoStack.pop();
    if (!doc.elements.some((e) => e.id === selectedId)) {
      selectedId = doc.elements[0]?.id || null;
    }
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  function redo() {
    flushPendingHistory();
    if (!redoStack.length) return;
    undoStack.push(M1Templates.cloneDoc(doc));
    doc = redoStack.pop();
    if (!doc.elements.some((e) => e.id === selectedId)) {
      selectedId = doc.elements[0]?.id || null;
    }
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  // --- BLE Printing (FF03 Credit Flow Control + LZO1X + Calibration) ---

  function updatePrinterControls() {
    const connected = Boolean(printer?.gatt.connected && transmitter);
    connectButton.disabled = bleBusy || !navigator.bluetooth;
    connectButton.textContent = connected ? "断开连接" : "连接打印机";
    printButton.disabled = bleBusy || !connected || !lastRenderResult || lastRenderResult.isEmpty;
    testButton.disabled = bleBusy || !connected || !heightInput.checkValidity();
  }

  function flushCreditWaiters(granted = false) {
    const waiters = creditWaiters;
    creditWaiters = [];
    for (const w of waiters) {
      clearTimeout(w.timer);
      w.resolve(granted);
    }
  }

  function resetBleState() {
    if (receiver) {
      try {
        receiver.removeEventListener("characteristicvaluechanged", onRxNotify);
      } catch {
        // Ignore
      }
    }
    if (flowControl) {
      try {
        flowControl.removeEventListener("characteristicvaluechanged", onFlowNotify);
      } catch {
        // Ignore
      }
    }
    transmitter = null;
    receiver = null;
    flowControl = null;
    printerBattery = null;
    printerConcentration = null;
    printerTempC = null;
    flowEnabled = false;
    flowBurstPhase = false;
    flowMaxCredits = 4;
    flowCredits = 4;
    flowChunkSize = 170;
    flushCreditWaiters(false);
    if (pendingReplyResolve) {
      const resolve = pendingReplyResolve;
      pendingReplyResolve = null;
      resolve(null);
    }
    if (pendingFinishResolve) {
      const resolve = pendingFinishResolve;
      pendingFinishResolve = null;
      resolve(false);
    }
  }

  function onDisconnected(event) {
    if (event.currentTarget !== printer) return;
    resetBleState();
    if (!bleBusy) report("蓝牙已断开");
    updatePrinterControls();
  }

  function onFlowNotify(event) {
    const dv = event.target?.value;
    if (!dv || dv.byteLength < 2) return;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    if (bytes[0] === 0x01) {
      const inc = bytes[1];
      if (inc <= 0) return;
      if (flowBurstPhase) {
        // Initial fresh-link burst (e.g. 01 04): adopt advertised window size
        flowMaxCredits = Math.max(1, inc);
        flowCredits = flowMaxCredits;
      } else {
        if (inc > flowMaxCredits) flowMaxCredits = inc;
        flowCredits = Math.min(flowMaxCredits, flowCredits + inc);
      }
      while (flowCredits > 0 && creditWaiters.length > 0) {
        flowCredits--;
        const waiter = creditWaiters.shift();
        clearTimeout(waiter.timer);
        waiter.resolve(true);
      }
    } else if (bytes[0] === 0x02 && bytes.length >= 3) {
      const announced = bytes[1] | (bytes[2] << 8);
      if (announced >= 20) {
        // Clamp to 170 B (measured BLE radio optimum on M1: fits 2 pkts / 15ms CI)
        flowChunkSize = Math.min(announced, 170);
      }
    }
  }

  function acquireCredit(timeoutMs = 6000) {
    if (!flowEnabled) return Promise.resolve(true);
    if (flowCredits > 0) {
      flowCredits--;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const waiter = {
        resolve,
        timer: setTimeout(() => {
          const idx = creditWaiters.indexOf(waiter);
          if (idx >= 0) creditWaiters.splice(idx, 1);
          resolve(false);
        }, timeoutMs),
      };
      creditWaiters.push(waiter);
    });
  }

  function isDitheringFinish(bytes) {
    if (!bytes || bytes.length < 16) return false;
    const sig = "dithering_finish";
    for (let i = 0; i < sig.length; i++) {
      if (bytes[i] !== sig.charCodeAt(i)) return false;
    }
    return true;
  }

  function onRxNotify(event) {
    const dv = event.target?.value;
    if (!dv || dv.byteLength === 0) return;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    if (isDitheringFinish(bytes)) {
      if (pendingFinishResolve) {
        const resolve = pendingFinishResolve;
        pendingFinishResolve = null;
        resolve(true);
      }
      return;
    }
    if (pendingReplyResolve) {
      const resolve = pendingReplyResolve;
      pendingReplyResolve = null;
      resolve(bytes);
    }
  }

  function createFinishBarrier() {
    let arrived = false;
    let resolver = null;
    pendingFinishResolve = (ok) => {
      arrived = ok;
      if (resolver) {
        const fn = resolver;
        resolver = null;
        fn(ok);
      }
    };
    return {
      wait(timeoutMs = 5000) {
        if (!receiver) return sleep(700).then(() => false);
        if (arrived) return Promise.resolve(true);
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (resolver) {
              resolver = null;
              pendingFinishResolve = null;
              resolve(false);
            }
          }, timeoutMs);
          resolver = (ok) => {
            clearTimeout(timer);
            pendingFinishResolve = null;
            resolve(ok);
          };
        });
      },
      cancel() {
        pendingFinishResolve = null;
      },
    };
  }

  async function writeControlPacket(cmdBytes) {
    if (!transmitter) return;
    if (flowEnabled) {
      await acquireCredit(2500);
    }
    if (transmitter.properties.write) {
      await transmitter.writeValueWithResponse(cmdBytes);
    } else {
      await transmitter.writeValueWithoutResponse(cmdBytes);
    }
  }

  async function queryPrinter(cmdBytes, timeoutMs = 500) {
    if (!transmitter) return null;
    if (!receiver) {
      await writeControlPacket(cmdBytes);
      await sleep(120);
      return null;
    }
    return new Promise(async (resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (pendingReplyResolve === onReply) pendingReplyResolve = null;
        resolve(val);
      };
      const onReply = (bytes) => done(bytes);
      const timer = setTimeout(() => done(null), timeoutMs);
      pendingReplyResolve = onReply;
      try {
        await writeControlPacket(cmdBytes);
      } catch {
        done(null);
      }
    });
  }

  function connectedStatusText() {
    const name = printer?.name || "M1";
    const parts = [`已连接 ${name}`];
    if (Number.isFinite(printerBattery)) parts.push(`电量 ${printerBattery}%`);
    if (Number.isFinite(printerTempC) && printerTempC > 0 && printerTempC < 95) {
      parts.push(`${printerTempC}°C`);
    }
    return parts.join(" · ");
  }

  connectButton.addEventListener("click", async () => {
    if (printer?.gatt.connected) {
      printer.gatt.disconnect();
      resetBleState();
      report("蓝牙已断开");
      updatePrinterControls();
      return;
    }

    bleBusy = true;
    updatePrinterControls();
    report("请在 Chrome 蓝牙列表中选择 M1...");
    try {
      const chosen = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "M1-" }],
        optionalServices: [SERVICE_ID],
      });
      printer?.removeEventListener("gattserverdisconnected", onDisconnected);
      printer = chosen;
      printer.addEventListener("gattserverdisconnected", onDisconnected);
      const server = await printer.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_ID);
      transmitter = await service.getCharacteristic(TX_ID);
      if (!transmitter.properties.write && !transmitter.properties.writeWithoutResponse) {
        throw new Error("该设备没有 M1 所需的蓝牙写入通道。");
      }

      // Subscribe to FF03 flow control FIRST (attach listener BEFORE startNotifications!)
      // On warm reconnects M1 may omit initial 01 04 / 02 aa 00, so default to 4 credits / 170 B
      // and never block waiting for the burst.
      try {
        flowControl = await service.getCharacteristic(FLOW_ID);
        flowMaxCredits = 4;
        flowCredits = 4;
        flowChunkSize = 170;
        flowBurstPhase = true;
        flowControl.addEventListener("characteristicvaluechanged", onFlowNotify);
        await flowControl.startNotifications();
        flowEnabled = true;
        await sleep(150);
        flowBurstPhase = false;
      } catch {
        flowControl = null;
        flowEnabled = false;
        flowBurstPhase = false;
      }

      // Subscribe to FF01 notify channel (status, concentration, dithering_finish)
      try {
        receiver = await service.getCharacteristic(RX_ID);
        receiver.addEventListener("characteristicvaluechanged", onRxNotify);
        await receiver.startNotifications();

        // Prefer 1B 12 73 full status (battery + concentration + tempC); fallback to 1D getv/getc
        const rawStatus = await queryPrinter(M1Raster.cmdGetStatus(), 500);
        const parsed = M1Raster.parseStatus(rawStatus);
        if (parsed) {
          if (Number.isFinite(parsed.battery)) printerBattery = parsed.battery;
          if (Number.isFinite(parsed.concentration) && parsed.concentration >= 35 && parsed.concentration <= 95) {
            printerConcentration = parsed.concentration;
          }
          if (Number.isFinite(parsed.tempC)) printerTempC = parsed.tempC;
        } else {
          const bat = await queryPrinter(M1Raster.cmdGetBattery(), 400);
          if (bat && bat.length > 0 && bat[0] <= 100) {
            printerBattery = bat[0];
          }
          const conc = await queryPrinter(M1Raster.cmdGetConcentration(), 400);
          if (conc && conc.length > 0 && conc[0] >= 35 && conc[0] <= 95) {
            printerConcentration = conc[0];
          }
        }
      } catch {
        receiver = null;
      }
      report(connectedStatusText(), "connected");
    } catch (error) {
      printer?.gatt.disconnect();
      resetBleState();
      if (error.name === "NotFoundError") {
        report("未选择打印机，请确认 M1 已开机并断开手机汉码。");
      } else {
        report(`连接失败：${error.message}`, "error");
      }
    } finally {
      bleBusy = false;
      updatePrinterControls();
    }
  });

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function sendPrintStream(streamBytes, prefix = "") {
    const total = streamBytes.length;
    let offset = 0;
    let useFastNoResp = Boolean(flowEnabled && transmitter.properties.writeWithoutResponse);
    let chunkSize = useFastNoResp ? Math.min(flowChunkSize, 170) : 168;
    let lastReportAt = 0;

    while (offset < total) {
      const end = Math.min(total, offset + chunkSize);
      const chunk = streamBytes.subarray(offset, end);

      if (useFastNoResp) {
        await acquireCredit(6000);
        try {
          await transmitter.writeValueWithoutResponse(chunk);
          offset = end;
        } catch (err) {
          if (flowEnabled) flowCredits = Math.min(flowMaxCredits, flowCredits + 1);
          if (!printer?.gatt.connected) throw err;
          // Graceful fallback if host MTU rejects oversized WriteWithoutResponse
          useFastNoResp = false;
          chunkSize = Math.min(chunkSize, 168);
          continue;
        }
      } else {
        if (flowEnabled) {
          await acquireCredit(6000);
        }
        try {
          if (transmitter.properties.write) {
            await transmitter.writeValueWithResponse(chunk);
          } else {
            await transmitter.writeValueWithoutResponse(chunk);
          }
          offset = end;
        } catch (err) {
          if (flowEnabled) flowCredits = Math.min(flowMaxCredits, flowCredits + 1);
          if (!printer?.gatt.connected || chunkSize <= 20) throw err;
          // Last-resort ATT minimum MTU fallback (20 B)
          chunkSize = 20;
          continue;
        }
      }

      const now = performance.now();
      if (offset >= total || now - lastReportAt >= 120) {
        lastReportAt = now;
        const pct = Math.min(100, Math.round((offset / total) * 100));
        report(`${prefix}高速发送 ${pct}%`, "connected");
      }
    }
  }

  async function printLabel(isTest) {
    if (bleBusy || !transmitter || !printer?.gatt.connected) return;
    closeInlineEditor(true);
    bleBusy = true;
    updatePrinterControls();

    const copies = isTest ? 1 : M1Templates.clamp(Math.round(Number(copiesInput.value) || 1), 1, 20);
    copiesInput.value = String(copies);

    try {
      const result = isTest
        ? M1Renderer.renderTestLabel(doc.paper)
        : M1Renderer.renderDocument(doc, { thermalPreview: true });
      if (!result || result.isEmpty) {
        report("标签为空白，没有可打印内容。", "error");
        return;
      }

      // Apply hardware concentration cleanly BEFORE starting print stream (never mid-label)
      const targetConc = M1Templates.clamp(Math.round(Number(doc.concentration) || 75), 35, 95);
      if (!isTest && printerConcentration !== targetConc) {
        const reply = await queryPrinter(M1Raster.cmdSetConcentration(targetConc), 450);
        if (!reply || (reply[0] === 0x4f && reply[1] === 0x4b)) {
          printerConcentration = targetConc;
        }
      }

      // Pack exact 0/255 thermal preview canvas into calibrated 384-dot (48 B/row) stream
      const rgba = result.canvas
        .getContext("2d", { willReadFrequently: true })
        .getImageData(0, 0, result.widthDots, result.heightDots).data;
      const calibratedRaster = M1Raster.rasterize(rgba, result.widthDots, result.heightDots, calibration);
      const commands = M1Raster.printCommands(calibratedRaster);
      const streamBytes = M1Raster.concatCommands(commands);

      for (let copy = 1; copy <= copies; copy++) {
        const prefix = copies > 1 ? `第 ${copy}/${copies} 张 · ` : "";
        const finishBarrier = createFinishBarrier();
        try {
          report(`${prefix}准备发送 (${(streamBytes.length / 1024).toFixed(1)} KB)`, "connected");
          await sendPrintStream(streamBytes, prefix);
          report(copy < copies ? `第 ${copy}/${copies} 张打印中，等待走纸完成...` : "打印出纸中...", "connected");
          await finishBarrier.wait(5000);
        } finally {
          finishBarrier.cancel();
        }
      }

      // Refresh status opportunistically after print (updates battery/tempC)
      if (receiver && printer?.gatt.connected) {
        const postStatus = M1Raster.parseStatus(await queryPrinter(M1Raster.cmdGetStatus(), 400));
        if (postStatus) {
          if (Number.isFinite(postStatus.battery)) printerBattery = postStatus.battery;
          if (Number.isFinite(postStatus.tempC)) printerTempC = postStatus.tempC;
        }
      }

      report(
        copies > 1 ? `已打印 ${copies} 张 · ${connectedStatusText()}` : `打印完成 · ${connectedStatusText()}`,
        "connected"
      );
    } catch (error) {
      printer?.gatt.disconnect();
      resetBleState();
      report(`发送中断，请重启打印机后重连：${error.message}`, "error");
    } finally {
      bleBusy = false;
      renderCanvasOnly();
      updatePrinterControls();
    }
  }

  printButton.addEventListener("click", () => printLabel(false));
  testButton.addEventListener("click", () => printLabel(true));

  // --- Zoom & Rulers ---

  function computeFitZoom() {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const availW = Math.max(200, viewport.clientWidth - 96);
    const availH = Math.max(180, viewport.clientHeight - 96);
    const scale = Math.min(availW / widthDots, availH / heightDots);
    return M1Templates.clamp(Number(scale.toFixed(2)), 0.75, 3.4);
  }

  function applyZoom() {
    if (autoFitZoom) {
      zoom = computeFitZoom();
    }
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const dispW = Math.round(widthDots * zoom);
    const dispH = Math.round(heightDots * zoom);

    paperSurface.style.width = `${dispW}px`;
    paperSurface.style.height = `${dispH}px`;
    labelCanvas.style.width = `${dispW}px`;
    labelCanvas.style.height = `${dispH}px`;

    $("zoom-fit").textContent = `${Math.round(zoom * 100)}%`;
    drawRulers(widthDots, heightDots, dispW, dispH);
    renderOverlayAndHandles();
  }

  function drawRulers(widthDots, heightDots, dispW, dispH) {
    const dpr = window.devicePixelRatio || 1;
    const thickness = 22;

    // Top ruler
    rulerTop.style.width = `${dispW}px`;
    rulerTop.style.height = `${thickness}px`;
    rulerTop.width = Math.round(dispW * dpr);
    rulerTop.height = Math.round(thickness * dpr);
    const tctx = rulerTop.getContext("2d");
    tctx.scale(dpr, dpr);
    tctx.clearRect(0, 0, dispW, thickness);
    tctx.strokeStyle = "#C4B5BC";
    tctx.fillStyle = "#5F606A";
    tctx.font = "600 9.5px system-ui, sans-serif";
    tctx.textAlign = "center";
    tctx.textBaseline = "top";

    const maxMmX = widthDots / DOTS_PER_MM;
    const labelStepX = zoom >= 1.7 ? 5 : 10;
    for (let mm = 0; mm <= maxMmX; mm++) {
      const x = Math.round(mm * DOTS_PER_MM * zoom) + 0.5;
      const isMajor = mm % labelStepX === 0;
      const isMid = mm % 5 === 0;
      const tickH = isMajor ? 9 : isMid ? 6 : 4;
      tctx.beginPath();
      tctx.moveTo(x, thickness);
      tctx.lineTo(x, thickness - tickH);
      tctx.stroke();
      if (isMajor && mm > 0 && x < dispW - 10) {
        tctx.fillText(String(mm), x, 2);
      }
    }

    // Left ruler
    rulerLeft.style.width = `${thickness}px`;
    rulerLeft.style.height = `${dispH}px`;
    rulerLeft.width = Math.round(thickness * dpr);
    rulerLeft.height = Math.round(dispH * dpr);
    const lctx = rulerLeft.getContext("2d");
    lctx.scale(dpr, dpr);
    lctx.clearRect(0, 0, thickness, dispH);
    lctx.strokeStyle = "#C4B5BC";
    lctx.fillStyle = "#5F606A";
    lctx.font = "600 9.5px system-ui, sans-serif";
    lctx.textAlign = "center";
    lctx.textBaseline = "middle";

    const maxMmY = heightDots / DOTS_PER_MM;
    const labelStepY = zoom >= 1.7 ? 5 : 10;
    for (let mm = 0; mm <= maxMmY; mm++) {
      const y = Math.round(mm * DOTS_PER_MM * zoom) + 0.5;
      const isMajor = mm % labelStepY === 0;
      const isMid = mm % 5 === 0;
      const tickW = isMajor ? 9 : isMid ? 6 : 4;
      lctx.beginPath();
      lctx.moveTo(thickness, y);
      lctx.lineTo(thickness - tickW, y);
      lctx.stroke();
      if (isMajor && mm > 0 && y < dispH - 8) {
        lctx.save();
        lctx.translate(7, y);
        lctx.rotate(-Math.PI / 2);
        lctx.fillText(String(mm), 0, 0);
        lctx.restore();
      }
    }
  }

  // --- Rendering ---

  function renderCanvasOnly() {
    try {
      if (!heightInput.checkValidity()) {
        throw new Error("纸高应为 20 至 80 毫米。");
      }
      lastRenderResult = M1Renderer.renderDocument(doc, {
        targetCanvas: labelCanvas,
        thermalPreview,
        onAsyncImageLoad: () => renderCanvasOnly(),
      });
      previewError.hidden = true;

      const { widthMm, heightMm, widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const pct = (lastRenderResult.inkRatio * 100).toFixed(1);
      const printableNote = widthMm === 50 ? " (有效宽 48 mm)" : "";
      canvasStats.textContent = `${widthMm} × ${heightMm} mm${printableNote} · ${widthDots}×${heightDots} px · 墨点 ${pct}%`;
    } catch (error) {
      lastRenderResult = null;
      previewError.textContent = error.message;
      previewError.hidden = false;
    }
    applyZoom();
    updatePrinterControls();
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function renderOverlayAndHandles() {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const dispW = widthDots * zoom;
    const dispH = heightDots * zoom;

    overlaySvg.innerHTML = "";
    overlaySvg.setAttribute("viewBox", `0 0 ${dispW} ${dispH}`);
    handlesLayer.innerHTML = "";

    // 1. Non-printing faint cell guides when grid is enabled and lineStyle === 'none'
    if (doc.grid.enabled && doc.grid.lineStyle === "none") {
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      for (const cell of geom.cells) {
        overlaySvg.appendChild(
          svgEl("rect", {
            x: cell.x * zoom,
            y: cell.y * zoom,
            width: cell.w * zoom,
            height: cell.h * zoom,
            fill: "none",
            stroke: "rgba(212, 46, 98, 0.32)",
            "stroke-width": 1,
            "stroke-dasharray": "4 3",
          })
        );
      }
    }

    // 1b. Non-printing bottom ~2.2mm die-cut clip safe-zone guide (after 1D 66 C0 03 gap stop)
    if (safeZoneEnabled && heightDots > SAFE_BOTTOM_DOTS + 16) {
      const safeY = (heightDots - SAFE_BOTTOM_DOTS) * zoom;
      overlaySvg.appendChild(
        svgEl("rect", {
          x: 0,
          y: safeY,
          width: dispW,
          height: Math.max(0, dispH - safeY),
          fill: "rgba(255, 107, 142, 0.08)",
        })
      );
      overlaySvg.appendChild(
        svgEl("line", {
          x1: 0,
          y1: safeY,
          x2: dispW,
          y2: safeY,
          stroke: "rgba(212, 46, 98, 0.58)",
          "stroke-width": 1,
          "stroke-dasharray": "5 3",
        })
      );
      const labelNode = svgEl("text", {
        x: Math.max(4, dispW - 4),
        y: Math.max(10, safeY - 3),
        "text-anchor": "end",
        "font-size": 9,
        "font-weight": 600,
        fill: "rgba(212, 46, 98, 0.75)",
      });
      labelNode.textContent = dispW >= 210 ? "底部 ~2.2mm 裁切安全线" : "安全线";
      overlaySvg.appendChild(labelNode);
    }

    // 2. Active snap guides
    for (const g of snapGuides) {
      if (g.type === "v") {
        overlaySvg.appendChild(
          svgEl("line", {
            x1: g.pos * zoom,
            y1: 0,
            x2: g.pos * zoom,
            y2: dispH,
            stroke: "#D42E62",
            "stroke-width": 1.2,
            "stroke-dasharray": "4 3",
          })
        );
      } else {
        overlaySvg.appendChild(
          svgEl("line", {
            x1: 0,
            y1: g.pos * zoom,
            x2: dispW,
            y2: g.pos * zoom,
            stroke: "#D42E62",
            "stroke-width": 1.2,
            "stroke-dasharray": "4 3",
          })
        );
      }
    }

    // 3. Hover outline (when not selected)
    if (hoveredId && hoveredId !== selectedId && !interaction) {
      const hovered = doc.elements.find((e) => e.id === hoveredId);
      if (hovered && hovered.visible !== false) {
        const c = M1Renderer.getElementCorners(hovered);
        const pts = [c.nw, c.ne, c.se, c.sw].map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ");
        overlaySvg.appendChild(
          svgEl("polygon", {
            points: pts,
            fill: "rgba(255, 107, 142, 0.06)",
            stroke: "rgba(212, 46, 98, 0.45)",
            "stroke-width": 1,
            "stroke-dasharray": "3 3",
          })
        );
      }
    }

    // 4. Selected element bounding box + interactive resize & rotate handles
    const sel = getSelected();
    if (!sel || sel.visible === false || inlineEditingId === sel.id) return;

    const c = M1Renderer.getElementCorners(sel);
    const pts = [c.nw, c.ne, c.se, c.sw].map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ");
    overlaySvg.appendChild(
      svgEl("polygon", {
        points: pts,
        fill: "rgba(255, 107, 142, 0.05)",
        stroke: "#FF6B8E",
        "stroke-width": 1.5,
      })
    );

    // Rotation stem & lollipop handle positioned 24px outside top-center normal
    const topMid = { x: c.n.x * zoom, y: c.n.y * zoom };
    const rad = ((sel.rotation || 0) * Math.PI) / 180;
    const upX = Math.sin(rad);
    const upY = -Math.cos(rad);
    const rotPt = {
      x: topMid.x + upX * 24,
      y: topMid.y + upY * 24,
    };

    overlaySvg.appendChild(
      svgEl("line", {
        x1: topMid.x,
        y1: topMid.y,
        x2: rotPt.x,
        y2: rotPt.y,
        stroke: "#FF6B8E",
        "stroke-width": 1.5,
      })
    );

    // Build handles
    const handleSpecs = [
      { key: "nw", pt: c.nw, cls: "handle-dot" },
      { key: "ne", pt: c.ne, cls: "handle-dot" },
      { key: "se", pt: c.se, cls: "handle-dot" },
      { key: "sw", pt: c.sw, cls: "handle-dot" },
      { key: "e", pt: c.e, cls: "handle-dot handle-side" },
      { key: "w", pt: c.w, cls: "handle-dot handle-side" },
      { key: "n", pt: c.n, cls: "handle-dot handle-side-v" },
      { key: "s", pt: c.s, cls: "handle-dot handle-side-v" },
    ];

    for (const h of handleSpecs) {
      const div = document.createElement("div");
      div.className = h.cls;
      div.dataset.handle = h.key;
      div.style.left = `${h.pt.x * zoom}px`;
      div.style.top = `${h.pt.y * zoom}px`;
      if (h.key === "e" || h.key === "w" || h.key === "n" || h.key === "s") {
        div.style.transform = `rotate(${sel.rotation || 0}deg)`;
      }
      div.title = ["nw", "ne", "se", "sw"].includes(h.key) ? "拖拽等比缩放" : "拖拽调整宽/高";
      handlesLayer.appendChild(div);
    }

    const rotHandle = document.createElement("div");
    rotHandle.className = "handle-dot handle-rotate";
    rotHandle.dataset.handle = "rotate";
    rotHandle.style.left = `${rotPt.x}px`;
    rotHandle.style.top = `${rotPt.y}px`;
    rotHandle.title = "拖拽旋转角度（按住 Shift 按 15° 吸附）";
    handlesLayer.appendChild(rotHandle);
  }

  function showHud(text, dotX, dotY) {
    hudBadge.textContent = text;
    hudBadge.style.left = `${dotX * zoom}px`;
    hudBadge.style.top = `${Math.max(18, dotY * zoom - 12)}px`;
    hudBadge.hidden = false;
  }

  function hideHud() {
    hudBadge.hidden = true;
  }

  // --- Pointer Interactions on Canvas ---

  function pointerToDots(event) {
    const rect = paperSurface.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / zoom,
      y: (event.clientY - rect.top) / zoom,
    };
  }

  function hitTestTopElement(px, py) {
    for (let i = doc.elements.length - 1; i >= 0; i--) {
      const el = doc.elements[i];
      if (M1Renderer.hitTestElement(el, px, py, 4 / zoom)) {
        return el;
      }
    }
    return null;
  }

  function getSnapTargets(excludeId) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const v = [widthDots / 2];
    const h = [heightDots / 2];

    if (doc.grid.enabled) {
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      for (const cell of geom.cells) {
        v.push(cell.cx);
        h.push(cell.cy);
      }
    }

    for (const el of doc.elements) {
      if (el.id === excludeId || el.visible === false) continue;
      v.push(el.cx);
      h.push(el.cy);
    }
    return { v, h };
  }

  paperSurface.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    if (event.target === inlineEditor) return;
    if (inlineEditingId) closeInlineEditor(true);

    const handleKey = event.target?.dataset?.handle;
    const sel = getSelected();

    if (handleKey && sel) {
      event.preventDefault();
      paperSurface.setPointerCapture(event.pointerId);
      const startPt = pointerToDots(event);
      const beforeDoc = M1Templates.cloneDoc(doc);
      const orig = { ...sel };
      const corners = M1Renderer.getElementCorners(orig);

      if (handleKey === "rotate") {
        const startAngle = Math.atan2(startPt.y - orig.cy, startPt.x - orig.cx);
        interaction = {
          mode: "rotate",
          pointerId: event.pointerId,
          elId: sel.id,
          beforeDoc,
          orig,
          startAngle,
          changed: false,
        };
      } else {
        const oppositeMap = {
          nw: { lx: orig.w / 2, ly: orig.h / 2, world: corners.se },
          ne: { lx: -orig.w / 2, ly: orig.h / 2, world: corners.sw },
          se: { lx: -orig.w / 2, ly: -orig.h / 2, world: corners.nw },
          sw: { lx: orig.w / 2, ly: -orig.h / 2, world: corners.ne },
          e: { lx: -orig.w / 2, ly: 0, world: corners.w },
          w: { lx: orig.w / 2, ly: 0, world: corners.e },
          s: { lx: 0, ly: -orig.h / 2, world: corners.n },
          n: { lx: 0, ly: orig.h / 2, world: corners.s },
        };
        interaction = {
          mode: "resize",
          handle: handleKey,
          pointerId: event.pointerId,
          elId: sel.id,
          beforeDoc,
          orig,
          anchor: oppositeMap[handleKey],
          startPt,
          changed: false,
        };
      }
      return;
    }

    // Body hit test
    const pt = pointerToDots(event);
    const hit = hitTestTopElement(pt.x, pt.y);
    if (hit) {
      event.preventDefault();
      selectedId = hit.id;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();

      paperSurface.setPointerCapture(event.pointerId);
      interaction = {
        mode: "move",
        pointerId: event.pointerId,
        elId: hit.id,
        beforeDoc: M1Templates.cloneDoc(doc),
        origCx: hit.cx,
        origCy: hit.cy,
        startPt: pt,
        snapTargets: getSnapTargets(hit.id),
        moved: false,
      };
    } else {
      selectedId = null;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();
    }
  });

  paperSurface.addEventListener("pointermove", (event) => {
    const pt = pointerToDots(event);

    if (!interaction) {
      const hit = hitTestTopElement(pt.x, pt.y);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== hoveredId) {
        hoveredId = nextHover;
        paperSurface.style.cursor = nextHover ? "move" : "default";
        renderOverlayAndHandles();
      }
      return;
    }

    const el = doc.elements.find((e) => e.id === interaction.elId);
    if (!el) return;

    if (interaction.mode === "move") {
      const dx = pt.x - interaction.startPt.x;
      const dy = pt.y - interaction.startPt.y;
      if (!interaction.moved && Math.hypot(dx, dy) < 2 / zoom) return;
      interaction.moved = true;

      let nx = interaction.origCx + dx;
      let ny = interaction.origCy + dy;
      snapGuides = [];

      if (snapEnabled && !event.altKey) {
        const tol = 5 / zoom;
        let bestDx = tol;
        let snapX = null;
        for (const tx of interaction.snapTargets.v) {
          const d = Math.abs(nx - tx);
          if (d < bestDx) {
            bestDx = d;
            snapX = tx;
          }
        }
        if (snapX !== null) {
          nx = snapX;
          snapGuides.push({ type: "v", pos: snapX });
        }

        let bestDy = tol;
        let snapY = null;
        for (const ty of interaction.snapTargets.h) {
          const d = Math.abs(ny - ty);
          if (d < bestDy) {
            bestDy = d;
            snapY = ty;
          }
        }
        if (snapY !== null) {
          ny = snapY;
          snapGuides.push({ type: "h", pos: snapY });
        }
      }

      el.cx = Math.round(nx * 2) / 2;
      el.cy = Math.round(ny * 2) / 2;
      showHud(`X ${toMm(el.cx)} · Y ${toMm(el.cy)} mm`, el.cx, el.cy - el.h / 2);
      renderCanvasOnly();
      syncTransformInputsOnly(el);
    } else if (interaction.mode === "rotate") {
      const curAngle = Math.atan2(pt.y - interaction.orig.cy, pt.x - interaction.orig.cx);
      let deg = interaction.orig.rotation + ((curAngle - interaction.startAngle) * 180) / Math.PI;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;

      if (event.shiftKey) {
        deg = Math.round(deg / 15) * 15;
      } else {
        const snapAngles = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
        for (const a of snapAngles) {
          if (Math.abs(deg - a) <= 4) {
            deg = a;
            break;
          }
        }
      }
      el.rotation = Math.round(deg);
      interaction.changed = true;
      showHud(`旋转 ${el.rotation}°`, el.cx, el.cy - el.h / 2 - 12);
      renderCanvasOnly();
      syncTransformInputsOnly(el);
    } else if (interaction.mode === "resize") {
      const { orig, handle, anchor } = interaction;
      const localPt = M1Renderer.worldToLocal(orig, pt.x, pt.y);
      const isCorner = ["nw", "ne", "se", "sw"].includes(handle);
      const signX = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
      const signY = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

      let newW = orig.w;
      let newH = orig.h;

      if (signX !== 0) {
        newW = Math.max(16, (localPt.x - anchor.lx) * signX);
      }
      if (signY !== 0) {
        newH = Math.max(12, (localPt.y - anchor.ly) * signY);
      }

      if (isCorner) {
        const shouldLockRatio =
          el.type === "text" ||
          (el.type === "image" && (el.lockAspect !== false) !== event.shiftKey) ||
          (el.type === "shape" && event.shiftKey);

        if (shouldLockRatio && orig.w > 0 && orig.h > 0) {
          const scaleX = newW / orig.w;
          const scaleY = newH / orig.h;
          const scale = Math.max(0.2, Math.abs(scaleX - 1) > Math.abs(scaleY - 1) ? scaleX : scaleY);
          newW = Math.max(16, orig.w * scale);
          newH = Math.max(12, orig.h * scale);

          if (el.type === "text") {
            el.fontSize = M1Templates.clamp(Math.round(orig.fontSize * scale), 8, 140);
            el.autoFit = false;
          }
        }
      }

      // Compute shifted local center so the opposite anchor point stays pinned in world coordinates
      const localCenterX = signX !== 0 ? anchor.lx + (signX * newW) / 2 : 0;
      const localCenterY = signY !== 0 ? anchor.ly + (signY * newH) / 2 : 0;
      const newWorldCenter = M1Renderer.localToWorld(orig, localCenterX, localCenterY);

      el.w = Math.round(newW * 2) / 2;
      el.h = Math.round(newH * 2) / 2;
      el.cx = Math.round(newWorldCenter.x * 2) / 2;
      el.cy = Math.round(newWorldCenter.y * 2) / 2;
      interaction.changed = true;

      const hudMsg =
        el.type === "text"
          ? `${toMm(el.w)}×${toMm(el.h)} mm · ${el.fontSize}px`
          : `${toMm(el.w)}×${toMm(el.h)} mm`;
      showHud(hudMsg, el.cx, el.cy - el.h / 2);
      renderCanvasOnly();
      syncInspector();
    }
  });

  function endInteraction() {
    if (!interaction) return;
    const didChange = interaction.moved || interaction.changed;
    const beforeDoc = interaction.beforeDoc;
    interaction = null;
    snapGuides = [];
    hideHud();
    if (didChange) {
      pushUndoSnapshot(beforeDoc);
      M1Templates.saveLastDoc(doc);
      syncInspector();
      syncLayersList();
    }
    renderOverlayAndHandles();
  }

  paperSurface.addEventListener("pointerup", endInteraction);
  paperSurface.addEventListener("pointercancel", endInteraction);

  // Double-click text on canvas for direct inline editing
  paperSurface.addEventListener("dblclick", (event) => {
    const pt = pointerToDots(event);
    const hit = hitTestTopElement(pt.x, pt.y);
    if (hit && hit.type === "text") {
      openInlineEditor(hit);
    }
  });

  function openInlineEditor(el) {
    inlineEditingId = el.id;
    selectedId = el.id;
    const left = (el.cx - el.w / 2) * zoom;
    const top = (el.cy - el.h / 2) * zoom;
    const w = Math.max(88, el.w * zoom);
    const h = Math.max(36, el.h * zoom);

    inlineEditor.value = el.text;
    inlineEditor.style.left = `${left}px`;
    inlineEditor.style.top = `${top}px`;
    inlineEditor.style.width = `${w}px`;
    inlineEditor.style.height = `${h}px`;
    inlineEditor.style.fontSize = `${Math.max(12, Math.round(el.fontSize * zoom * 0.85))}px`;
    inlineEditor.style.fontWeight = String(el.fontWeight || 600);
    inlineEditor.style.textAlign = el.align || "center";
    inlineEditor.hidden = false;
    inlineEditor.focus();
    inlineEditor.select();
    renderOverlayAndHandles();
  }

  function closeInlineEditor(applyChanges) {
    if (!inlineEditingId) return;
    const el = doc.elements.find((e) => e.id === inlineEditingId);
    const nextVal = inlineEditor.value;
    inlineEditingId = null;
    inlineEditor.hidden = true;
    if (applyChanges && el && el.text !== nextVal) {
      commitChange(() => {
        el.text = nextVal;
      });
    } else {
      renderCanvasOnly();
    }
  }

  inlineEditor.addEventListener("input", () => {
    const el = doc.elements.find((e) => e.id === inlineEditingId);
    if (!el) return;
    el.text = inlineEditor.value;
    renderCanvasOnly();
    if ($("prop-text")) $("prop-text").value = el.text;
    syncCellInputsValues();
  });

  inlineEditor.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || ((event.metaKey || event.ctrlKey) && event.key === "Enter")) {
      event.preventDefault();
      closeInlineEditor(true);
    }
  });

  inlineEditor.addEventListener("blur", () => {
    closeInlineEditor(true);
  });

  // --- Paper Dimensions ---

  function applyPaperSize(newWidthMm, newHeightMm) {
    const prev = M1Templates.paperToDots(doc.paper);
    const next = M1Templates.paperToDots({ widthMm: newWidthMm, heightMm: newHeightMm });

    commitChange(() => {
      doc.paper = { widthMm: next.widthMm, heightMm: next.heightMm };
      if (doc.grid.enabled) {
        reflowGridElements(doc);
      }
      // Keep free elements inside visible paper proportionally
      const sx = next.widthDots / prev.widthDots;
      const sy = next.heightDots / prev.heightDots;
      for (const el of doc.elements) {
        if (el.cell && doc.grid.enabled) continue;
        el.cx = M1Templates.clamp(Math.round(el.cx * sx), 12, next.widthDots - 12);
        el.cy = M1Templates.clamp(Math.round(el.cy * sy), 12, next.heightDots - 12);
      }
    });
  }

  widthSelect.addEventListener("change", () => {
    applyPaperSize(Number(widthSelect.value), Number(heightInput.value));
  });

  heightInput.addEventListener("change", () => {
    if (!heightInput.checkValidity()) {
      renderCanvasOnly();
      return;
    }
    applyPaperSize(Number(widthSelect.value), Number(heightInput.value));
  });

  document.querySelectorAll("[data-paper]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [w, h] = btn.dataset.paper.split("x").map(Number);
      widthSelect.value = String(w);
      heightInput.value = String(h);
      applyPaperSize(w, h);
    });
  });

  // --- Cut-Grid & Cell Management ---

  function getCellElement(row, col) {
    return doc.elements.find((e) => e.type === "text" && e.cell && e.cell.row === row && e.cell.col === col) || null;
  }

  function getOrderedCellElements() {
    if (!doc.grid.enabled) return [];
    const list = [];
    for (let r = 0; r < doc.grid.rows; r++) {
      for (let c = 0; c < doc.grid.cols; c++) {
        list.push({ row: r, col: c, el: getCellElement(r, c) });
      }
    }
    return list;
  }

  function reflowGridElements(targetDoc) {
    const { widthDots, heightDots } = M1Templates.paperToDots(targetDoc.paper);
    const geom = M1Templates.computeGridGeometry(widthDots, heightDots, targetDoc.grid);
    const pad = Math.min(8, Math.max(3, Math.floor(Math.min(geom.cellW, geom.cellH) * 0.08)));

    for (const cell of geom.cells) {
      const el = targetDoc.elements.find(
        (item) => item.type === "text" && item.cell && item.cell.row === cell.row && item.cell.col === cell.col
      );
      if (el) {
        el.cx = cell.cx;
        el.cy = cell.cy;
        el.w = Math.max(16, cell.w - pad * 2);
        el.h = Math.max(16, cell.h - pad * 2);
      }
    }
  }

  function applyGridLayout(rows, cols) {
    if (rows === 0 || cols === 0) {
      // Switch to free layout (disable cut grid lines, keep elements editable)
      commitChange(() => {
        doc.grid.enabled = false;
        for (const el of doc.elements) {
          if (el.cell) el.cell = null;
        }
      });
      return;
    }

    commitChange(() => {
      const wasGrid = Boolean(doc.grid.enabled);
      // Collect existing texts in order so resizing grid preserves user content
      const existingCellEls = doc.elements
        .filter((e) => e.type === "text" && e.cell)
        .sort((a, b) => a.cell.row * 100 + a.cell.col - (b.cell.row * 100 + b.cell.col));
      const freeEls = doc.elements.filter((e) => !e.cell);

      let existingTexts = existingCellEls.map((e) => e.text);
      // Only preserve extra free overlays (e.g. logos) when resizing an already-active grid;
      // when entering grid mode from a free template, start with a clean cut-grid canvas (Undo restores prior layout).
      let keepFreeEls = wasGrid ? freeEls : [];
      if (!wasGrid && existingTexts.length === 0) {
        const textEls = freeEls.filter((e) => e.type === "text" && e.text.trim());
        if (textEls.length === 1) {
          const lines = textEls[0].text
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
          if (lines.length > 1) existingTexts = lines;
        }
      }

      doc.grid.enabled = true;
      doc.grid.rows = M1Templates.clamp(Math.round(rows), 1, 6);
      doc.grid.cols = M1Templates.clamp(Math.round(cols), 1, 6);

      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const newCells = M1Templates.buildGridCells(widthDots, heightDots, doc.grid, existingTexts);
      doc.elements = [...newCells, ...keepFreeEls];
      selectedId = newCells[0]?.id || null;
    });
  }

  function renderQuickGridChips() {
    const container = $("quick-grid-chips");
    container.innerHTML = "";
    for (const item of M1Templates.QUICK_GRIDS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = item.label;
      const isActive =
        item.rows === 0
          ? !doc.grid.enabled
          : doc.grid.enabled && doc.grid.rows === item.rows && doc.grid.cols === item.cols;
      if (isActive) btn.classList.add("is-active");
      btn.addEventListener("click", () => applyGridLayout(item.rows, item.cols));
      container.appendChild(btn);
    }
  }

  function renderGridPanel() {
    renderQuickGridChips();
    $("grid-enabled").checked = doc.grid.enabled;
    $("grid-rows").value = String(doc.grid.rows);
    $("grid-cols").value = String(doc.grid.cols);
    $("grid-line-style").value = doc.grid.lineStyle;
    $("grid-line-tone").value = doc.grid.lineTone || "black";
    $("grid-line-width").value = String(doc.grid.lineWidth);
    $("grid-margin").value = String(doc.grid.marginMm);
    $("grid-gap").value = String(doc.grid.gapMm);
    $("grid-outer-border").checked = Boolean(doc.grid.outerBorder);

    const gridMeta = $("grid-meta");
    const styleControls = $("grid-style-controls");
    const cellSection = $("cell-editor-section");

    if (doc.grid.enabled) {
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      gridMeta.textContent = `共 ${geom.cells.length} 格 · 每小块约 ${geom.cellWMm.toFixed(1)} × ${geom.cellHMm.toFixed(1)} mm`;
      gridMeta.hidden = false;
      styleControls.hidden = false;
      cellSection.hidden = false;
      renderCellInputsGrid();
    } else {
      gridMeta.hidden = true;
      styleControls.hidden = true;
      cellSection.hidden = true;
    }
  }

  function renderCellInputsGrid() {
    const gridEl = $("cell-inputs-grid");
    gridEl.innerHTML = "";
    const cols = doc.grid.cols;
    gridEl.style.gridTemplateColumns = `repeat(${Math.min(cols, 4)}, minmax(0, 1fr))`;

    const ordered = getOrderedCellElements();
    ordered.forEach(({ row, col, el }, idx) => {
      const wrap = document.createElement("div");
      wrap.className = "cell-input-wrap";
      if (el && el.id === selectedId) wrap.classList.add("is-selected");
      wrap.dataset.cellIdx = String(idx);

      const tag = document.createElement("span");
      tag.className = "cell-idx-tag";
      tag.textContent = String(idx + 1);

      const input = document.createElement("input");
      input.type = "text";
      input.value = el ? el.text.replace(/\n/g, " | ") : "";
      input.placeholder = `格 ${idx + 1}`;
      input.dataset.row = String(row);
      input.dataset.col = String(col);

      input.addEventListener("focus", () => {
        const target = getCellElement(row, col);
        if (target && selectedId !== target.id) {
          selectedId = target.id;
          syncInspector();
          syncLayersList();
          syncCellInputsSelection();
          renderOverlayAndHandles();
        }
      });

      input.addEventListener("input", () => {
        const val = input.value.replace(/\s*\|\s*/g, "\n");
        mutateSoft(() => {
          let target = getCellElement(row, col);
          if (!target) {
            const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
            const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
            const cell = geom.cells.find((c) => c.row === row && c.col === col);
            target = M1Templates.createTextElement({
              text: val,
              cx: cell.cx,
              cy: cell.cy,
              w: Math.max(16, cell.w - 8),
              h: Math.max(16, cell.h - 8),
              autoFit: true,
              cell: { row, col },
            });
            doc.elements.push(target);
            selectedId = target.id;
          } else {
            target.text = val;
          }
        });
        if ($("prop-text") && getSelected()?.cell?.row === row && getSelected()?.cell?.col === col) {
          $("prop-text").value = val;
        }
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const allInputs = Array.from(gridEl.querySelectorAll("input"));
          const next = allInputs[(idx + 1) % allInputs.length];
          next?.focus();
          next?.select();
        }
      });

      wrap.appendChild(tag);
      wrap.appendChild(input);
      gridEl.appendChild(wrap);
    });
  }

  function syncCellInputsSelection() {
    const sel = getSelected();
    document.querySelectorAll("#cell-inputs-grid .cell-input-wrap").forEach((wrap) => {
      const inp = wrap.querySelector("input");
      const match = sel?.cell && Number(inp.dataset.row) === sel.cell.row && Number(inp.dataset.col) === sel.cell.col;
      wrap.classList.toggle("is-selected", Boolean(match));
    });
  }

  function syncCellInputsValues() {
    document.querySelectorAll("#cell-inputs-grid input").forEach((inp) => {
      if (document.activeElement === inp) return;
      const el = getCellElement(Number(inp.dataset.row), Number(inp.dataset.col));
      inp.value = el ? el.text.replace(/\n/g, " | ") : "";
    });
  }

  $("grid-enabled").addEventListener("change", (e) => {
    if (e.target.checked) {
      const r = Number($("grid-rows").value) || 2;
      const c = Number($("grid-cols").value) || 3;
      const hasCells = doc.elements.some((el) => el.cell);
      if (hasCells) {
        commitChange(() => {
          doc.grid.enabled = true;
          reflowGridElements(doc);
        });
      } else {
        applyGridLayout(r, c);
      }
    } else {
      commitChange(() => {
        doc.grid.enabled = false;
      });
    }
  });

  $("apply-custom-grid").addEventListener("click", () => {
    const r = M1Templates.clamp(Math.round(Number($("grid-rows").value) || 2), 1, 6);
    const c = M1Templates.clamp(Math.round(Number($("grid-cols").value) || 2), 1, 6);
    applyGridLayout(r, c);
  });

  $("grid-line-style").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineStyle = e.target.value;
    });
  });

  $("grid-line-tone").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineTone = e.target.value;
    });
  });

  $("grid-line-width").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineWidth = Number(e.target.value) || 1;
    });
  });

  $("grid-margin").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.marginMm = M1Templates.clamp(Number(e.target.value) || 0, 0, 8);
      reflowGridElements(doc);
    });
  });

  $("grid-gap").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.gapMm = M1Templates.clamp(Number(e.target.value) || 0, 0, 5);
      reflowGridElements(doc);
    });
  });

  $("grid-outer-border").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.outerBorder = e.target.checked;
    });
  });

  $("btn-sync-first").addEventListener("click", () => {
    const ordered = getOrderedCellElements();
    const first = ordered[0]?.el;
    if (!first) return;
    commitChange(() => {
      for (const item of ordered.slice(1)) {
        if (!item.el) continue;
        item.el.text = first.text;
        item.el.fontFamily = first.fontFamily;
        item.el.fontSize = first.fontSize;
        item.el.fontWeight = first.fontWeight;
        item.el.italic = first.italic;
        item.el.underline = first.underline;
        item.el.vertical = first.vertical;
        item.el.tone = first.tone;
        item.el.bgTone = first.bgTone;
        item.el.invert = first.invert;
        item.el.border = first.border;
        item.el.align = first.align;
        item.el.rotation = first.rotation;
        item.el.skewX = first.skewX;
        item.el.skewY = first.skewY;
        item.el.autoFit = first.autoFit;
      }
    });
  });

  $("btn-reset-cells").addEventListener("click", () => {
    commitChange(() => {
      reflowGridElements(doc);
      for (const el of doc.elements) {
        if (el.cell) {
          el.rotation = 0;
          el.skewX = 0;
          el.skewY = 0;
          el.autoFit = true;
        }
      }
    });
  });

  $("btn-clear-cells").addEventListener("click", () => {
    commitChange(() => {
      for (const el of doc.elements) {
        if (el.cell) el.text = "";
      }
    });
  });

  // Batch Fill Modal
  const modalBatch = $("modal-batch");
  const batchTextarea = $("batch-textarea");
  const batchCount = $("batch-count");

  function updateBatchCount() {
    const total = doc.grid.rows * doc.grid.cols;
    const lines = batchTextarea.value.split("\n");
    const filled = lines.filter((l) => l.length > 0).length;
    batchCount.textContent = `已填 ${filled} / ${total} 格`;
  }

  $("btn-batch-fill").addEventListener("click", () => {
    const ordered = getOrderedCellElements();
    batchTextarea.value = ordered.map((item) => (item.el ? item.el.text.replace(/\n/g, "|") : "")).join("\n");
    updateBatchCount();
    modalBatch.showModal();
    batchTextarea.focus();
  });

  batchTextarea.addEventListener("input", updateBatchCount);

  $("batch-gen-numbers").addEventListener("click", () => {
    const total = doc.grid.rows * doc.grid.cols;
    batchTextarea.value = Array.from({ length: total }, (_, i) => String(i + 1)).join("\n");
    updateBatchCount();
  });

  $("batch-gen-letters").addEventListener("click", () => {
    const total = doc.grid.rows * doc.grid.cols;
    batchTextarea.value = Array.from({ length: total }, (_, i) => String.fromCharCode(65 + (i % 26))).join("\n");
    updateBatchCount();
  });

  $("batch-confirm").addEventListener("click", () => {
    const lines = batchTextarea.value.split("\n");
    const ordered = getOrderedCellElements();
    commitChange(() => {
      ordered.forEach((item, idx) => {
        if (item.el) {
          item.el.text = (lines[idx] ?? "").replace(/\|/g, "\n").trim();
        }
      });
    });
    modalBatch.close();
  });

  // --- Built-in & Custom Templates ---

  function renderTemplatesLists() {
    // Built-in templates
    const builtinList = $("builtin-templates-list");
    builtinList.innerHTML = "";
    for (const tpl of M1Templates.BUILTIN_TEMPLATES) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "tpl-card";
      card.innerHTML = `
        <div class="tpl-card-main">
          <div class="tpl-card-title">
            <span>${escapeHtml(tpl.name)}</span>
            <span class="tpl-tag">${escapeHtml(tpl.tag)}</span>
          </div>
          <div class="tpl-card-desc">${escapeHtml(tpl.desc)}</div>
        </div>
      `;
      card.addEventListener("click", () => {
        commitChange(() => {
          doc = tpl.build(doc.paper.widthMm, doc.paper.heightMm);
          selectedId = doc.elements[0]?.id || null;
        });
      });
      builtinList.appendChild(card);
    }

    // Custom templates
    const customList = $("custom-templates-list");
    customList.innerHTML = "";
    if (!customTemplates.length) {
      const note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = "还没有保存的自定义模板。调好排版后点「存当前」，或点「导入」加载 JSON 模板。";
      customList.appendChild(note);
      return;
    }

    for (const entry of customTemplates) {
      const row = document.createElement("div");
      row.className = "tpl-card";
      const paperStr = `${entry.doc.paper.widthMm}×${entry.doc.paper.heightMm}mm`;
      const gridStr = entry.doc.grid.enabled ? `${entry.doc.grid.rows}×${entry.doc.grid.cols}格` : "自由";

      const main = document.createElement("div");
      main.className = "tpl-card-main";
      main.innerHTML = `
        <div class="tpl-card-title">
          <span>${escapeHtml(entry.name)}</span>
          <span class="tpl-tag">${paperStr} · ${gridStr}</span>
        </div>
        <div class="tpl-card-desc">${entry.doc.elements.length} 个元素 · 点击应用</div>
      `;
      main.addEventListener("click", () => {
        commitChange(() => {
          doc = M1Templates.cloneDoc(entry.doc);
          selectedId = doc.elements[0]?.id || null;
        });
      });

      const actions = document.createElement("div");
      actions.className = "tpl-card-actions";

      const expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.className = "layer-mini-btn";
      expBtn.title = "导出此模板为 JSON";
      expBtn.textContent = "⤓";
      expBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        downloadJson(entry.doc, entry.name);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "layer-mini-btn";
      delBtn.title = "删除模板";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        customTemplates = customTemplates.filter((t) => t.id !== entry.id);
        M1Templates.saveCustomTemplates(customTemplates);
        renderTemplatesLists();
      });

      actions.appendChild(expBtn);
      actions.appendChild(delBtn);
      row.appendChild(main);
      row.appendChild(actions);
      customList.appendChild(row);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function downloadJson(docObj, filenameBase) {
    const safeName = (filenameBase || "m1-template").replace(/[\\/:*?"<>|]+/g, "_");
    const blob = new Blob([JSON.stringify(docObj, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("btn-save-template").addEventListener("click", () => {
    const suggested = doc.grid.enabled
      ? `${doc.grid.rows}×${doc.grid.cols} 裁剪模板 (${doc.paper.widthMm}×${doc.paper.heightMm})`
      : `${doc.name || "自定义标签"} (${doc.paper.widthMm}×${doc.paper.heightMm})`;
    const name = window.prompt("请输入模板名称：", suggested);
    if (!name || !name.trim()) return;
    const savedDoc = M1Templates.cloneDoc(doc);
    savedDoc.name = name.trim();
    customTemplates.unshift({
      id: M1Templates.makeId("tpl"),
      name: name.trim(),
      savedAt: Date.now(),
      doc: savedDoc,
    });
    const ok = M1Templates.saveCustomTemplates(customTemplates);
    renderTemplatesLists();
    if (!ok) {
      report("本地存储空间不足，建议改用「导出」保存 JSON 文件。", "error");
    }
  });

  $("btn-export-template").addEventListener("click", () => {
    downloadJson(doc, doc.name || `HPRT-M1-${doc.paper.widthMm}x${doc.paper.heightMm}`);
  });

  // JSON Import / Edit Modal
  const modalJson = $("modal-json");
  const jsonTextarea = $("json-textarea");
  const jsonError = $("json-error");

  $("btn-import-template").addEventListener("click", () => {
    jsonError.hidden = true;
    jsonTextarea.value = JSON.stringify(doc, null, 2);
    modalJson.showModal();
  });

  $("json-pick-file").addEventListener("click", () => {
    fileTemplateInput.value = "";
    fileTemplateInput.click();
  });

  fileTemplateInput.addEventListener("change", async () => {
    const f = fileTemplateInput.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      jsonTextarea.value = text;
      jsonError.hidden = true;
    } catch {
      jsonError.textContent = "无法读取该文件。";
      jsonError.hidden = false;
    }
  });

  $("json-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(jsonTextarea.value);
      $("json-copy").textContent = "已复制";
      setTimeout(() => {
        $("json-copy").textContent = "复制当前内容";
      }, 1200);
    } catch {
      jsonTextarea.select();
    }
  });

  function importTemplateFromJsonText(text, saveToLibrary = true) {
    const parsed = JSON.parse(text);
    const clean = M1Templates.sanitizeDoc(parsed, doc.paper);
    commitChange(() => {
      doc = clean;
      selectedId = doc.elements[0]?.id || null;
    });
    if (saveToLibrary) {
      customTemplates.unshift({
        id: M1Templates.makeId("tpl"),
        name: clean.name,
        savedAt: Date.now(),
        doc: M1Templates.cloneDoc(clean),
      });
      M1Templates.saveCustomTemplates(customTemplates);
      renderTemplatesLists();
    }
  }

  $("json-apply").addEventListener("click", () => {
    try {
      importTemplateFromJsonText(jsonTextarea.value, true);
      jsonError.hidden = true;
      modalJson.close();
    } catch (err) {
      jsonError.textContent = `JSON 解析失败：${err.message}`;
      jsonError.hidden = false;
    }
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.closeModal;
      $(id)?.close();
    });
  });

  // --- Add Elements & Layers ---

  function addTextElement(initialText = "新文字", extra = {}) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const el = M1Templates.createTextElement({
      text: initialText,
      cx: Math.round(widthDots / 2),
      cy: Math.round(heightDots / 2),
      w: Math.min(180, Math.round(widthDots * 0.65)),
      h: 44,
      fontSize: 24,
      ...extra,
    });
    commitChange(() => {
      doc.elements.push(el);
      selectedId = el.id;
    });
  }

  function addShapeElement(shapeType) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const isLine = shapeType === "line" || shapeType === "dashedLine";
    const el = M1Templates.createShapeElement({
      shape: shapeType,
      cx: Math.round(widthDots / 2),
      cy: Math.round(heightDots / 2),
      w: Math.round(widthDots * 0.72),
      h: isLine ? 12 : Math.round(heightDots * 0.45),
      strokeWidth: 2,
      borderRadius: shapeType === "roundRect" ? 8 : 0,
    });
    commitChange(() => {
      doc.elements.push(el);
      selectedId = el.id;
    });
  }

  function triggerImagePick(replaceId = null) {
    replacingImageId = replaceId;
    fileImageInput.value = "";
    fileImageInput.click();
  }

  function fileToResizedDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("不支持的图片格式"));
        img.onload = () => {
          // Downscale huge photos to max 640px so saved templates stay light & snappy
          const maxDim = 640;
          let tw = img.naturalWidth;
          let th = img.naturalHeight;
          if (tw > maxDim || th > maxDim) {
            const ratio = Math.min(maxDim / tw, maxDim / th);
            tw = Math.max(1, Math.round(tw * ratio));
            th = Math.max(1, Math.round(th * ratio));
          }
          const off = document.createElement("canvas");
          off.width = tw;
          off.height = th;
          const octx = off.getContext("2d");
          octx.drawImage(img, 0, 0, tw, th);
          const dataUrl = off.toDataURL("image/png");
          const readyImg = new Image();
          readyImg.onload = () => {
            M1Renderer.registerImage(dataUrl, readyImg);
            resolve({ dataUrl, width: tw, height: th });
          };
          readyImg.src = dataUrl;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function insertImageFile(file) {
    try {
      const { dataUrl, width, height } = await fileToResizedDataUrl(file);
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const maxW = widthDots - 20;
      const maxH = heightDots - 20;
      const ratio = Math.min(maxW / width, maxH / height, 1);
      const fitW = Math.max(24, Math.round(width * ratio));
      const fitH = Math.max(24, Math.round(height * ratio));

      let insertedId = null;
      commitChange(() => {
        if (replacingImageId) {
          const target = doc.elements.find((e) => e.id === replacingImageId && e.type === "image");
          if (target) {
            target.dataUrl = dataUrl;
            target.naturalWidth = width;
            target.naturalHeight = height;
            if (target.lockAspect !== false) {
              target.h = Math.max(16, Math.round((target.w * height) / width));
            }
            selectedId = target.id;
            insertedId = target.id;
            return;
          }
        }
        const imgEl = M1Templates.createImageElement({
          dataUrl,
          naturalWidth: width,
          naturalHeight: height,
          cx: Math.round(widthDots / 2),
          cy: Math.round(heightDots / 2),
          w: fitW,
          h: fitH,
          mode: "lineartAtkinson",
          sharpen: true,
        });
        doc.elements.push(imgEl);
        selectedId = imgEl.id;
        insertedId = imgEl.id;
      });
      if (insertedId && getAutoOpenCompare()) {
        openImageCompareModal(insertedId);
      }
    } catch (err) {
      report(`图片加载失败：${err.message}`, "error");
    } finally {
      replacingImageId = null;
    }
  }

  fileImageInput.addEventListener("change", () => {
    const f = fileImageInput.files?.[0];
    if (f) insertImageFile(f);
  });

  document.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.add;
      if (kind === "text") addTextElement();
      else if (kind === "image") triggerImagePick(null);
      else addShapeElement(kind);
    });
  });

  $("tb-add-text").addEventListener("click", () => addTextElement());
  $("tb-add-image").addEventListener("click", () => triggerImagePick(null));
  $("empty-add-text").addEventListener("click", () => addTextElement());
  $("empty-add-image").addEventListener("click", () => triggerImagePick(null));
  $("empty-clear-all").addEventListener("click", () => {
    commitChange(() => {
      doc.elements = [];
      doc.grid.enabled = false;
      selectedId = null;
    });
  });

  document.querySelectorAll("[data-symbol]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sym = btn.dataset.symbol;
      const sel = getSelected();
      if (sel && sel.type === "text") {
        commitChange(() => {
          sel.text = sel.text ? `${sel.text} ${sym}` : sym;
        });
      } else {
        addTextElement(sym, { w: 48, h: 48, fontSize: 32 });
      }
    });
  });

  function duplicateSelected() {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      const copy = JSON.parse(JSON.stringify(sel));
      copy.id = M1Templates.makeId(copy.type.slice(0, 3));
      copy.cell = null;
      copy.cx += 10;
      copy.cy += 10;
      doc.elements.push(copy);
      selectedId = copy.id;
    });
  }

  function deleteSelected() {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      doc.elements = doc.elements.filter((e) => e.id !== sel.id);
      selectedId = null;
    });
  }

  function alignSelected(mode) {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const bounds = M1Renderer.getWorldBounds(sel);
    const margin = 8;

    commitChange(() => {
      if (mode === "left") sel.cx += margin - bounds.minX;
      else if (mode === "right") sel.cx += widthDots - margin - bounds.maxX;
      else if (mode === "centerX") sel.cx = widthDots / 2;
      else if (mode === "top") sel.cy += margin - bounds.minY;
      else if (mode === "bottom") sel.cy += heightDots - margin - bounds.maxY;
      else if (mode === "centerY") sel.cy = heightDots / 2;
      sel.cx = Math.round(sel.cx * 2) / 2;
      sel.cy = Math.round(sel.cy * 2) / 2;
    });
  }

  $("tb-undo").addEventListener("click", undo);
  $("tb-redo").addEventListener("click", redo);
  $("tb-dup").addEventListener("click", duplicateSelected);
  $("tb-del").addEventListener("click", deleteSelected);

  document.querySelectorAll("[data-align]").forEach((btn) => {
    btn.addEventListener("click", () => alignSelected(btn.dataset.align));
  });

  // Layers list
  function syncLayersList() {
    const list = $("layers-list");
    $("layer-count").textContent = `${doc.elements.length} 项`;
    list.innerHTML = "";
    if (!doc.elements.length) {
      const note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = "画布暂无元素";
      list.appendChild(note);
      return;
    }

    // Show front-to-back (reverse of draw order)
    for (let i = doc.elements.length - 1; i >= 0; i--) {
      const el = doc.elements[i];
      const item = document.createElement("div");
      item.className = "layer-item";
      if (el.id === selectedId) item.classList.add("is-selected");
      if (el.visible === false) item.classList.add("is-hidden");

      const shapeNames = {
        rect: "直角边框",
        roundRect: "圆角边框",
        filledRect: "实心黑块",
        line: "实线",
        dashedLine: "虚线",
      };
      const badge = el.type === "text" ? "T" : el.type === "image" ? "图" : "形";
      const label =
        el.type === "text"
          ? (el.cell ? `[格${el.cell.row * doc.grid.cols + el.cell.col + 1}] ` : "") + (el.text.replace(/\n/g, " ") || "空文本")
          : el.type === "image"
            ? `图片 ${toMm(el.w)}×${toMm(el.h)}mm`
            : shapeNames[el.shape] || "图形";

      item.innerHTML = `
        <span class="layer-type">${badge}</span>
        <span class="layer-name">${escapeHtml(label)}</span>
        <div class="layer-btns">
          <button type="button" class="layer-mini-btn" data-act="up" title="上移一层">↑</button>
          <button type="button" class="layer-mini-btn" data-act="down" title="下移一层">↓</button>
          <button type="button" class="layer-mini-btn" data-act="vis" title="显示/隐藏">${el.visible === false ? "○" : "●"}</button>
          <button type="button" class="layer-mini-btn" data-act="del" title="删除">✕</button>
        </div>
      `;

      item.addEventListener("click", (e) => {
        const act = e.target?.dataset?.act;
        if (act === "up" && i < doc.elements.length - 1) {
          commitChange(() => {
            [doc.elements[i], doc.elements[i + 1]] = [doc.elements[i + 1], doc.elements[i]];
          });
          return;
        }
        if (act === "down" && i > 0) {
          commitChange(() => {
            [doc.elements[i], doc.elements[i - 1]] = [doc.elements[i - 1], doc.elements[i]];
          });
          return;
        }
        if (act === "vis") {
          commitChange(() => {
            el.visible = el.visible === false ? true : false;
          });
          return;
        }
        if (act === "del") {
          commitChange(() => {
            doc.elements = doc.elements.filter((x) => x.id !== el.id);
            if (selectedId === el.id) selectedId = null;
          });
          return;
        }
        selectedId = el.id;
        syncInspector();
        syncLayersList();
        syncCellInputsSelection();
        renderOverlayAndHandles();
      });

      list.appendChild(item);
    }
  }

  // --- Right Inspector Sync & Binding ---

  function syncTransformInputsOnly(el) {
    if (!el) return;
    if (el.type === "text") {
      $("prop-x").value = String(toMm(el.cx));
      $("prop-y").value = String(toMm(el.cy));
      $("prop-w").value = String(toMm(el.w));
      $("prop-h").value = String(toMm(el.h));
      $("prop-rotation").value = String(Math.round(el.rotation || 0));
      $("prop-rotation-num").value = String(Math.round(el.rotation || 0));
      $("prop-skewx").value = String(Math.round(el.skewX || 0));
      $("prop-skewx-num").value = String(Math.round(el.skewX || 0));
      $("prop-skewy").value = String(Math.round(el.skewY || 0));
      $("prop-skewy-num").value = String(Math.round(el.skewY || 0));
    } else if (el.type === "image") {
      $("img-x").value = String(toMm(el.cx));
      $("img-y").value = String(toMm(el.cy));
      $("img-w").value = String(toMm(el.w));
      $("img-h").value = String(toMm(el.h));
      $("img-rotation").value = String(Math.round(el.rotation || 0));
      $("img-rotation-num").value = String(Math.round(el.rotation || 0));
      $("img-skewx").value = String(Math.round(el.skewX || 0));
      $("img-skewx-num").value = String(Math.round(el.skewX || 0));
    } else if (el.type === "shape") {
      $("shp-x").value = String(toMm(el.cx));
      $("shp-y").value = String(toMm(el.cy));
      $("shp-w").value = String(toMm(el.w));
      $("shp-h").value = String(toMm(el.h));
      $("shp-rotation").value = String(Math.round(el.rotation || 0));
      $("shp-rotation-num").value = String(Math.round(el.rotation || 0));
      $("shp-skewx").value = String(Math.round(el.skewX || 0));
      $("shp-skewx-num").value = String(Math.round(el.skewX || 0));
    }
  }

  function syncInspector() {
    const sel = getSelected();
    $("inspector-canvas").hidden = Boolean(sel);
    $("inspector-text").hidden = !sel || sel.type !== "text";
    $("inspector-image").hidden = !sel || sel.type !== "image";
    $("inspector-shape").hidden = !sel || sel.type !== "shape";

    updateToolbarButtons();

    if (!sel) {
      $("inspector-title").textContent = "画布设置";
      $("inspector-badge").textContent = "全局";
      const conc = M1Templates.clamp(Math.round(Number(doc.concentration) || 75), 35, 95);
      $("hw-concentration").value = String(conc);
      $("val-hw-concentration").textContent = String(conc);
      $("global-threshold").value = String(doc.threshold ?? 170);
      $("val-global-threshold").textContent = String(doc.threshold ?? 170);
      syncCalibrationUI();
      return;
    }

    if (sel.type === "text") {
      $("inspector-title").textContent = "文字属性";
      $("inspector-badge").textContent = sel.cell
        ? `第 ${sel.cell.row * doc.grid.cols + sel.cell.col + 1} 格`
        : "自由文字";
      const cellTag = $("text-cell-tag");
      cellTag.hidden = !sel.cell;
      if (sel.cell) {
        cellTag.textContent = `格 (${sel.cell.row + 1}, ${sel.cell.col + 1})`;
      }
      $("btn-center-cell").hidden = !(sel.cell && doc.grid.enabled);

      if (document.activeElement !== $("prop-text")) {
        $("prop-text").value = sel.text;
      }
      $("prop-font").value = sel.fontFamily || "system";
      $("prop-weight").value = String(sel.fontWeight || 600);
      $("prop-fontsize").value = String(M1Templates.clamp(sel.fontSize || 22, 9, 96));
      $("prop-fontsize-num").value = String(Math.round(sel.fontSize || 22));
      $("prop-italic").classList.toggle("is-active", Boolean(sel.italic));
      $("prop-underline").classList.toggle("is-active", Boolean(sel.underline));
      $("prop-vertical").classList.toggle("is-active", Boolean(sel.vertical));
      $("prop-invert").classList.toggle("is-active", Boolean(sel.invert));
      $("prop-border").classList.toggle("is-active", Boolean(sel.border));
      $("prop-autofit").classList.toggle("is-active", Boolean(sel.autoFit));

      document.querySelectorAll("#prop-text-align button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.val === (sel.align || "center"));
      });
      document.querySelectorAll("#prop-text-tone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tone === (sel.tone || "black"));
      });
      const activeBg = sel.invert ? "black" : (sel.bgTone || "none");
      document.querySelectorAll("#prop-text-bgtone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.bgtone === activeBg);
      });
      $("prop-lineheight").value = String(sel.lineHeight || 1.25);
      $("prop-letterspacing").value = String(sel.letterSpacing || 0);
      syncTransformInputsOnly(sel);
    } else if (sel.type === "image") {
      $("inspector-title").textContent = "图片属性";
      $("inspector-badge").textContent = "图像";
      $("img-mode").value = sel.mode || "atkinson";
      $("img-threshold").value = String(sel.threshold ?? 170);
      $("val-img-threshold").textContent = String(sel.threshold ?? 170);
      $("img-contrast").value = String(sel.contrast || 0);
      $("val-img-contrast").textContent = String(sel.contrast || 0);
      $("img-sharpen").checked = sel.sharpen !== false;
      $("img-invert").checked = Boolean(sel.invert);
      $("img-lock-aspect").checked = sel.lockAspect !== false;
      syncTransformInputsOnly(sel);
    } else if (sel.type === "shape") {
      $("inspector-title").textContent = "图形属性";
      $("inspector-badge").textContent = "图形";
      $("shp-type").value = sel.shape || "roundRect";
      $("shp-stroke").value = String(sel.strokeWidth || 2);
      $("shp-radius").value = String(sel.borderRadius || 0);
      document.querySelectorAll("#prop-shp-tone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tone === (sel.tone || "black"));
      });
      syncTransformInputsOnly(sel);
    }
  }

  function updateToolbarButtons() {
    const hasSel = Boolean(getSelected());
    $("tb-undo").disabled = undoStack.length === 0;
    $("tb-redo").disabled = redoStack.length === 0;
    $("tb-dup").disabled = !hasSel;
    $("tb-del").disabled = !hasSel;
    document.querySelectorAll("#align-group button").forEach((b) => {
      b.disabled = !hasSel;
    });
  }

  // Bind Inspector Inputs
  function syncCalibrationUI(forceInputs = false) {
    const alignEl = $("cal-align");
    const offXEl = $("cal-offset-x");
    const offYEl = $("cal-offset-y");
    const summaryEl = $("cal-summary");
    if (alignEl) alignEl.value = calibration.alignMode;
    if (offXEl && (forceInputs || document.activeElement !== offXEl)) {
      offXEl.value = String(calibration.offsetXMm);
    }
    if (offYEl && (forceInputs || document.activeElement !== offYEl)) {
      offYEl.value = String(calibration.offsetYMm);
    }
    if (summaryEl) {
      const { widthMm, widthDots } = M1Templates.paperToDots(doc.paper);
      const basePad =
        calibration.alignMode === "right"
          ? M1Raster.headWidth - widthDots
          : calibration.alignMode === "center"
            ? Math.round((M1Raster.headWidth - widthDots) / 2)
            : 0;
      const startDot = basePad + Math.round(calibration.offsetXMm * DOTS_PER_MM);
      const endDot = startDot + widthDots - 1;
      const visStart = Math.max(0, Math.min(M1Raster.headWidth - 1, startDot));
      const visEnd = Math.max(0, Math.min(M1Raster.headWidth - 1, endDot));
      const clipped = startDot < 0 || endDot >= M1Raster.headWidth ? " (边缘裁切)" : "";
      const fmtSign = (n) => (n > 0 ? `+${n}` : String(n));
      summaryEl.textContent = `${widthMm} mm → 打印头列 [${visStart}..${visEnd}]${clipped} · X ${fmtSign(calibration.offsetXMm)} / Y ${fmtSign(calibration.offsetYMm)} mm`;
    }
  }

  $("cal-align").addEventListener("change", (e) => {
    calibration = sanitizeCalibration({ ...calibration, alignMode: e.target.value });
    saveCalibration(calibration);
    syncCalibrationUI(true);
  });

  function bindCalibrationOffsetInput(id, field) {
    const el = $(id);
    el.addEventListener("input", (e) => {
      const raw = e.target.value.trim();
      if (raw === "" || raw === "-" || raw === "+") return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      calibration = sanitizeCalibration({ ...calibration, [field]: n });
      saveCalibration(calibration);
      syncCalibrationUI(false);
    });
    el.addEventListener("change", (e) => {
      calibration = sanitizeCalibration({ ...calibration, [field]: Number(e.target.value) });
      saveCalibration(calibration);
      syncCalibrationUI(true);
    });
  }

  bindCalibrationOffsetInput("cal-offset-x", "offsetXMm");
  bindCalibrationOffsetInput("cal-offset-y", "offsetYMm");

  $("btn-reset-cal").addEventListener("click", () => {
    calibration = { ...DEFAULT_CALIBRATION };
    saveCalibration(calibration);
    syncCalibrationUI(true);
  });

  $("hw-concentration").addEventListener("input", (e) => {
    const v = M1Templates.clamp(Math.round(Number(e.target.value) || 75), 35, 95);
    $("val-hw-concentration").textContent = String(v);
    mutateSoft(() => {
      doc.concentration = v;
    });
  });

  $("global-threshold").addEventListener("input", (e) => {
    const v = Number(e.target.value);
    $("val-global-threshold").textContent = String(v);
    mutateSoft(() => {
      doc.threshold = v;
    });
  });

  $("prop-text").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    mutateSoft(() => {
      sel.text = e.target.value;
    });
    syncLayersList();
  });

  $("prop-font").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    commitChange(() => {
      sel.fontFamily = e.target.value;
    });
  });

  $("prop-weight").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    commitChange(() => {
      sel.fontWeight = Number(e.target.value);
    });
  });

  function bindPairedRange(rangeId, numId, setter) {
    $(rangeId).addEventListener("input", (e) => {
      const v = Number(e.target.value);
      $(numId).value = String(v);
      mutateSoft(() => setter(v));
    });
    $(numId).addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return;
      $(rangeId).value = String(M1Templates.clamp(v, Number($(rangeId).min), Number($(rangeId).max)));
      mutateSoft(() => setter(v));
    });
  }

  bindPairedRange("prop-fontsize", "prop-fontsize-num", (v) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    sel.fontSize = M1Templates.clamp(v, 8, 140);
    sel.autoFit = false;
    $("prop-autofit").classList.remove("is-active");
  });

  bindPairedRange("prop-rotation", "prop-rotation-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("prop-skewx", "prop-skewx-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindPairedRange("prop-skewy", "prop-skewy-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.skewY = M1Templates.clamp(v, -30, 30);
  });

  document.querySelectorAll("[data-rot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel) return;
      const angle = Number(btn.dataset.rot);
      commitChange(() => {
        sel.rotation = angle;
      });
    });
  });

  [
    ["prop-italic", "italic"],
    ["prop-underline", "underline"],
    ["prop-vertical", "vertical"],
    ["prop-invert", "invert"],
    ["prop-border", "border"],
    ["prop-autofit", "autoFit"],
  ].forEach(([id, field]) => {
    $(id).addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel[field] = !sel[field];
        if (field === "invert") {
          sel.bgTone = sel.invert ? "black" : "none";
        }
      });
    });
  });

  document.querySelectorAll("#prop-text-align button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel.align = btn.dataset.val;
      });
    });
  });

  document.querySelectorAll("#prop-text-tone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel.tone = btn.dataset.tone;
        if (sel.invert) {
          sel.invert = false;
          sel.bgTone = "none";
        }
      });
    });
  });

  document.querySelectorAll("#prop-text-bgtone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      const bg = btn.dataset.bgtone;
      commitChange(() => {
        sel.bgTone = bg;
        sel.invert = bg === "black";
      });
    });
  });

  $("prop-lineheight").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    const v = Number(e.target.value);
    if (!Number.isFinite(v)) return;
    mutateSoft(() => {
      sel.lineHeight = M1Templates.clamp(v, 0.85, 2.4);
    });
  });

  $("prop-letterspacing").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    const v = Number(e.target.value);
    if (!Number.isFinite(v)) return;
    mutateSoft(() => {
      sel.letterSpacing = M1Templates.clamp(v, -2, 14);
    });
  });

  function bindMmInput(id, field, minMm = -50) {
    $(id).addEventListener("change", (e) => {
      const sel = getSelected();
      if (!sel) return;
      const val = Number(e.target.value);
      if (!Number.isFinite(val)) return;
      commitChange(() => {
        const dots = Math.max(minMm * DOTS_PER_MM, fromMm(val));
        if (sel.type === "image" && sel.lockAspect !== false && (field === "w" || field === "h")) {
          const ratio = (sel.naturalWidth || sel.w) / (sel.naturalHeight || sel.h);
          if (field === "w") {
            sel.w = Math.max(12, dots);
            sel.h = Math.max(12, Math.round(sel.w / ratio));
          } else {
            sel.h = Math.max(12, dots);
            sel.w = Math.max(12, Math.round(sel.h * ratio));
          }
        } else {
          sel[field] = dots;
        }
      });
    });
  }

  bindMmInput("prop-x", "cx");
  bindMmInput("prop-y", "cy");
  bindMmInput("prop-w", "w", 2);
  bindMmInput("prop-h", "h", 2);

  $("btn-reset-text-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });

  $("btn-center-cell").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || !sel.cell || !doc.grid.enabled) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
    const cell = geom.cells.find((c) => c.row === sel.cell.row && c.col === sel.cell.col);
    if (!cell) return;
    commitChange(() => {
      sel.cx = cell.cx;
      sel.cy = cell.cy;
      sel.w = Math.max(16, cell.w - 8);
      sel.h = Math.max(16, cell.h - 8);
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
      sel.autoFit = true;
    });
  });

  $("btn-center-paper").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    commitChange(() => {
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  $("btn-dup-el").addEventListener("click", duplicateSelected);
  $("btn-del-el").addEventListener("click", deleteSelected);

  // --- Full-Screen Image Algorithm Comparison Picker ---
  const AUTO_COMPARE_KEY = "hprt_m1_auto_compare_v1";
  const modalCompare = $("modal-img-compare");
  const compareGrid = $("compare-grid");
  const compareMeta = $("compare-meta");
  const cmpThreshold = $("cmp-threshold");
  const cmpContrast = $("cmp-contrast");
  const cmpSharpen = $("cmp-sharpen");
  const cmpInvert = $("cmp-invert");
  const cmpAutoOpen = $("cmp-auto-open");

  let compareTargetId = null;
  let compareFilter = "all";
  let compareRaf = null;

  function getAutoOpenCompare() {
    try {
      const v = localStorage.getItem(AUTO_COMPARE_KEY);
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  }

  function setAutoOpenCompare(enabled) {
    try {
      localStorage.setItem(AUTO_COMPARE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }

  function renderCompareGallery() {
    const el = doc.elements.find((e) => e.id === compareTargetId && e.type === "image");
    if (!el || !el.dataUrl) return;

    // Render comparison cards at true label aspect ratio (up to 384px max side for snappy <60ms updates)
    const srcW = Math.max(48, Math.round(el.w));
    const srcH = Math.max(48, Math.round(el.h));
    const scale = Math.min(1, 384 / Math.max(srcW, srcH));
    // Ensure small images still have comfortable resolution (~260px) to judge detail accurately
    const upScale = Math.max(srcW, srcH) < 220 ? Math.min(260 / Math.max(srcW, srcH), 2) : scale;
    const prevW = Math.max(48, Math.round(srcW * upScale));
    const prevH = Math.max(48, Math.round(srcH * upScale));

    const opts = {
      threshold: Number(cmpThreshold.value),
      contrast: Number(cmpContrast.value),
      sharpen: cmpSharpen.checked,
      invert: cmpInvert.checked,
    };

    compareMeta.textContent = `预览分辨率 ${prevW}×${prevH} px · 点击任意卡片立即选用`;
    compareGrid.innerHTML = "";

    // Card 0: Original Reference
    const refCard = document.createElement("div");
    refCard.className = "compare-card is-ref";
    refCard.innerHTML = `
      <div class="compare-card-head">
        <div class="compare-card-title">
          <span>原图参考</span>
          <span class="compare-badge compare-badge-ref">原图</span>
        </div>
        <span class="compare-ink">${el.naturalWidth || prevW}×${el.naturalHeight || prevH}</span>
      </div>
      <div class="compare-card-desc">用于对照五官、发丝、边缘与光影层次</div>
      <div class="compare-preview-box">
        <img src="${el.dataUrl}" alt="原图参考">
      </div>
    `;
    compareGrid.appendChild(refCard);

    const modes = M1Renderer.IMAGE_MODES.filter((m) => compareFilter === "all" || m.group === compareFilter);
    for (const m of modes) {
      const rendered = M1Renderer.renderImageModePreview(el.dataUrl, prevW, prevH, {
        ...opts,
        mode: m.id,
      });
      if (!rendered) continue;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "compare-card";
      if (el.mode === m.id) card.classList.add("is-current");
      card.dataset.mode = m.id;

      const badgeCls = m.group === "style" ? "compare-badge-style" : "compare-badge-dither";
      const inkText = `墨点 ${(rendered.inkRatio * 100).toFixed(1)}%`;

      card.innerHTML = `
        <div class="compare-card-head">
          <div class="compare-card-title">
            <span>${escapeHtml(m.name)}</span>
            <span class="compare-badge ${badgeCls}">${escapeHtml(m.badge)}</span>
          </div>
          <span class="compare-ink">${inkText}</span>
        </div>
        <div class="compare-card-desc">${escapeHtml(m.desc)}</div>
        <div class="compare-preview-box"></div>
      `;
      card.querySelector(".compare-preview-box").appendChild(rendered.canvas);

      card.addEventListener("click", () => {
        commitChange(() => {
          el.mode = m.id;
          el.threshold = opts.threshold;
          el.contrast = opts.contrast;
          el.sharpen = opts.sharpen;
          el.invert = opts.invert;
        });
        modalCompare.close();
      });

      compareGrid.appendChild(card);
    }
  }

  function scheduleCompareRender() {
    if (compareRaf) cancelAnimationFrame(compareRaf);
    compareRaf = requestAnimationFrame(() => {
      compareRaf = null;
      renderCompareGallery();
    });
  }

  function openImageCompareModal(elId) {
    const el = doc.elements.find((e) => e.id === elId && e.type === "image");
    if (!el || !el.dataUrl) return;
    compareTargetId = el.id;
    compareFilter = "all";
    document.querySelectorAll("#compare-filters button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.filter === "all");
    });
    cmpThreshold.value = String(el.threshold ?? 170);
    $("cmp-val-threshold").textContent = String(el.threshold ?? 170);
    cmpContrast.value = String(el.contrast || 0);
    $("cmp-val-contrast").textContent = String(el.contrast || 0);
    cmpSharpen.checked = el.sharpen !== false;
    cmpInvert.checked = Boolean(el.invert);
    cmpAutoOpen.checked = getAutoOpenCompare();

    if (!modalCompare.open) {
      modalCompare.showModal();
    }
    renderCompareGallery();
  }

  document.querySelectorAll("#compare-filters button").forEach((btn) => {
    btn.addEventListener("click", () => {
      compareFilter = btn.dataset.filter;
      document.querySelectorAll("#compare-filters button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.filter === compareFilter);
      });
      renderCompareGallery();
    });
  });

  cmpThreshold.addEventListener("input", () => {
    $("cmp-val-threshold").textContent = cmpThreshold.value;
    scheduleCompareRender();
  });

  cmpContrast.addEventListener("input", () => {
    $("cmp-val-contrast").textContent = cmpContrast.value;
    scheduleCompareRender();
  });

  cmpSharpen.addEventListener("change", scheduleCompareRender);
  cmpInvert.addEventListener("change", scheduleCompareRender);
  cmpAutoOpen.addEventListener("change", () => setAutoOpenCompare(cmpAutoOpen.checked));

  modalCompare.addEventListener("click", (e) => {
    if (e.target === modalCompare) modalCompare.close();
  });

  // Image Inspector bindings
  $("btn-compare-img").addEventListener("click", () => {
    const sel = getSelected();
    if (sel && sel.type === "image") openImageCompareModal(sel.id);
  });

  $("btn-replace-image").addEventListener("click", () => {
    const sel = getSelected();
    if (sel && sel.type === "image") triggerImagePick(sel.id);
  });

  $("img-mode").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.mode = e.target.value;
    });
  });

  $("img-threshold").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const v = Number(e.target.value);
    $("val-img-threshold").textContent = String(v);
    mutateSoft(() => {
      sel.threshold = v;
    });
  });

  $("img-contrast").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const v = Number(e.target.value);
    $("val-img-contrast").textContent = String(v);
    mutateSoft(() => {
      sel.contrast = v;
    });
  });

  $("img-sharpen").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.sharpen = e.target.checked;
    });
  });

  $("img-invert").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.invert = e.target.checked;
    });
  });

  $("img-lock-aspect").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.lockAspect = e.target.checked;
    });
  });

  $("btn-img-fit").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const nw = sel.naturalWidth || sel.w;
    const nh = sel.naturalHeight || sel.h;
    const ratio = Math.min((widthDots - 16) / nw, (heightDots - 16) / nh);
    commitChange(() => {
      sel.w = Math.round(nw * ratio);
      sel.h = Math.round(nh * ratio);
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  $("btn-img-center").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    commitChange(() => {
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  bindPairedRange("img-rotation", "img-rotation-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "image") sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("img-skewx", "img-skewx-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "image") sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindMmInput("img-x", "cx");
  bindMmInput("img-y", "cy");
  bindMmInput("img-w", "w", 2);
  bindMmInput("img-h", "h", 2);

  $("btn-reset-img-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });
  $("btn-dup-img").addEventListener("click", duplicateSelected);
  $("btn-del-img").addEventListener("click", deleteSelected);

  // Shape Inspector bindings
  $("shp-type").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    commitChange(() => {
      sel.shape = e.target.value;
    });
  });

  $("shp-stroke").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    mutateSoft(() => {
      sel.strokeWidth = M1Templates.clamp(Number(e.target.value) || 1, 1, 10);
    });
  });

  $("shp-radius").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    mutateSoft(() => {
      sel.borderRadius = M1Templates.clamp(Number(e.target.value) || 0, 0, 40);
    });
  });

  document.querySelectorAll("#prop-shp-tone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "shape") return;
      commitChange(() => {
        sel.tone = btn.dataset.tone;
      });
    });
  });

  bindPairedRange("shp-rotation", "shp-rotation-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "shape") sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("shp-skewx", "shp-skewx-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "shape") sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindMmInput("shp-x", "cx");
  bindMmInput("shp-y", "cy");
  bindMmInput("shp-w", "w", 1);
  bindMmInput("shp-h", "h", 1);

  $("btn-reset-shp-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });
  $("btn-dup-shp").addEventListener("click", duplicateSelected);
  $("btn-del-shp").addEventListener("click", deleteSelected);

  // --- Stage Toolbar Controls ---

  $("opt-thermal").addEventListener("change", (e) => {
    thermalPreview = e.target.checked;
    renderCanvasOnly();
  });

  $("opt-snap").addEventListener("change", (e) => {
    snapEnabled = e.target.checked;
  });

  $("opt-safe-zone").checked = safeZoneEnabled;
  $("opt-safe-zone").addEventListener("change", (e) => {
    safeZoneEnabled = e.target.checked;
    saveSafeZoneEnabled(safeZoneEnabled);
    renderOverlayAndHandles();
  });

  $("zoom-in").addEventListener("click", () => {
    autoFitZoom = false;
    zoom = M1Templates.clamp(Number((zoom + 0.25).toFixed(2)), 0.75, 4);
    applyZoom();
  });

  $("zoom-out").addEventListener("click", () => {
    autoFitZoom = false;
    zoom = M1Templates.clamp(Number((zoom - 0.25).toFixed(2)), 0.75, 4);
    applyZoom();
  });

  $("zoom-fit").addEventListener("click", () => {
    autoFitZoom = true;
    applyZoom();
  });

  $("btn-export-png").addEventListener("click", () => {
    const result = M1Renderer.renderDocument(doc, { thermalPreview });
    const a = document.createElement("a");
    a.href = result.canvas.toDataURL("image/png");
    a.download = `HPRT-M1-${doc.paper.widthMm}x${doc.paper.heightMm}.png`;
    a.click();
  });

  // Left Panel Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => {
        const active = b.dataset.tab === tab;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      $("tab-templates").hidden = tab !== "templates";
      $("tab-elements").hidden = tab !== "elements";
    });
  });

  // --- Drag & Drop / Clipboard Paste / Keyboard Shortcuts ---

  let dragCounter = 0;
  window.addEventListener("dragenter", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      dragCounter++;
      dropOverlay.hidden = false;
    }
  });
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay.hidden = true;
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.hidden = true;
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    if (f.name.endsWith(".json") || f.type === "application/json") {
      try {
        const text = await f.text();
        importTemplateFromJsonText(text, true);
      } catch (err) {
        report(`模板导入失败：${err.message}`, "error");
      }
    } else if (f.type.startsWith("image/")) {
      insertImageFile(f);
    }
  });

  window.addEventListener("paste", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          insertImageFile(file);
          return;
        }
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inTextField = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const meta = e.metaKey || e.ctrlKey;

    if (meta && e.key.toLowerCase() === "z" && !inTextField) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (meta && e.key.toLowerCase() === "d" && !inTextField) {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (inTextField) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      if (getSelected()) {
        e.preventDefault();
        deleteSelected();
      }
    } else if (e.key === "Escape") {
      selectedId = null;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      const sel = getSelected();
      if (!sel) return;
      e.preventDefault();
      const step = e.shiftKey ? DOTS_PER_MM : 1;
      mutateSoft(() => {
        if (e.key === "ArrowLeft") sel.cx -= step;
        if (e.key === "ArrowRight") sel.cx += step;
        if (e.key === "ArrowUp") sel.cy -= step;
        if (e.key === "ArrowDown") sel.cy += step;
      });
      syncTransformInputsOnly(sel);
    }
  });

  window.addEventListener("resize", () => {
    if (autoFitZoom) applyZoom();
  });

  // --- Full Sync ---

  function syncPaperInputs() {
    widthSelect.value = String(doc.paper.widthMm);
    heightInput.value = String(doc.paper.heightMm);
    document.querySelectorAll("[data-paper]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.paper === `${doc.paper.widthMm}x${doc.paper.heightMm}`);
    });
    syncCalibrationUI();
  }

  function syncAllUI() {
    syncPaperInputs();
    renderGridPanel();
    renderTemplatesLists();
    syncLayersList();
    syncInspector();
    renderCanvasOnly();
  }

  // Initialize
  if (!navigator.bluetooth) {
    if (window.isSecureContext === false) {
      report("蓝牙打印需在 HTTPS 网址或本机 Chrome 打开；当前仍可排版与存图。", "error");
    } else {
      report("当前浏览器不支持 Web Bluetooth，仍可设计排版并存图；打印请使用 Chrome / Edge。", "error");
    }
  }
  syncAllUI();
})();
