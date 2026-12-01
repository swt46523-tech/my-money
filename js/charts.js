(function () {
  "use strict";

  const currencyFormatter = new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  });

  function getMonthKey(year, monthIndex) {
    return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  }

  function getSixMonthKeys(endMonth) {
    const match = /^(\d{4})-(\d{2})$/.exec(endMonth);

    if (!match) {
      return [];
    }

    const endYear = Number(match[1]);
    const endMonthIndex = Number(match[2]) - 1;

    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(endYear, endMonthIndex - (5 - index), 1);
      const key = getMonthKey(date.getFullYear(), date.getMonth());

      return {
        key,
        label: `${String(date.getMonth() + 1).padStart(2, "0")}月`,
        fullLabel: `${date.getFullYear()}年${date.getMonth() + 1}月`,
        income: 0,
        expense: 0,
      };
    });
  }

  function createBar(type, value, maxValue, fullLabel) {
    const bar = document.createElement("span");
    bar.className = `chart-bar ${type}`;
    bar.style.height = value > 0 ? `${Math.max((value / maxValue) * 100, 3)}%` : "0";
    bar.title = `${fullLabel}${type === "income" ? "收入" : "支出"}：${currencyFormatter.format(
      value / 100,
    )}`;
    bar.setAttribute("aria-hidden", "true");
    return bar;
  }

  function renderMonthlyChart(container, transactions, options) {
    // 图表默认展示截至当前月份的 6 个月，并按当前分类选项汇总。
    const endMonth = options.endMonth;
    const category = options.category;
    const months = getSixMonthKeys(endMonth);

    container.replaceChildren();

    if (!months.length) {
      const empty = document.createElement("p");
      empty.className = "chart-empty";
      empty.textContent = "暂时无法生成月度图表";
      container.append(empty);
      return;
    }

    const relevantTransactions = transactions.filter(
      (transaction) => category === "all" || transaction.category === category,
    );

    relevantTransactions.forEach((transaction) => {
      const monthKey = transaction.date.slice(0, 7);
      const month = months.find((item) => item.key === monthKey);

      if (month) {
        month[transaction.type] += transaction.amount;
      }
    });

    const hasData = relevantTransactions.some((transaction) =>
      months.some((month) => month.key === transaction.date.slice(0, 7)),
    );

    if (!hasData) {
      const empty = document.createElement("p");
      empty.className = "chart-empty";
      empty.textContent = "这 6 个月还没有可展示的账单";
      container.append(empty);
      return;
    }

    const maxValue = Math.max(
      1,
      ...months.flatMap((month) => [month.income, month.expense]),
    );

    months.forEach((month) => {
      const monthColumn = document.createElement("div");
      monthColumn.className = "chart-month";

      const bars = document.createElement("div");
      bars.className = "chart-bars";
      bars.append(
        createBar("income", month.income, maxValue, month.fullLabel),
        createBar("expense", month.expense, maxValue, month.fullLabel),
      );

      const label = document.createElement("span");
      label.className = "chart-month-label";
      label.textContent = month.label;

      monthColumn.append(bars, label);
      container.append(monthColumn);
    });
  }

  window.MyMoneyCharts = {
    renderMonthlyChart,
  };
})();
