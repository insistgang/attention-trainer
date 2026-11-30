/**
 * 专注力训练 · 测量与评分模块
 *
 * 本模块只做纯计算，便于单元测试。
 *
 * 口径约定：
 * 1. 所有指标只描述本次练习中观测到的行为数据（用时、错误、反应时），
 *    不对使用者的能力或健康状况下结论。
 * 2. 等级标签是基于公开教科书常见参考区间做的分档描述，
 *    参考值仅用于给出量级参照，不代表诊断标准，也不针对个人做临床判断。
 * 3. 每次练习的记录写入本地浏览器，不上传、不同步。
 */

/** 舒尔特方格默认矩阵规模（5×5）。 */
export const SCHULTE_GRID_SIZE = 25;

/** N-Back 单轮试次数。 */
export const NBACK_TRIALS = 20;

/** Stroop 单轮试次数。 */
export const STROOP_TRIALS = 20;

/**
 * 标准正态分布分位数（probit），Acklam 有理逼近。
 * 用于把命中率 / 虚报率转换成 z 分数，进而计算信号检测敏感度 d′。
 * 绝对误差约 1.15e-9，对本项目的样本量完全够用。
 *
 * @param {number} p 累积概率，取值 (0, 1)
 * @returns {number} 对应的 z 值
 */
export function normalQuantile(p) {
  if (typeof p !== "number" || Number.isNaN(p) || p <= 0 || p >= 1) {
    return Number.NaN;
  }

  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  let q;
  let r;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }

  if (p > pHigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return (
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }

  q = p - 0.5;
  r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

/**
 * 命中率 / 虚报率的 log-linear 修正。
 * 当比例取到 0 或 1 时，z 值会发散；按 Hautus (1995) 的做法做对数线性修正，
 * 保证 d′ 始终是有限值。
 *
 * @param {number} rate 原始比例
 * @param {number} total 该类试次的总数
 * @returns {number} 修正后的比例
 */
export function correctEdgeRate(rate, total) {
  if (!total || total <= 0) return 0.5;
  if (rate >= 1) return 1 - 1 / (2 * total);
  if (rate <= 0) return 1 / (2 * total);
  return rate;
}

/**
 * 生成一次练习的时间戳。
 * date 为本地日期（YYYY-MM-DD），clockTime 为本地时间（HH:MM:SS），
 * at 为 UTC ISO 字符串，用于排序和去重。
 *
 * 字段名用 clockTime 而不是 time，是为了不和历史记录里的
 * “训练用时（秒）” 字段重名——两者含义完全不同。
 *
 * @param {Date} [now]
 */
export function makeTimestamp(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return {
    at: now.toISOString(),
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    clockTime: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
  };
}

/**
 * 把历史记录规范化到当前格式。
 *
 * 旧版本只保存了 `date: "HH:MM:SS"`，没有日期也没有排序键；
 * 这类记录会被标记为 legacy，界面上显示为「—」，不参与跨天比较。
 *
 * @param {object} entry
 */
export function normalizeHistoryEntry(entry) {
  if (!entry || typeof entry !== "object") return null;

  if (typeof entry.at === "string" && entry.at.length >= 10) {
    const date =
      typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
        ? entry.date
        : entry.at.slice(0, 10);
    const clockTime =
      typeof entry.clockTime === "string" &&
      /^\d{2}:\d{2}:\d{2}$/.test(entry.clockTime)
        ? entry.clockTime
        : null;
    return { ...entry, at: entry.at, date, clockTime, legacy: false };
  }

  const legacyTime =
    typeof entry.date === "string" && /^\d{2}:\d{2}:\d{2}$/.test(entry.date)
      ? entry.date
      : null;

  return { ...entry, at: null, date: null, clockTime: legacyTime, legacy: true };
}

/**
 * 规范化整组历史记录，丢弃无法解析的条目并保持原有顺序。
 *
 * @param {Array<object>} entries
 */
export function normalizeHistory(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .map(normalizeHistoryEntry)
    .filter((entry) => entry !== null);
}

/**
 * 舒尔特方格评分。
 *
 * 记录用时与错误点击次数。错误率是舒尔特方格最核心的指标之一：
 * 只看完成时间会把「乱点一气但手速极快」误判成高水平。
 *
 * @param {{timeSeconds:number, errors?:number, gridSize?:number}} input
 */
export function scoreSchulte(input) {
  const timeSeconds = Number(input?.timeSeconds) || 0;
  const errors = Math.max(0, Number(input?.errors) || 0);
  const gridSize = Number(input?.gridSize) || SCHULTE_GRID_SIZE;

  const msPerCell =
    timeSeconds > 0 ? Math.round((timeSeconds * 1000) / gridSize) : 0;

  // 错误点击占总点击次数的比例
  const totalClicks = gridSize + errors;
  const errorRate = totalClicks > 0 ? errors / totalClicks : 0;

  return {
    timeSeconds,
    errors,
    gridSize,
    msPerCell,
    errorRate,
    accuracy: 1 - errorRate,
    ...gradeSchulte({ msPerCell, errorRate, errors }),
  };
}

/**
 * 舒尔特方格分档。
 *
 * 参考区间取自舒尔特方格练习的常见成人表现：未经训练者每格多在
 * 700–1200ms，经过练习可降至 600ms 以内。错误点击超过 5 次时，
 * 用时已经不能代表视觉搜索效率，最高只给到 C 档。
 */
function gradeSchulte({ msPerCell, errorRate, errors }) {
  if (!msPerCell) {
    return {
      grade: "—",
      label: "未完成",
      desc: "本次没有完整用时记录。",
    };
  }

  const detail = `平均每格 ${msPerCell}ms，错误点击 ${errors} 次（错误率 ${(
    errorRate * 100
  ).toFixed(1)}%）。`;

  if (errors >= 10) {
    return {
      grade: "D",
      label: "需重做",
      desc: `${detail}错误点击过多，本轮用时不具备比较意义，建议降低难度重新开始。`,
    };
  }

  if (errors >= 5) {
    return {
      grade: "C",
      label: "准确度不足",
      desc: `${detail}错误点击偏多，速度指标参考意义有限，先把准确率练稳。`,
    };
  }

  if (errors >= 1) {
    return {
      grade: "B",
      label: "有误点",
      desc: `${detail}出现了误点，用时受错误修正影响，参考价值不如零错轮次。`,
    };
  }

  if (msPerCell <= 600) {
    return {
      grade: "S",
      label: "扫描流畅",
      desc: `${detail}零误点，且每格用时快于常见成人区间。`,
    };
  }

  if (msPerCell <= 800) {
    return {
      grade: "A",
      label: "扫描稳定",
      desc: `${detail}零误点，每格用时处于常见成人的较快区间。`,
    };
  }

  if (msPerCell <= 1100) {
    return {
      grade: "B",
      label: "常规水平",
      desc: `${detail}零误点，每格用时落在常见成人区间内，可继续练习观察变化。`,
    };
  }

  return {
    grade: "C",
    label: "偏慢",
    desc: `${detail}零误点，每格用时高于常见成人区间，可尝试缩小视线范围或分组查找。`,
  };
}

/**
 * N-Back 评分。
 *
 * 采用信号检测理论口径：
 * - 命中率 HR = 命中数 / 目标试次数
 * - 虚报率 FAR = 虚报数 / 非目标试次数（只统计有作答的试次）
 * - 敏感度 d′ = z(HR) − z(FAR)
 *
 * d′ 相比原始正确率的优势：它把「该报的报了没报」和「不该报的却报了」
 * 分开看，能区分「感觉敏锐但容易冲动」和「谨慎但漏报」两种不同状态。
 *
 * 同时区分「答错」与「超时未答」，后者反映的是没能维持住工作记忆负载。
 *
 * @param {string[]} sequence 字母序列
 * @param {number} n n-back 阶数
 * @param {Record<number, {answered:boolean, value:boolean}|boolean>} responses
 */
export function scoreNBack(sequence, n, responses) {
  const seq = Array.isArray(sequence) ? sequence : [];
  const step = Number(n) || 1;
  const answerMap =
    responses && typeof responses === "object" ? responses : {};

  let hits = 0;
  let missesWrong = 0;
  let missesTimeout = 0;
  let falseAlarms = 0;
  let correctRejections = 0;
  let noResponse = 0;

  for (let i = step; i < seq.length; i += 1) {
    const isTarget = seq[i] === seq[i - step];
    const raw = answerMap[i];

    let answered = false;
    let value = false;
    if (typeof raw === "boolean") {
      answered = true;
      value = raw;
    } else if (raw && typeof raw === "object") {
      answered = Boolean(raw.answered);
      value = Boolean(raw.value);
    }

    if (isTarget) {
      if (answered && value) hits += 1;
      else if (answered) missesWrong += 1;
      else missesTimeout += 1;
    } else {
      if (!answered) {
        noResponse += 1;
      } else if (value) {
        falseAlarms += 1;
      } else {
        correctRejections += 1;
      }
    }
  }

  const targetTrials = hits + missesWrong + missesTimeout;
  const nonTargetTrials = falseAlarms + correctRejections;
  const decidedTrials =
    hits + missesWrong + missesTimeout + falseAlarms + correctRejections;

  const hitRate = targetTrials > 0 ? hits / targetTrials : 0;
  const falseAlarmRate =
    nonTargetTrials > 0 ? falseAlarms / nonTargetTrials : 0;

  const correctedHitRate = correctEdgeRate(hitRate, targetTrials);
  const correctedFalseAlarmRate = correctEdgeRate(falseAlarmRate, nonTargetTrials);

  const dPrime =
    targetTrials > 0 && nonTargetTrials > 0
      ? normalQuantile(correctedHitRate) - normalQuantile(correctedFalseAlarmRate)
      : Number.NaN;

  const correct = hits + correctRejections;
  const accuracy = decidedTrials > 0 ? correct / decidedTrials : 0;

  return {
    hits,
    missesWrong,
    missesTimeout,
    falseAlarms,
    correctRejections,
    noResponse,
    targetTrials,
    nonTargetTrials,
    decidedTrials,
    correct,
    total: decidedTrials,
    accuracy,
    hitRate,
    falseAlarmRate,
    dPrime,
    ...gradeNBack({ dPrime, hitRate, falseAlarmRate, missesTimeout, targetTrials }),
  };
}

/**
 * N-Back 分档。
 *
 * 参考区间取自信号检测研究中的常见成人表现：2-back 的 d′ 多在 1.5–3.0。
 * 本工具单轮只有 20 个试次，d′ 属于粗略估计，只适合观察自身趋势，
 * 不能当作稳定的能力测量值。
 */
function gradeNBack({ dPrime, hitRate, falseAlarmRate, missesTimeout, targetTrials }) {
  if (!Number.isFinite(dPrime)) {
    return {
      grade: "—",
      label: "样本不足",
      desc: "本轮有效试次不足，无法计算敏感度。",
    };
  }

  const detail = `命中 ${(hitRate * 100).toFixed(0)}%、虚报 ${(
    falseAlarmRate * 100
  ).toFixed(0)}%，敏感度 d′≈${dPrime.toFixed(2)}。`;

  if (missesTimeout >= 4) {
    return {
      grade: "C",
      label: "负载偏高",
      desc: `${detail}有 ${missesTimeout} 次超时未答，说明 ${targetTrials} 个目标试次中没能持续保持住记忆负载。`,
    };
  }

  if (dPrime >= 2) {
    return {
      grade: "A",
      label: "敏感度较高",
      desc: `${detail}本轮命中率与抑制表现都处于常见成人的较高区间。`,
    };
  }

  if (dPrime >= 1.5) {
    return {
      grade: "A",
      label: "敏感度良好",
      desc: `${detail}落在常见成人的常见区间内。`,
    };
  }

  if (dPrime >= 1) {
    return {
      grade: "B",
      label: "敏感度中等",
      desc: `${detail}命中或抑制其中一项偏弱，可继续练习观察变化。`,
    };
  }

  return {
    grade: "C",
    label: "敏感度偏低",
    desc: `${detail}本轮命中与抑制的表现都低于常见区间。`,
  };
}

/**
 * Stroop 评分。
 *
 * 需要同时包含一致试次（词义与字体颜色相同）和不一致试次，
 * 才能算出干扰效应：不一致条件的平均反应时减去一致条件的平均反应时。
 * 差值为正表示出现了干扰效应，数值越大说明越容易被词义牵走。
 *
 * @param {Array<{congruent:boolean, reactionMs:number, correct:boolean}>} trials
 */
export function scoreStroop(trials) {
  const list = Array.isArray(trials) ? trials : [];

  let correct = 0;
  let congruentRtSum = 0;
  let congruentCount = 0;
  let incongruentRtSum = 0;
  let incongruentCount = 0;

  for (const trial of list) {
    if (!trial || typeof trial !== "object") continue;
    const reactionMs = Number(trial.reactionMs);
    const validRt = Number.isFinite(reactionMs) && reactionMs >= 0;

    if (trial.correct) correct += 1;

    if (trial.congruent) {
      congruentCount += 1;
      if (validRt) congruentRtSum += reactionMs;
    } else {
      incongruentCount += 1;
      if (validRt) incongruentRtSum += reactionMs;
    }
  }

  const total = list.length;
  const accuracy = total > 0 ? correct / total : 0;

  const meanCongruent =
    congruentCount > 0 ? congruentRtSum / congruentCount : Number.NaN;
  const meanIncongruent =
    incongruentCount > 0 ? incongruentRtSum / incongruentCount : Number.NaN;

  const stroopEffect =
    Number.isFinite(meanCongruent) && Number.isFinite(meanIncongruent)
      ? Math.round(meanIncongruent - meanCongruent)
      : Number.NaN;

  return {
    correct,
    total,
    accuracy,
    meanCongruent: Number.isFinite(meanCongruent)
      ? Math.round(meanCongruent)
      : null,
    meanIncongruent: Number.isFinite(meanIncongruent)
      ? Math.round(meanIncongruent)
      : null,
    stroopEffect: Number.isFinite(stroopEffect) ? stroopEffect : null,
    congruentCount,
    incongruentCount,
    ...gradeStroop({ accuracy, stroopEffect }),
  };
}

/**
 * Stroop 分档。
 *
 * 干扰效应的参考区间取自常见成人 Stroop 实验：多数在 50–150ms。
 * 准确率参考区间同样取常见成人表现。
 */
function gradeStroop({ accuracy, stroopEffect }) {
  const percent = (accuracy * 100).toFixed(0);

  if (!Number.isFinite(stroopEffect)) {
    return {
      grade: "—",
      label: "样本不足",
      desc: "本轮缺少一致条件试次，无法计算干扰效应。",
    };
  }

  const detail = `干扰效应 ${stroopEffect}ms（不一致 ${Math.round(
    stroopEffect > 0 ? stroopEffect : 0
  )}ms 量级差异），判断准确率 ${percent}%。`;

  if (stroopEffect >= 200) {
    return {
      grade: "C",
      label: "干扰明显",
      desc: `${detail}本轮词义对判断的牵动明显，可以尝试先默念「颜色」再作答。`,
    };
  }

  if (stroopEffect >= 50) {
    return {
      grade: "A",
      label: "干扰可控",
      desc: `${detail}干扰效应落在常见成人的常见区间内。`,
    };
  }

  return {
    grade: "B",
    label: "干扰偏小",
    desc: `${detail}本轮干扰效应小于常见区间，也可能是反应策略偏保守。`,
  };
}
