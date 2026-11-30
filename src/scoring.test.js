import {
  correctEdgeRate,
  makeTimestamp,
  normalizeHistory,
  normalQuantile,
  scoreNBack,
  scoreSchulte,
  scoreStroop,
} from "./scoring";

describe("normalQuantile", () => {
  test("returns the standard normal quantiles at known points", () => {
    expect(normalQuantile(0.5)).toBeCloseTo(0, 6);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 4);
    expect(normalQuantile(0.8413447)).toBeCloseTo(1, 4);
    expect(normalQuantile(0.1586553)).toBeCloseTo(-1, 4);
  });

  test("rejects probabilities outside the open unit interval", () => {
    expect(Number.isNaN(normalQuantile(0))).toBe(true);
    expect(Number.isNaN(normalQuantile(1))).toBe(true);
    expect(Number.isNaN(normalQuantile(0.5 + 1))).toBe(true);
  });
});

describe("correctEdgeRate", () => {
  test("keeps interior rates unchanged", () => {
    expect(correctEdgeRate(0.75, 20)).toBe(0.75);
  });

  test("applies the log-linear correction at both edges", () => {
    expect(correctEdgeRate(1, 20)).toBeCloseTo(0.975, 6);
    expect(correctEdgeRate(0, 20)).toBeCloseTo(0.025, 6);
  });

  test("falls back to the chance level when there are no trials", () => {
    expect(correctEdgeRate(1, 0)).toBe(0.5);
  });
});

describe("makeTimestamp", () => {
  test("records a local date, a local time and a sortable UTC key", () => {
    const stamp = makeTimestamp(new Date(2026, 10, 22, 9, 8, 7));

    expect(stamp.date).toBe("2026-11-22");
    expect(stamp.clockTime).toBe("09:08:07");
    expect(stamp.at).toBe(new Date(2026, 10, 22, 9, 8, 7).toISOString());
  });

  test("does not collide with the duration field used in history records", () => {
    const stamp = makeTimestamp(new Date(2026, 10, 22, 9, 8, 7));

    expect(stamp.time).toBeUndefined();
  });
});

describe("normalizeHistory", () => {
  test("keeps records that already carry a full timestamp", () => {
    const entries = normalizeHistory([
      {
        at: "2026-11-22T01:00:00.000Z",
        date: "2026-11-22",
        clockTime: "09:00:00",
      },
    ]);

    expect(entries).toHaveLength(1);
    expect(entries[0].legacy).toBe(false);
    expect(entries[0].date).toBe("2026-11-22");
    expect(entries[0].clockTime).toBe("09:00:00");
  });

  test("marks records that only stored a clock time as legacy", () => {
    const entries = normalizeHistory([{ accuracy: 80, date: "02:20:02" }]);

    expect(entries).toHaveLength(1);
    expect(entries[0].legacy).toBe(true);
    expect(entries[0].date).toBeNull();
    expect(entries[0].clockTime).toBe("02:20:02");
  });

  test("drops entries that are not objects", () => {
    expect(normalizeHistory([null, undefined, "x", 3])).toEqual([]);
    expect(normalizeHistory(null)).toEqual([]);
  });
});

describe("scoreSchulte", () => {
  test("derives per-cell time from the completion time", () => {
    const result = scoreSchulte({ timeSeconds: 20, errors: 0 });

    expect(result.msPerCell).toBe(800);
    expect(result.errors).toBe(0);
    expect(result.errorRate).toBe(0);
    expect(result.grade).toBe("A");
  });

  test("counts wrong clicks against the score", () => {
    const result = scoreSchulte({ timeSeconds: 15, errors: 20 });

    expect(result.msPerCell).toBe(600);
    expect(result.errorRate).toBeCloseTo(20 / 45, 6);
    expect(result.grade).toBe("D");
    expect(result.desc).toContain("错误点击");
  });

  test("caps the grade when many clicks are wrong regardless of speed", () => {
    const result = scoreSchulte({ timeSeconds: 8, errors: 5 });

    expect(result.msPerCell).toBe(320);
    expect(result.grade).toBe("C");
  });

  test("does not award the top grade to a run that had wrong clicks", () => {
    const result = scoreSchulte({ timeSeconds: 10, errors: 1 });

    expect(result.msPerCell).toBe(400);
    expect(result.grade).toBe("B");
    expect(result.desc).toContain("误点");
  });

  test("awards the top grade only to a clean fast run", () => {
    const result = scoreSchulte({ timeSeconds: 10, errors: 0 });

    expect(result.grade).toBe("S");
    expect(result.desc).toContain("零误点");
  });

  test("reports no grade when there is no completion time", () => {
    const result = scoreSchulte({ timeSeconds: 0, errors: 0 });

    expect(result.grade).toBe("—");
    expect(result.msPerCell).toBe(0);
  });
});

describe("scoreNBack", () => {
  const sequence = ["B", "C", "B", "F"];

  test("separates wrong answers from timeouts", () => {
    const result = scoreNBack(sequence, 2, {
      2: { answered: true, value: true },
      3: { answered: true, value: false },
    });

    expect(result.hits).toBe(1);
    expect(result.missesWrong).toBe(0);
    expect(result.missesTimeout).toBe(0);
    expect(result.falseAlarms).toBe(0);
    expect(result.correctRejections).toBe(1);
    expect(result.noResponse).toBe(0);
  });

  test("counts an unanswered target trial as a timeout rather than a wrong answer", () => {
    const result = scoreNBack(sequence, 2, {
      3: { answered: false, value: false },
    });

    expect(result.missesTimeout).toBe(1);
    expect(result.missesWrong).toBe(0);
    // index 3 是非目标试次，同样未作答，单独计入 noResponse
    expect(result.noResponse).toBe(1);
  });

  test("excludes unanswered non-target trials from the false alarm denominator", () => {
    const result = scoreNBack(sequence, 2, {});

    expect(result.noResponse).toBe(1);
    expect(result.nonTargetTrials).toBe(0);
    expect(result.falseAlarmRate).toBe(0);
  });

  test("computes a finite sensitivity when a target rate hits the ceiling", () => {
    const result = scoreNBack(sequence, 2, {
      2: { answered: true, value: true },
      3: { answered: true, value: false },
    });

    expect(Number.isFinite(result.dPrime)).toBe(true);
    expect(result.hitRate).toBe(1);
    expect(result.falseAlarmRate).toBe(0);
  });

  test("reports an unusable grade when there are no target trials", () => {
    const result = scoreNBack(["B", "C"], 1, {});

    expect(result.grade).toBe("—");
    expect(Number.isNaN(result.dPrime)).toBe(true);
  });

  test("keeps accepting the legacy boolean response shape", () => {
    const result = scoreNBack(sequence, 1, { 1: false, 2: false, 3: false });

    expect(result.correct).toBe(3);
    expect(result.total).toBe(3);
    expect(result.accuracy).toBe(1);
  });
});

describe("scoreStroop", () => {
  test("computes the interference effect from congruent and incongruent trials", () => {
    const result = scoreStroop([
      { congruent: true, reactionMs: 500, correct: true },
      { congruent: true, reactionMs: 520, correct: true },
      { congruent: false, reactionMs: 700, correct: true },
      { congruent: false, reactionMs: 760, correct: true },
    ]);

    expect(result.meanCongruent).toBe(510);
    expect(result.meanIncongruent).toBe(730);
    expect(result.stroopEffect).toBe(220);
    expect(result.accuracy).toBe(1);
  });

  test("reports no interference effect when a condition is missing", () => {
    const result = scoreStroop([
      { congruent: false, reactionMs: 700, correct: true },
      { congruent: false, reactionMs: 760, correct: true },
    ]);

    expect(result.stroopEffect).toBeNull();
    expect(result.grade).toBe("—");
  });

  test("counts wrong answers against the accuracy", () => {
    const result = scoreStroop([
      { congruent: true, reactionMs: 500, correct: true },
      { congruent: false, reactionMs: 700, correct: false },
    ]);

    expect(result.correct).toBe(1);
    expect(result.total).toBe(2);
    expect(result.accuracy).toBe(0.5);
  });
});
