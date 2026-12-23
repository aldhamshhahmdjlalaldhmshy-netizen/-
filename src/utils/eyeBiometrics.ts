import { EyePrintProfile, EyeSide } from '../types/pharmacy';

export interface ExtractedEyeFeatures {
  descriptor: number[];
  irisHueMean: number;
  lateralAsymmetry: number;
  qualityScore: number;
  thumbnailDataUrl: string;
  diagnostics: {
    meanLuma: number;
    edgeEnergy: number;
    pupilContrast: number;
  };
}

export interface EyeComparisonScore {
  profile: EyePrintProfile;
  similarity: number; // 0..1
  percent: number; // 0..100
  hogSimilarity: number;
  irisSimilarity: number;
  asymmetryPenalty: number;
  sideMatched?: boolean;
}

export interface EyeIdentificationResult {
  matched: boolean;
  matchedProfile: EyePrintProfile | null;
  bestScore: EyeComparisonScore | null;
  runnerUpScore: EyeComparisonScore | null;
  scores: EyeComparisonScore[];
  reason: string;
}

const PATCH_SIZE = 96;
const ALIGNED_SIZE = 72;
const HOG_GRID = 4;
const HOG_BINS = 8; // 4 * 4 * 8 = 128 signed gradient orientation features
const IRIS_RINGS = 8; // 8 * 4 = 32 radial iris color & contrast features
const HOG_DIMS = HOG_GRID * HOG_GRID * HOG_BINS; // 128
const IRIS_DIMS = IRIS_RINGS * 4; // 32
const TOTAL_DIMS = HOG_DIMS + IRIS_DIMS; // 160

export const EYE_MATCH_THRESHOLD = 0.8;
export const EYE_MARGIN_THRESHOLD = 0.03;
export const EYE_DUPLICATE_THRESHOLD = 0.86;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm < 1e-8) return vec.map(() => 0);
  return vec.map((v) => v / norm);
}

function cosineSimilarity(a: number[], b: number[], start: number, len: number): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const end = Math.min(start + len, a.length, b.length);
  for (let i = start; i < end; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-8) return 0;
  // Convert [-1..1] cosine range to [0..1] similarity
  return clamp01((dot / denom + 1) / 2);
}

function extractAlignedEyePatch(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  roiFraction = 0.44
): {
  canvas: HTMLCanvasElement;
  imageData: ImageData;
} {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  if (!srcW || !srcH) {
    throw new Error('لم يتم التقاط إطار صالح من الكاميرا أو الصورة.');
  }

  const cropSize = Math.max(32, Math.round(Math.min(srcW, srcH) * roiFraction));
  const sx = Math.max(0, Math.round((srcW - cropSize) / 2));
  const sy = Math.max(0, Math.round((srcH - cropSize) / 2));

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = PATCH_SIZE;
  stageCanvas.height = PATCH_SIZE;
  const stageCtx = stageCanvas.getContext('2d', { willReadFrequently: true });
  if (!stageCtx) {
    throw new Error('تعذر تهيئة معالج الصور في المتصفح.');
  }

  stageCtx.drawImage(source, sx, sy, cropSize, cropSize, 0, 0, PATCH_SIZE, PATCH_SIZE);
  const rawData = stageCtx.getImageData(0, 0, PATCH_SIZE, PATCH_SIZE);

  // Locate darkest inner pupil block in center [28..68] so minor head shifts align accurately
  const luma = new Float32Array(PATCH_SIZE * PATCH_SIZE);
  for (let i = 0; i < PATCH_SIZE * PATCH_SIZE; i++) {
    const p = i * 4;
    luma[i] = 0.299 * rawData.data[p] + 0.587 * rawData.data[p + 1] + 0.114 * rawData.data[p + 2];
  }

  let bestCx = PATCH_SIZE / 2;
  let bestCy = PATCH_SIZE / 2;
  let bestScore = Number.POSITIVE_INFINITY;
  const searchMin = Math.round(PATCH_SIZE * 0.31);
  const searchMax = Math.round(PATCH_SIZE * 0.69);

  for (let cy = searchMin; cy <= searchMax; cy += 2) {
    for (let cx = searchMin; cx <= searchMax; cx += 2) {
      let innerSum = 0;
      let innerCount = 0;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          innerSum += luma[(cy + dy) * PATCH_SIZE + (cx + dx)];
          innerCount++;
        }
      }
      const centerDistPenalty = (Math.abs(cx - PATCH_SIZE / 2) + Math.abs(cy - PATCH_SIZE / 2)) * 0.65;
      const score = innerSum / innerCount + centerDistPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestCx = cx;
        bestCy = cy;
      }
    }
  }

  const halfAligned = Math.floor(ALIGNED_SIZE / 2);
  const ax = Math.max(0, Math.min(PATCH_SIZE - ALIGNED_SIZE, Math.round(bestCx - halfAligned)));
  const ay = Math.max(0, Math.min(PATCH_SIZE - ALIGNED_SIZE, Math.round(bestCy - halfAligned)));

  const alignedCanvas = document.createElement('canvas');
  alignedCanvas.width = ALIGNED_SIZE;
  alignedCanvas.height = ALIGNED_SIZE;
  const alignedCtx = alignedCanvas.getContext('2d', { willReadFrequently: true });
  if (!alignedCtx) {
    throw new Error('تعذر تهيئة نافذة محاذاة العين.');
  }

  alignedCtx.drawImage(
    stageCanvas,
    ax,
    ay,
    ALIGNED_SIZE,
    ALIGNED_SIZE,
    0,
    0,
    ALIGNED_SIZE,
    ALIGNED_SIZE
  );
  const alignedData = alignedCtx.getImageData(0, 0, ALIGNED_SIZE, ALIGNED_SIZE);

  return {
    canvas: alignedCanvas,
    imageData: alignedData,
  };
}

export function extractEyeFeaturesFromSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  roiFraction = 0.44
): { ok: true; features: ExtractedEyeFeatures } | { ok: false; error: string } {
  try {
    const { canvas, imageData } = extractAlignedEyePatch(source, roiFraction);
    const pixels = imageData.data;
    const N = ALIGNED_SIZE;
    const luma = new Float32Array(N * N);

    let lumaSum = 0;
    for (let i = 0; i < N * N; i++) {
      const p = i * 4;
      const y = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
      luma[i] = y;
      lumaSum += y;
    }
    const meanLuma = lumaSum / (N * N);

    let varSum = 0;
    for (let i = 0; i < N * N; i++) {
      const diff = luma[i] - meanLuma;
      varSum += diff * diff;
    }
    const lumaStd = Math.sqrt(varSum / (N * N));

    // Compute signed Sobel gradients & spatial 4x4 oriented edge histogram (128 dims)
    const hogVec = new Array<number>(HOG_DIMS).fill(0);
    const cellSize = N / HOG_GRID; // 18
    let totalEdgeEnergy = 0;

    for (let y = 1; y < N - 1; y++) {
      const cellY = Math.min(HOG_GRID - 1, Math.floor(y / cellSize));
      for (let x = 1; x < N - 1; x++) {
        const cellX = Math.min(HOG_GRID - 1, Math.floor(x / cellSize));
        const gx =
          -luma[(y - 1) * N + (x - 1)] +
          luma[(y - 1) * N + (x + 1)] -
          2 * luma[y * N + (x - 1)] +
          2 * luma[y * N + (x + 1)] -
          luma[(y + 1) * N + (x - 1)] +
          luma[(y + 1) * N + (x + 1)];
        const gy =
          -luma[(y - 1) * N + (x - 1)] -
          2 * luma[(y - 1) * N + x] -
          luma[(y - 1) * N + (x + 1)] +
          luma[(y + 1) * N + (x - 1)] +
          2 * luma[(y + 1) * N + x] +
          luma[(y + 1) * N + (x + 1)];

        const mag = Math.sqrt(gx * gx + gy * gy);
        totalEdgeEnergy += mag;

        // Signed orientation [0..2PI) preserves left vs right eye tear-duct & lid geometry
        let angle = Math.atan2(gy, gx);
        if (angle < 0) angle += Math.PI * 2;
        const bin = Math.min(HOG_BINS - 1, Math.floor((angle / (Math.PI * 2)) * HOG_BINS));
        const offset = (cellY * HOG_GRID + cellX) * HOG_BINS + bin;
        hogVec[offset] += mag;
      }
    }

    const meanEdgeEnergy = totalEdgeEnergy / ((N - 2) * (N - 2));

    // Radial Iris Rings (8 rings from pupil center outward) + Left/Right Sclera Lateral Asymmetry
    const cx = (N - 1) / 2;
    const cy = (N - 1) / 2;
    const maxR = N * 0.48;

    const ringSums = Array.from({ length: IRIS_RINGS }, () => ({
      luma: 0,
      rg: 0,
      bg: 0,
      edge: 0,
      count: 0,
    }));

    let centerLumaSum = 0;
    let centerCount = 0;
    let outerLumaSum = 0;
    let outerCount = 0;
    let leftWingSum = 0;
    let leftWingCount = 0;
    let rightWingSum = 0;
    let rightWingCount = 0;
    let irisToneSum = 0;
    let irisToneCount = 0;

    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r > maxR) continue;

        const idx = y * N + x;
        const p = idx * 4;
        const R = pixels[p];
        const G = pixels[p + 1];
        const B = pixels[p + 2];
        const Y = luma[idx];

        const ringIdx = Math.min(IRIS_RINGS - 1, Math.floor((r / maxR) * IRIS_RINGS));
        const localContrast =
          Math.abs(Y - luma[y * N + (x - 1)]) + Math.abs(Y - luma[(y - 1) * N + x]);

        ringSums[ringIdx].luma += (Y - meanLuma) / Math.max(8, lumaStd);
        ringSums[ringIdx].rg += (R - G) / 255;
        ringSums[ringIdx].bg += (B - G) / 255;
        ringSums[ringIdx].edge += localContrast / 255;
        ringSums[ringIdx].count++;

        if (r <= maxR * 0.34) {
          centerLumaSum += Y;
          centerCount++;
        } else if (r >= maxR * 0.45 && r <= maxR * 0.85) {
          outerLumaSum += Y;
          outerCount++;
        }

        if (r >= maxR * 0.25 && r <= maxR * 0.58) {
          irisToneSum += (R - B) / (R + G + B + 1);
          irisToneCount++;
        }

        if (Math.abs(dy) <= maxR * 0.36 && Math.abs(dx) >= maxR * 0.35 && Math.abs(dx) <= maxR * 0.92) {
          if (dx < 0) {
            leftWingSum += Y;
            leftWingCount++;
          } else {
            rightWingSum += Y;
            rightWingCount++;
          }
        }
      }
    }

    const centerMean = centerCount > 0 ? centerLumaSum / centerCount : meanLuma;
    const outerMean = outerCount > 0 ? outerLumaSum / outerCount : meanLuma;
    const pupilContrast = outerMean - centerMean;

    // Validate image quality (prevents matching covered lens, flat wall, or darkness)
    if (meanLuma < 22) {
      return {
        ok: false,
        error: 'الإضاءة منخفضة جدًا أو العدسة مغطاة — قرّب العين في إضاءة واضحة.',
      };
    }
    if (meanLuma > 240) {
      return {
        ok: false,
        error: 'الإضاءة شديدة السطوع — وجّه العين بعيدًا عن الوهج المباشر.',
      };
    }
    if (lumaStd < 10.5 || meanEdgeEnergy < 12) {
      return {
        ok: false,
        error: 'لم يتم رصد تفاصيل العين بوضوح — ثبّت العين داخل الإطار الدائري.',
      };
    }

    const irisVec: number[] = [];
    for (const ring of ringSums) {
      const denom = Math.max(1, ring.count);
      irisVec.push(
        ring.luma / denom,
        (ring.rg / denom) * 4,
        (ring.bg / denom) * 4,
        (ring.edge / denom) * 3
      );
    }

    const normHog = l2Normalize(hogVec);
    const normIris = l2Normalize(irisVec);
    const descriptor = [...normHog, ...normIris].map((v) => Math.round(v * 10000) / 10000);

    const leftMean = leftWingCount > 0 ? leftWingSum / leftWingCount : meanLuma;
    const rightMean = rightWingCount > 0 ? rightWingSum / rightWingCount : meanLuma;
    const lateralAsymmetry =
      Math.round(Math.max(-1.5, Math.min(1.5, (leftMean - rightMean) / Math.max(10, lumaStd))) * 1000) /
      1000;
    const irisHueMean =
      irisToneCount > 0 ? Math.round((irisToneSum / irisToneCount) * 1000) / 1000 : 0;

    // Quality score 0..100 based on edge sharpness, luminance dynamic range & pupil-iris contrast
    const sharpnessPart = Math.min(45, (meanEdgeEnergy / 65) * 45);
    const stdPart = Math.min(35, (lumaStd / 52) * 35);
    const contrastPart = Math.min(20, Math.max(0, (pupilContrast + 8) / 40) * 20);
    const qualityScore = Math.max(35, Math.min(99, Math.round(sharpnessPart + stdPart + contrastPart)));

    const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.72);

    return {
      ok: true,
      features: {
        descriptor,
        irisHueMean,
        lateralAsymmetry,
        qualityScore,
        thumbnailDataUrl,
        diagnostics: {
          meanLuma: Math.round(meanLuma),
          edgeEnergy: Math.round(meanEdgeEnergy),
          pupilContrast: Math.round(pupilContrast),
        },
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'تعذر تحليل بصمة العين من الإطار الملتقط.',
    };
  }
}

export function mergeEnrolledEyeSamples(
  sampleA: ExtractedEyeFeatures,
  sampleB: ExtractedEyeFeatures
): { ok: true; merged: ExtractedEyeFeatures; consistencyPercent: number } | { ok: false; error: string } {
  const hogSim = cosineSimilarity(sampleA.descriptor, sampleB.descriptor, 0, HOG_DIMS);
  const irisSim = cosineSimilarity(sampleA.descriptor, sampleB.descriptor, HOG_DIMS, IRIS_DIMS);
  const consistency = clamp01(0.68 * hogSim + 0.32 * irisSim);
  const consistencyPercent = Math.round(consistency * 100);

  if (consistency < 0.78) {
    return {
      ok: false,
      error: `حدثت حركة أو تغيّر في العين أثناء الالتقاط (${consistencyPercent}%) — ثبّت العين داخل الدائرة وأعد المحاولة.`,
    };
  }

  const combinedHog = new Array<number>(HOG_DIMS);
  for (let i = 0; i < HOG_DIMS; i++) {
    combinedHog[i] = (sampleA.descriptor[i] + sampleB.descriptor[i]) / 2;
  }
  const combinedIris = new Array<number>(IRIS_DIMS);
  for (let i = 0; i < IRIS_DIMS; i++) {
    combinedIris[i] = (sampleA.descriptor[HOG_DIMS + i] + sampleB.descriptor[HOG_DIMS + i]) / 2;
  }

  const mergedDescriptor = [...l2Normalize(combinedHog), ...l2Normalize(combinedIris)].map(
    (v) => Math.round(v * 10000) / 10000
  );

  return {
    ok: true,
    consistencyPercent,
    merged: {
      descriptor: mergedDescriptor,
      irisHueMean: Math.round(((sampleA.irisHueMean + sampleB.irisHueMean) / 2) * 1000) / 1000,
      lateralAsymmetry:
        Math.round(((sampleA.lateralAsymmetry + sampleB.lateralAsymmetry) / 2) * 1000) / 1000,
      qualityScore: Math.round((sampleA.qualityScore + sampleB.qualityScore) / 2),
      thumbnailDataUrl:
        sampleA.qualityScore >= sampleB.qualityScore
          ? sampleA.thumbnailDataUrl
          : sampleB.thumbnailDataUrl,
      diagnostics: sampleA.diagnostics,
    },
  };
}

export function compareEyeFeatures(
  probe: ExtractedEyeFeatures,
  profile: EyePrintProfile,
  expectedSide?: EyeSide
): EyeComparisonScore {
  const targetDesc = profile.descriptor || [];
  const hogSimilarity = cosineSimilarity(probe.descriptor, targetDesc, 0, HOG_DIMS);
  const irisSimilarity = cosineSimilarity(probe.descriptor, targetDesc, HOG_DIMS, IRIS_DIMS);

  // Penalize opposing lateral asymmetry (strongly separates Right Eye vs Left Eye)
  const asymDiff = Math.abs(probe.lateralAsymmetry - profile.lateralAsymmetry);
  const oppositeSign =
    Math.abs(probe.lateralAsymmetry) > 0.12 &&
    Math.abs(profile.lateralAsymmetry) > 0.12 &&
    Math.sign(probe.lateralAsymmetry) !== Math.sign(profile.lateralAsymmetry);
  const asymmetryPenalty = oppositeSign && asymDiff > 0.32 ? Math.min(0.14, asymDiff * 0.14) : 0;

  // Hue drift penalty separates differently pigmented irises
  const hueDiff = Math.abs(probe.irisHueMean - profile.irisHueMean);
  const huePenalty = hueDiff > 0.18 ? Math.min(0.08, (hueDiff - 0.18) * 0.25) : 0;

  const sideMatched = expectedSide ? profile.eyeSide === expectedSide : undefined;
  const sidePenalty = expectedSide && !sideMatched ? 0.12 : 0;

  const rawSimilarity = 0.68 * hogSimilarity + 0.32 * irisSimilarity - asymmetryPenalty - huePenalty - sidePenalty;
  const similarity = clamp01(rawSimilarity);

  return {
    profile,
    similarity,
    percent: Math.round(similarity * 100),
    hogSimilarity,
    irisSimilarity,
    asymmetryPenalty,
    sideMatched,
  };
}

export function identifyEyePrint(
  probe: ExtractedEyeFeatures,
  enrolledProfiles: EyePrintProfile[],
  expectedSide?: EyeSide
): EyeIdentificationResult {
  if (enrolledProfiles.length === 0) {
    return {
      matched: false,
      matchedProfile: null,
      bestScore: null,
      runnerUpScore: null,
      scores: [],
      reason: 'لا توجد بصمات عين مسجلة في التطبيق بعد.',
    };
  }

  const scores = enrolledProfiles
    .map((profile) => compareEyeFeatures(probe, profile, expectedSide))
    .sort((a, b) => b.similarity - a.similarity);

  const best = scores[0];
  const runnerUp = scores.length > 1 ? scores[1] : null;

  if (best.similarity < EYE_MATCH_THRESHOLD) {
    return {
      matched: false,
      matchedProfile: null,
      bestScore: best,
      runnerUpScore: runnerUp,
      scores,
      reason: `العين الممسوحة لا تطابق أي بصمة مسجلة (أعلى نسبة تطابق: ${best.percent}% مع «${best.profile.label}» — المطلوب ${Math.round(EYE_MATCH_THRESHOLD * 100)}% على الأقل).`,
    };
  }

  if (runnerUp && best.similarity - runnerUp.similarity < EYE_MARGIN_THRESHOLD) {
    return {
      matched: false,
      matchedProfile: null,
      bestScore: best,
      runnerUpScore: runnerUp,
      scores,
      reason: `تم رصد تقارب قريب بين «${best.profile.label}» (${best.percent}%) و«${runnerUp.profile.label}» (${runnerUp.percent}%). ثبّت العين المطلوبة بوضوح أمام الكاميرا للتمييز الدقيق.`,
    };
  }

  return {
    matched: true,
    matchedProfile: best.profile,
    bestScore: best,
    runnerUpScore: runnerUp,
    scores,
    reason: `تمت مطابقة «${best.profile.label}» بنسبة ${best.percent}%.`,
  };
}

export function findDuplicateEnrolledEye(
  probe: ExtractedEyeFeatures,
  existingProfiles: EyePrintProfile[],
  excludeProfileId?: string
): EyeComparisonScore | null {
  const candidates = existingProfiles.filter((p) => p.id !== excludeProfileId);
  if (candidates.length === 0) return null;
  const scored = candidates
    .map((profile) => compareEyeFeatures(probe, profile))
    .sort((a, b) => b.similarity - a.similarity);
  return scored[0] && scored[0].similarity >= EYE_DUPLICATE_THRESHOLD ? scored[0] : null;
}

export function formatEyeSideLabel(side: EyeSide): string {
  return side === 'right' ? 'العين اليمنى' : 'العين اليسرى';
}

export function loadImageFileToElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('تعذر قراءة ملف الصورة.'));
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('الملف المختار ليس صورة صالحة.'));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('تعذر فتح الملف من جهازك.'));
    reader.readAsDataURL(file);
  });
}
