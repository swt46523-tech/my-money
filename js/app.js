(function () {
  "use strict";

  const storage = window.MyMoneyStorage;
  const charts = window.MyMoneyCharts;

  const CATEGORIES = {
    expense: ["餐饮", "交通", "购物", "娱乐", "住房", "医疗", "教育", "人情", "其他"],
    income: ["工资", "奖金", "兼职", "理财", "其他"],
  };

  const ALL_CATEGORIES = [...new Set([...CATEGORIES.expense, ...CATEGORIES.income])];

  const currencyFormatter = new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const elements = {
    storageAlert: document.querySelector("#storageAlert"),
    storageAlertText: document.querySelector("#storageAlertText"),
    dismissStorageAlert: document.querySelector("#dismissStorageAlert"),
    jumpToForm: document.querySelector("#jumpToForm"),
    budgetMonth: document.querySelector("#budgetMonth"),
    budgetForm: document.querySelector("#budgetForm"),
    budgetTotalInput: document.querySelector("#budgetTotalInput"),
    budgetCategoryInputs: document.querySelector("#budgetCategoryInputs"),
    budgetUnallocated: document.querySelector("#budgetUnallocated"),
    budgetError: document.querySelector("#budgetError"),
    saveBudget: document.querySelector("#saveBudget"),
    budgetTotalAmount: document.querySelector("#budgetTotalAmount"),
    budgetSpentAmount: document.querySelector("#budgetSpentAmount"),
    budgetRemainingAmount: document.querySelector("#budgetRemainingAmount"),
    budgetRemainingHint: document.querySelector("#budgetRemainingHint"),
    budgetUsageText: document.querySelector("#budgetUsageText"),
    budgetUsagePercent: document.querySelector("#budgetUsagePercent"),
    budgetTotalProgress: document.querySelector("#budgetTotalProgress"),
    budgetTotalBar: document.querySelector("#budgetTotalBar"),
    budgetAllocationSummary: document.querySelector("#budgetAllocationSummary"),
    budgetProgressList: document.querySelector("#budgetProgressList"),
    budgetProgressEmpty: document.querySelector("#budgetProgressEmpty"),
    transactionFormCard: document.querySelector("#transactionFormCard"),
    transactionForm: document.querySelector("#transactionForm"),
    formModeLabel: document.querySelector("#formModeLabel"),
    formTitle: document.querySelector("#formTitle"),
    amount: document.querySelector("#amount"),
    category: document.querySelector("#category"),
    date: document.querySelector("#date"),
    note: document.querySelector("#note"),
    formError: document.querySelector("#formError"),
    submitButton: document.querySelector("#submitButton"),
    cancelEdit: document.querySelector("#cancelEdit"),
    monthlyChart: document.querySelector("#monthlyChart"),
    chartCaption: document.querySelector("#chartCaption"),
    summaryPeriod: document.querySelector("#summaryPeriod"),
    totalIncome: document.querySelector("#totalIncome"),
    totalExpense: document.querySelector("#totalExpense"),
    totalBalance: document.querySelector("#totalBalance"),
    balanceLabel: document.querySelector("#balanceLabel"),
    incomeCount: document.querySelector("#incomeCount"),
    expenseCount: document.querySelector("#expenseCount"),
    monthFilter: document.querySelector("#monthFilter"),
    categoryFilter: document.querySelector("#categoryFilter"),
    clearFilters: document.querySelector("#clearFilters"),
    transactionCount: document.querySelector("#transactionCount"),
    transactionList: document.querySelector("#transactionList"),
    emptyLedger: document.querySelector("#emptyLedger"),
    emptyTitle: document.querySelector("#emptyTitle"),
    emptyText: document.querySelector("#emptyText"),
    emptyAddButton: document.querySelector("#emptyAddButton"),
    deleteDialog: document.querySelector("#deleteDialog"),
    deleteDescription: document.querySelector("#deleteDescription"),
    cancelDelete: document.querySelector("#cancelDelete"),
    confirmDelete: document.querySelector("#confirmDelete"),
    toast: document.querySelector("#toast"),
  };

  let transactions = [];
  let budgets = {};
  let editingId = null;
  let pendingDeleteId = null;
  let toastTimer = null;
  let filterState = {
    month: "all",
    category: "all",
  };

  // ---------- 日期、金额和选项的格式化 ----------

  function todayString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function currentMonthString() {
    return todayString().slice(0, 7);
  }

  function formatMonth(monthKey) {
    const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
    return match ? `${match[1]}年${Number(match[2])}月` : monthKey;
  }

  function formatDate(dateString) {
    const [, month, day] = dateString.split("-");
    return `${Number(month)}月${day}日`;
  }

  function formatMoney(cents) {
    return currencyFormatter.format(cents / 100);
  }

  function getSelectedType() {
    const selected = elements.transactionForm.querySelector(
      'input[name="type"]:checked',
    );
    return selected ? selected.value : "expense";
  }

  function setSelectedType(type) {
    const input = elements.transactionForm.querySelector(
      `input[name="type"][value="${type}"]`,
    );

    if (input) {
      input.checked = true;
    }
  }

  function populateSelect(select, options, selectedValue, allLabel) {
    select.replaceChildren();

    if (allLabel) {
      const allOption = document.createElement("option");
      allOption.value = "all";
      allOption.textContent = allLabel;
      select.append(allOption);
    }

    options.forEach((optionData) => {
      const value = typeof optionData === "string" ? optionData : optionData.value;
      const label = typeof optionData === "string" ? optionData : optionData.label;
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    });

    const hasSelectedValue = [...select.options].some(
      (option) => option.value === selectedValue,
    );
    select.value = hasSelectedValue
      ? selectedValue
      : allLabel
        ? "all"
        : options[0];
  }

  function updateCategoryOptions(selectedValue) {
    populateSelect(elements.category, CATEGORIES[getSelectedType()], selectedValue);
  }

  function buildBudgetCategoryInputs() {
    elements.budgetCategoryInputs.replaceChildren();
    const fragment = document.createDocumentFragment();

    CATEGORIES.expense.forEach((categoryName, index) => {
      const label = document.createElement("label");
      label.className = "budget-category-field";

      const name = document.createElement("span");
      name.textContent = categoryName;

      const moneyInput = document.createElement("span");
      moneyInput.className = "budget-money-input";

      const currencyMark = document.createElement("span");
      currencyMark.setAttribute("aria-hidden", "true");
      currencyMark.textContent = "¥";

      const input = document.createElement("input");
      input.type = "number";
      input.inputMode = "decimal";
      input.min = "0";
      input.max = "99999999.99";
      input.step = "0.01";
      input.placeholder = "0";
      input.autocomplete = "off";
      input.id = `budget-category-${index}`;
      input.dataset.budgetCategory = categoryName;
      input.setAttribute("aria-label", `${categoryName}预算`);

      moneyInput.append(currencyMark, input);
      label.append(name, moneyInput);
      fragment.append(label);
    });

    elements.budgetCategoryInputs.append(fragment);
  }

  function getBudgetMonth() {
    const value = elements.budgetMonth.value;
    return storage.isValidMonthString(value) ? value : currentMonthString();
  }

  function parseOptionalCents(value) {
    const normalized = String(value).trim();

    if (!normalized) {
      return 0;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
      return null;
    }

    const amount = Number(normalized);
    if (!Number.isFinite(amount) || amount < 0 || amount > 99999999.99) {
      return null;
    }

    return Math.round(amount * 100);
  }

  function readBudgetCategoryValues() {
    const categories = {};
    let total = 0;
    const inputs = elements.budgetCategoryInputs.querySelectorAll(
      "input[data-budget-category]",
    );

    for (const input of inputs) {
      const amount = parseOptionalCents(input.value);

      if (amount === null) {
        return {
          ok: false,
          input,
          error: "分类预算必须是 0 或正数，并且最多保留两位小数。",
        };
      }

      if (amount > 0) {
        categories[input.dataset.budgetCategory] = amount;
        total += amount;
      }
    }

    return { ok: true, categories, total };
  }

  function clearBudgetError() {
    elements.budgetError.textContent = "";
    elements.budgetTotalInput.removeAttribute("aria-invalid");
    elements.budgetCategoryInputs
      .querySelectorAll("input")
      .forEach((input) => input.removeAttribute("aria-invalid"));
  }

  function syncBudgetEditor(record) {
    elements.budgetTotalInput.value = record
      ? (record.total / 100).toFixed(2)
      : "";
    elements.budgetCategoryInputs
      .querySelectorAll("input[data-budget-category]")
      .forEach((input) => {
        const amount = record?.categories?.[input.dataset.budgetCategory] || 0;
        input.value = amount > 0 ? (amount / 100).toFixed(2) : "";
      });

    clearBudgetError();
    updateBudgetAllocationHint();
  }

  function updateBudgetAllocationHint() {
    const total = parseAmountToCents(elements.budgetTotalInput.value);
    const categoryResult = readBudgetCategoryValues();

    elements.budgetUnallocated.classList.remove("over");

    if (!total) {
      elements.budgetUnallocated.textContent = "请先填写总预算";
      return;
    }

    if (!categoryResult.ok) {
      elements.budgetUnallocated.textContent = "请检查分类金额";
      elements.budgetUnallocated.classList.add("over");
      return;
    }

    const unallocated = total - categoryResult.total;
    if (unallocated < 0) {
      elements.budgetUnallocated.textContent = `超出总预算 ${formatMoney(
        Math.abs(unallocated),
      )}`;
      elements.budgetUnallocated.classList.add("over");
      return;
    }

    elements.budgetUnallocated.textContent = `未分配 ${formatMoney(unallocated)}`;
  }

  function createBudgetProgressRow(categoryName, spent, categoryBudget) {
    const item = document.createElement("div");
    item.className = "budget-item-progress";

    const isUnbudgeted = categoryBudget <= 0 && spent > 0;
    const isOver = categoryBudget > 0 && spent > categoryBudget;
    const percentage =
      categoryBudget > 0
        ? (spent / categoryBudget) * 100
        : spent > 0
          ? 100
          : 0;

    item.classList.toggle("over", isOver);
    item.classList.toggle("unbudgeted", isUnbudgeted);

    const meta = document.createElement("div");
    meta.className = "budget-item-meta";

    const name = document.createElement("strong");
    name.textContent = categoryName;

    const detail = document.createElement("span");
    if (isUnbudgeted) {
      detail.textContent = `已用 ${formatMoney(spent)} · 未设分类预算`;
    } else if (isOver) {
      detail.textContent = `${formatMoney(spent)} / ${formatMoney(
        categoryBudget,
      )} · 超支 ${formatMoney(spent - categoryBudget)}`;
    } else {
      detail.textContent = `${formatMoney(spent)} / ${formatMoney(
        categoryBudget,
      )} · 剩余 ${formatMoney(categoryBudget - spent)}`;
    }

    const progress = document.createElement("div");
    progress.className = "budget-progress";
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", `${categoryName}预算使用进度`);
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
    progress.setAttribute(
      "aria-valuenow",
      String(Math.min(100, Math.round(percentage))),
    );

    const bar = document.createElement("span");
    bar.style.width = `${Math.min(100, percentage)}%`;

    progress.append(bar);
    meta.append(name, detail);
    item.append(meta, progress);
    return item;
  }

  function renderBudgetBreakdown(record, spentByCategory) {
    const rows = CATEGORIES.expense
      .map((categoryName) => ({
        categoryName,
        spent: spentByCategory[categoryName] || 0,
        budget: record?.categories?.[categoryName] || 0,
      }))
      .filter((item) => item.budget > 0 || item.spent > 0);

    elements.budgetProgressList.replaceChildren();
    elements.budgetProgressEmpty.hidden = rows.length > 0;

    if (record) {
      const allocated = Object.values(record.categories).reduce(
        (total, amount) => total + amount,
        0,
      );
      const unallocated = record.total - allocated;
      elements.budgetAllocationSummary.textContent =
        unallocated > 0
          ? `已分配 ${formatMoney(allocated)} · 未分配 ${formatMoney(unallocated)}`
          : `已分配 ${formatMoney(allocated)} · 全部分配`;
    } else {
      elements.budgetAllocationSummary.textContent =
        "本月尚未保存预算，当前支出按未分配额度显示";
    }

    const fragment = document.createDocumentFragment();
    rows.forEach((item) => {
      fragment.append(
        createBudgetProgressRow(item.categoryName, item.spent, item.budget),
      );
    });
    elements.budgetProgressList.append(fragment);
  }

  function renderBudget(options) {
    const syncEditor = Boolean(options && options.syncEditor);
    const month = getBudgetMonth();

    if (!storage.isValidMonthString(elements.budgetMonth.value)) {
      elements.budgetMonth.value = month;
    }

    const record = budgets[month];
    const spentByCategory = {};
    let spentTotal = 0;

    transactions.forEach((transaction) => {
      if (
        transaction.type === "expense" &&
        transaction.date.startsWith(month)
      ) {
        spentTotal += transaction.amount;
        spentByCategory[transaction.category] =
          (spentByCategory[transaction.category] || 0) + transaction.amount;
      }
    });

    const total = record?.total || 0;
    const remaining = record ? total - spentTotal : null;
    const rawPercentage = total > 0 ? (spentTotal / total) * 100 : 0;
    const visiblePercentage = Math.min(100, rawPercentage);

    elements.budgetSpentAmount.textContent = formatMoney(spentTotal);

    if (record) {
      elements.budgetTotalAmount.textContent = formatMoney(total);
      elements.budgetRemainingAmount.textContent = formatMoney(remaining);
      elements.budgetRemainingHint.textContent =
        remaining < 0 ? "本月已经超支" : "总预算减去当月支出";
      elements.budgetUsageText.textContent = `已使用 ${formatMoney(
        spentTotal,
      )} / ${formatMoney(total)}`;
      elements.budgetUsagePercent.textContent = `${Math.round(
        rawPercentage,
      )}%`;
    } else {
      elements.budgetTotalAmount.textContent = "未设置";
      elements.budgetRemainingAmount.textContent = "—";
      elements.budgetRemainingHint.textContent = "设置预算后自动计算";
      elements.budgetUsageText.textContent = `${formatMonth(
        month,
      )}尚未设置预算`;
      elements.budgetUsagePercent.textContent = "0%";
    }

    const remainingCard = elements.budgetRemainingAmount.closest(".budget-stat");
    remainingCard?.classList.toggle("over", remaining !== null && remaining < 0);
    elements.budgetRemainingAmount.classList.toggle(
      "negative",
      remaining !== null && remaining < 0,
    );

    const usageCard = elements.budgetTotalBar.closest(".budget-usage");
    usageCard?.classList.toggle("over", rawPercentage > 100);
    elements.budgetTotalBar.style.width = `${visiblePercentage}%`;
    elements.budgetTotalProgress.setAttribute(
      "aria-valuenow",
      String(Math.round(visiblePercentage)),
    );

    renderBudgetBreakdown(record, spentByCategory);

    if (syncEditor) {
      syncBudgetEditor(record);
    } else {
      updateBudgetAllocationHint();
    }
  }

  function handleBudgetSubmit(event) {
    event.preventDefault();
    clearBudgetError();

    const month = getBudgetMonth();
    const total = parseAmountToCents(elements.budgetTotalInput.value);
    const categoryResult = readBudgetCategoryValues();

    if (!total) {
      elements.budgetError.textContent =
        "请输入大于 0 且最多保留两位小数的总预算。";
      elements.budgetTotalInput.setAttribute("aria-invalid", "true");
      elements.budgetTotalInput.focus();
      return;
    }

    if (!categoryResult.ok) {
      elements.budgetError.textContent = categoryResult.error;
      categoryResult.input.setAttribute("aria-invalid", "true");
      categoryResult.input.focus();
      return;
    }

    if (categoryResult.total > total) {
      elements.budgetError.textContent = `分类预算合计 ${formatMoney(
        categoryResult.total,
      )}，已超过总预算 ${formatMoney(total)}。请调低分类金额。`;
      return;
    }

    const nextBudgets = {
      ...budgets,
      [month]: {
        total,
        categories: categoryResult.categories,
      },
    };

    commitLedger(
      transactions,
      nextBudgets,
      `${formatMonth(month)}预算已保存`,
      { syncBudgetEditor: true },
    );
  }

  // ---------- 筛选、统计和页面渲染 ----------

  function getFilteredTransactions() {
    return transactions.filter((transaction) => {
      const matchesMonth =
        filterState.month === "all" ||
        transaction.date.startsWith(filterState.month);
      const matchesCategory =
        filterState.category === "all" ||
        transaction.category === filterState.category;
      return matchesMonth && matchesCategory;
    });
  }

  function getMonthOptions() {
    const months = [...new Set(transactions.map((item) => item.date.slice(0, 7)))];

    if (!months.includes(currentMonthString())) {
      months.push(currentMonthString());
    }

    return months
      .sort()
      .reverse()
      .map((month) => ({ value: month, label: formatMonth(month) }));
  }

  function updateFilterOptions() {
    populateSelect(
      elements.monthFilter,
      getMonthOptions(),
      filterState.month,
      "全部月份",
    );
    filterState.month = elements.monthFilter.value;

    populateSelect(
      elements.categoryFilter,
      ALL_CATEGORIES,
      filterState.category,
      "全部分类",
    );
    filterState.category = elements.categoryFilter.value;

    elements.clearFilters.disabled =
      filterState.month === "all" && filterState.category === "all";
  }

  function renderSummary(filteredTransactions) {
    const incomeTransactions = filteredTransactions.filter(
      (item) => item.type === "income",
    );
    const expenseTransactions = filteredTransactions.filter(
      (item) => item.type === "expense",
    );
    const incomeTotal = incomeTransactions.reduce(
      (total, item) => total + item.amount,
      0,
    );
    const expenseTotal = expenseTransactions.reduce(
      (total, item) => total + item.amount,
      0,
    );
    const balance = incomeTotal - expenseTotal;

    elements.totalIncome.textContent = formatMoney(incomeTotal);
    elements.totalExpense.textContent = formatMoney(expenseTotal);
    elements.totalBalance.textContent = formatMoney(balance);
    elements.totalBalance.classList.toggle("negative", balance < 0);
    elements.incomeCount.textContent = `共 ${incomeTransactions.length} 笔收入`;
    elements.expenseCount.textContent = `共 ${expenseTransactions.length} 笔支出`;
    elements.balanceLabel.textContent =
      balance > 0 ? "结余为正" : balance < 0 ? "支出较多" : "收支平衡";

    const periodParts = [];
    periodParts.push(
      filterState.month === "all" ? "全部月份" : formatMonth(filterState.month),
    );
    if (filterState.category !== "all") {
      periodParts.push(filterState.category);
    }
    elements.summaryPeriod.textContent = periodParts.join(" · ");
  }

  function createTransactionRow(transaction) {
    const row = document.createElement("article");
    row.className = `transaction-row ${transaction.type}`;

    const main = document.createElement("div");
    main.className = "transaction-main";

    const mark = document.createElement("span");
    mark.className = "category-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = transaction.type === "income" ? "入" : "出";

    const info = document.createElement("div");
    info.className = "transaction-info";

    const category = document.createElement("strong");
    category.textContent = transaction.category;

    const date = document.createElement("span");
    const typeLabel = transaction.type === "income" ? "收入" : "支出";
    date.textContent = `${formatDate(transaction.date)} · ${typeLabel}`;

    info.append(category, date);
    main.append(mark, info);

    const note = document.createElement("p");
    note.className = `transaction-note${transaction.note ? "" : " muted"}`;
    note.textContent = transaction.note || "没有备注";
    note.title = transaction.note || "没有备注";

    const amount = document.createElement("strong");
    amount.className = `transaction-amount ${transaction.type}`;
    amount.textContent = `${transaction.type === "income" ? "+" : "−"}${formatMoney(
      transaction.amount,
    )}`;

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const editButton = document.createElement("button");
    editButton.className = "row-action";
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.dataset.id = transaction.id;
    editButton.textContent = "编辑";
    editButton.setAttribute("aria-label", `编辑${transaction.category}账单`);

    const deleteButton = document.createElement("button");
    deleteButton.className = "row-action delete";
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.id = transaction.id;
    deleteButton.textContent = "删除";
    deleteButton.setAttribute("aria-label", `删除${transaction.category}账单`);

    actions.append(editButton, deleteButton);
    row.append(main, note, amount, actions);

    return row;
  }

  function renderTransactions(filteredTransactions) {
    const sorted = [...filteredTransactions].sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    elements.transactionList.replaceChildren();
    elements.transactionCount.textContent = `${sorted.length} 笔`;
    elements.transactionList.hidden = sorted.length === 0;
    elements.emptyLedger.hidden = sorted.length !== 0;

    if (sorted.length === 0) {
      const hasAnyTransactions = transactions.length > 0;
      elements.emptyTitle.textContent = hasAnyTransactions
        ? "没有符合筛选的账单"
        : "账本还是空的";
      elements.emptyText.textContent = hasAnyTransactions
        ? "可以更换月份或分类，也可以清除筛选查看全部账单。"
        : "记下第一笔收支，概览和图表就会自动更新。";
      elements.emptyAddButton.textContent = hasAnyTransactions
        ? "清除筛选"
        : "添加第一笔";
      elements.emptyAddButton.dataset.mode = hasAnyTransactions
        ? "clear"
        : "add";
      return;
    }

    const fragment = document.createDocumentFragment();
    sorted.forEach((transaction) => fragment.append(createTransactionRow(transaction)));
    elements.transactionList.append(fragment);
  }

  function renderChart() {
    const endMonth =
      filterState.month === "all" ? currentMonthString() : filterState.month;

    charts.renderMonthlyChart(elements.monthlyChart, transactions, {
      endMonth,
      category: filterState.category,
    });

    const categoryText =
      filterState.category === "all" ? "" : ` · ${filterState.category}`;
    elements.chartCaption.textContent = `截至 ${formatMonth(endMonth)} 的最近 6 个月${categoryText}`;
  }

  function renderAll(options) {
    updateFilterOptions();
    const filteredTransactions = getFilteredTransactions();
    renderSummary(filteredTransactions);
    renderTransactions(filteredTransactions);
    renderChart();
    renderBudget(options);
  }

  function showStorageAlert(message) {
    elements.storageAlertText.textContent = message;
    elements.storageAlert.hidden = false;
  }

  function hideStorageAlert() {
    elements.storageAlert.hidden = true;
  }

  function showToast(message, isError) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.toggle("error", Boolean(isError));
    elements.toast.classList.add("visible");

    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove("visible");
    }, 2800);
  }

  function commitLedger(
    nextTransactions,
    nextBudgets,
    successMessage,
    options,
  ) {
    const result = storage.saveLedger(nextTransactions, nextBudgets);

    if (!result.ok) {
      showToast(result.error, true);
      return false;
    }

    transactions = nextTransactions;
    budgets = nextBudgets;
    hideStorageAlert();
    renderAll(options);
    showToast(successMessage);
    return true;
  }

  function commitTransactions(nextTransactions, successMessage) {
    return commitLedger(
      nextTransactions,
      budgets,
      successMessage,
    );
  }

  // ---------- 表单、编辑和删除流程 ----------

  function clearFormError() {
    elements.formError.textContent = "";
    elements.amount.removeAttribute("aria-invalid");
    elements.category.removeAttribute("aria-invalid");
    elements.date.removeAttribute("aria-invalid");
  }

  function resetForm() {
    elements.transactionForm.reset();
    editingId = null;
    setSelectedType("expense");
    updateCategoryOptions(CATEGORIES.expense[0]);
    elements.date.value = todayString();
    elements.formModeLabel.textContent = "新账单";
    elements.formTitle.textContent = "记录一笔收支";
    elements.submitButton.textContent = "保存账单";
    elements.cancelEdit.hidden = true;
    clearFormError();
  }

  function scrollToForm() {
    elements.transactionFormCard.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
    });

    window.setTimeout(() => elements.amount.focus(), 280);
  }

  function startEditing(id) {
    const transaction = transactions.find((item) => item.id === id);

    if (!transaction) {
      showToast("没有找到这笔账单，请刷新页面后再试。", true);
      return;
    }

    editingId = id;
    setSelectedType(transaction.type);
    updateCategoryOptions(transaction.category);
    elements.amount.value = (transaction.amount / 100).toFixed(2);
    elements.date.value = transaction.date;
    elements.note.value = transaction.note;
    elements.formModeLabel.textContent = "正在编辑";
    elements.formTitle.textContent = "修改这笔账单";
    elements.submitButton.textContent = "保存修改";
    elements.cancelEdit.hidden = false;
    clearFormError();
    scrollToForm();
  }

  function openDeleteDialog(id) {
    const transaction = transactions.find((item) => item.id === id);

    if (!transaction) {
      showToast("没有找到这笔账单，请刷新页面后再试。", true);
      return;
    }

    pendingDeleteId = id;
    elements.deleteDescription.textContent = `即将删除 ${formatDate(
      transaction.date,
    )} 的「${transaction.category}」${formatMoney(transaction.amount)}。删除后无法撤销。`;

    if (typeof elements.deleteDialog.showModal === "function") {
      elements.deleteDialog.showModal();
    } else {
      const shouldDelete = window.confirm("确定要删除这笔账单吗？删除后无法撤销。");
      if (shouldDelete) {
        deletePendingTransaction();
      }
    }
  }

  function closeDeleteDialog() {
    pendingDeleteId = null;
    if (elements.deleteDialog.open) {
      elements.deleteDialog.close();
    }
  }

  function deletePendingTransaction() {
    if (!pendingDeleteId) {
      return;
    }

    const nextTransactions = transactions.filter(
      (item) => item.id !== pendingDeleteId,
    );
    const saved = commitTransactions(nextTransactions, "账单已删除");

    if (saved) {
      pendingDeleteId = null;
      if (elements.deleteDialog.open) {
        elements.deleteDialog.close();
      }
    }
  }

  function parseAmountToCents(value) {
    const normalized = String(value).trim();

    if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
      return null;
    }

    const amount = Number(normalized);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999.99) {
      return null;
    }

    return Math.round(amount * 100);
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    clearFormError();

    const amountInCents = parseAmountToCents(elements.amount.value);
    const type = getSelectedType();
    const category = elements.category.value;
    const date = elements.date.value;
    const note = elements.note.value.trim();

    if (!amountInCents) {
      elements.formError.textContent = "请输入大于 0 且最多保留两位小数的金额。";
      elements.amount.setAttribute("aria-invalid", "true");
      elements.amount.focus();
      return;
    }

    if (!CATEGORIES[type].includes(category)) {
      elements.formError.textContent = "请选择一个有效的分类。";
      elements.category.setAttribute("aria-invalid", "true");
      elements.category.focus();
      return;
    }

    if (!storage.isValidDateString(date)) {
      elements.formError.textContent = "请选择有效的日期。";
      elements.date.setAttribute("aria-invalid", "true");
      elements.date.focus();
      return;
    }

    const now = new Date().toISOString();
    let nextTransactions;
    let successMessage;

    if (editingId) {
      const existing = transactions.find((item) => item.id === editingId);
      nextTransactions = transactions.map((item) =>
        item.id === editingId
          ? {
              ...item,
              type,
              amount: amountInCents,
              category,
              date,
              note,
              updatedAt: now,
            }
          : item,
      );
      successMessage = "账单修改已保存";

      if (!existing) {
        showToast("这笔账单已经不存在，请刷新页面后再试。", true);
        resetForm();
        return;
      }
    } else {
      nextTransactions = [
        {
          id: storage.createId(),
          type,
          amount: amountInCents,
          category,
          date,
          note,
          createdAt: now,
          updatedAt: now,
        },
        ...transactions,
      ];
      successMessage = "账单已保存";
    }

    if (commitTransactions(nextTransactions, successMessage)) {
      resetForm();
    }
  }

  // ---------- 所有页面事件只在这里集中绑定 ----------

  function bindEvents() {
    elements.jumpToForm.addEventListener("click", scrollToForm);
    elements.dismissStorageAlert.addEventListener("click", hideStorageAlert);
    elements.transactionForm.addEventListener("submit", handleFormSubmit);
    elements.budgetForm.addEventListener("submit", handleBudgetSubmit);

    elements.budgetMonth.addEventListener("change", () => {
      renderBudget({ syncEditor: true });
    });

    elements.budgetTotalInput.addEventListener("input", () => {
      clearBudgetError();
      updateBudgetAllocationHint();
    });

    elements.budgetCategoryInputs.addEventListener("input", (event) => {
      if (event.target.matches("input[data-budget-category]")) {
        event.target.removeAttribute("aria-invalid");
        clearBudgetError();
        updateBudgetAllocationHint();
      }
    });

    elements.transactionForm.addEventListener("change", (event) => {
      if (event.target.name === "type") {
        updateCategoryOptions();
      }
    });

    elements.amount.addEventListener("input", clearFormError);
    elements.category.addEventListener("change", clearFormError);
    elements.date.addEventListener("change", clearFormError);

    elements.cancelEdit.addEventListener("click", () => {
      resetForm();
      showToast("已取消编辑");
    });

    elements.monthFilter.addEventListener("change", () => {
      filterState.month = elements.monthFilter.value;
      if (filterState.month !== "all") {
        elements.budgetMonth.value = filterState.month;
      }
      renderAll({ syncBudgetEditor: filterState.month !== "all" });
    });

    elements.categoryFilter.addEventListener("change", () => {
      filterState.category = elements.categoryFilter.value;
      renderAll();
    });

    elements.clearFilters.addEventListener("click", () => {
      filterState = { month: "all", category: "all" };
      renderAll();
    });

    elements.transactionList.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");

      if (!button) {
        return;
      }

      if (button.dataset.action === "edit") {
        startEditing(button.dataset.id);
      }

      if (button.dataset.action === "delete") {
        openDeleteDialog(button.dataset.id);
      }
    });

    elements.emptyAddButton.addEventListener("click", () => {
      if (elements.emptyAddButton.dataset.mode === "clear") {
        filterState = { month: "all", category: "all" };
        renderAll();
      } else {
        scrollToForm();
      }
    });

    elements.cancelDelete.addEventListener("click", closeDeleteDialog);
    elements.confirmDelete.addEventListener("click", deletePendingTransaction);

    elements.deleteDialog.addEventListener("cancel", () => {
      pendingDeleteId = null;
    });

    elements.deleteDialog.addEventListener("click", (event) => {
      if (event.target === elements.deleteDialog) {
        closeDeleteDialog();
      }
    });
  }

  function initialize() {
    buildBudgetCategoryInputs();
    elements.budgetMonth.value = currentMonthString();
    bindEvents();
    resetForm();

    const result = storage.loadLedger();
    transactions = result.transactions;
    budgets = result.budgets;

    if (!result.ok) {
      showStorageAlert(result.error);
    } else if (result.warning) {
      showStorageAlert(result.warning);
    }

    renderAll({ syncBudgetEditor: true });

    // 浏览器有时会在页面载入后恢复旧表单值，再同步一次可确保预算输入框
    // 始终显示刚读取到的已保存预算。
    window.requestAnimationFrame(() => {
      renderBudget({ syncEditor: true });
    });
  }

  initialize();
})();
