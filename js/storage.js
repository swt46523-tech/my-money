(function () {
  "use strict";

  // 所有本地数据都集中在这里读写，页面其他部分不直接操作 localStorage。
  const STORAGE_KEY = "myMoney.ledger.v1";
  const DATA_VERSION = 2;
  const SUPPORTED_VERSIONS = new Set([1, 2]);

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function isValidDateString(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }

  function isValidMonthString(value) {
    if (!/^\d{4}-\d{2}$/.test(value)) {
      return false;
    }

    const month = Number(value.slice(5, 7));
    return month >= 1 && month <= 12;
  }

  function normalizeTransaction(raw, index) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const type = raw.type === "income" ? "income" : raw.type === "expense" ? "expense" : null;
    const amount = Number(raw.amount);
    const date = typeof raw.date === "string" ? raw.date : "";
    const category = typeof raw.category === "string" ? raw.category.trim() : "";

    if (
      !type ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !isValidDateString(date) ||
      !category
    ) {
      return null;
    }

    const now = new Date().toISOString();

    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : `${createId()}-${index}`,
      type,
      amount,
      category: category.slice(0, 20),
      date,
      note: typeof raw.note === "string" ? raw.note.slice(0, 80) : "",
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
    };
  }

  function normalizeBudgets(source) {
    const budgets = {};
    let skippedCount = 0;

    if (!source || typeof source !== "object" || Array.isArray(source)) {
      return { budgets, skippedCount };
    }

    Object.entries(source).forEach(([month, rawBudget]) => {
      const total = Number(rawBudget && rawBudget.total);
      const rawCategories =
        rawBudget && rawBudget.categories && typeof rawBudget.categories === "object"
          ? rawBudget.categories
          : {};
      const categories = {};
      let categoryTotal = 0;

      Object.entries(rawCategories).forEach(([category, rawAmount]) => {
        const amount = Number(rawAmount);
        const cleanCategory = String(category).trim().slice(0, 20);

        if (
          cleanCategory &&
          Number.isSafeInteger(amount) &&
          amount >= 0
        ) {
          if (amount > 0) {
            categories[cleanCategory] = amount;
            categoryTotal += amount;
          }
        }
      });

      if (
        !isValidMonthString(month) ||
        !Number.isSafeInteger(total) ||
        total <= 0 ||
        categoryTotal > total
      ) {
        skippedCount += 1;
        return;
      }

      budgets[month] = {
        total,
        categories,
      };
    });

    return { budgets, skippedCount };
  }

  function loadLedger() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);

      if (!raw) {
        return { ok: true, transactions: [], budgets: {} };
      }

      const parsed = JSON.parse(raw);
      const source = Array.isArray(parsed)
        ? parsed
        : parsed && SUPPORTED_VERSIONS.has(parsed.version)
          ? parsed.transactions
          : null;

      if (!Array.isArray(source)) {
        throw new Error("账本数据格式不正确");
      }

      const transactions = source
        .map(normalizeTransaction)
        .filter(Boolean);
      const skippedTransactionCount = source.length - transactions.length;
      const budgetResult = normalizeBudgets(parsed && parsed.budgets);
      const warnings = [];

      if (skippedTransactionCount > 0) {
        warnings.push(
          `有 ${skippedTransactionCount} 条无法识别的账单已被跳过`,
        );
      }

      if (budgetResult.skippedCount > 0) {
        warnings.push(
          `有 ${budgetResult.skippedCount} 个月的预算数据格式异常`,
        );
      }

      return {
        ok: true,
        transactions,
        budgets: budgetResult.budgets,
        warning: warnings.length
          ? `${warnings.join("，")}；其余数据可以正常使用。`
          : "",
      };
    } catch (error) {
      return {
        ok: false,
        transactions: [],
        budgets: {},
        error:
          error instanceof SyntaxError
            ? "本地账本数据无法解析。请先确认浏览器数据没有异常，再尝试继续记账。"
            : "无法读取浏览器中的本地账本数据。",
      };
    }
  }

  function saveLedger(transactions, budgets) {
    const payload = {
      version: DATA_VERSION,
      savedAt: new Date().toISOString(),
      transactions,
      budgets,
    };
    const serialized = JSON.stringify(payload);

    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);

      // 写入后立即读回检查，确保浏览器确实完成保存。
      if (window.localStorage.getItem(STORAGE_KEY) !== serialized) {
        throw new Error("保存结果校验失败");
      }

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error && error.name === "QuotaExceededError"
            ? "浏览器本地存储空间已满，暂时无法保存。"
            : "浏览器未能保存数据，请检查是否启用了隐私模式或限制了网站存储。",
      };
    }
  }

  window.MyMoneyStorage = {
    createId,
    isValidDateString,
    isValidMonthString,
    loadLedger,
    saveLedger,
  };
})();
