import { createHourlyLookup } from "./hourly-detail.mjs?v=20261210";
import { readMirrorRevenue } from "./read-mirror-revenue.mjs";
import { createRevenueChart } from "./revenue-chart.mjs?v=20261210";

const monthSelect = document.getElementById("report-month");
const cumulativeTotal = document.getElementById("revenue-cumulative-total");
const cumulativePeriod = document.getElementById("revenue-cumulative-period");
const monthlyTotal = document.getElementById("revenue-month-total");
const dailyAverage = document.getElementById("revenue-day-average");
const highestDay = document.getElementById("revenue-day-peak");
const tableBody = document.getElementById("revenue-rows");
const tableScroll = tableBody.closest(".table-wrap");
const canvas = document.getElementById("revenue-chart");
const curveHelp = document.getElementById("curve-help");
const curveModes = document.querySelector(".curve-modes");
const pointDate = document.getElementById("curve-date");
const pointAmount = document.getElementById("curve-amount");
const syncTime = document.getElementById("report-synced-at");
const syncStatus = document.getElementById("report-sync-status");

const amountFormat = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const syncedTimeFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  dateStyle: "short",
  timeStyle: "short",
  hourCycle: "h23",
});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const params = new URL(location.href).searchParams;
let linkedDate = params.get("date");
if (!datePattern.test(linkedDate)) linkedDate = null;
let requestedMonth = linkedDate?.slice(0, 7) ?? params.get("month");
let selectedMonth;
let selectedDay;
let selectedCurveMonth;
let curveMode = "monthly";
let lastPayload;
let lastSyncTime = -Infinity;

let days = new Map();
let months = new Map();
let monthlySeries = [];

const chart = createRevenueChart(canvas, showPoint);
const hourlyLookup = createHourlyLookup({ selectMonth: selectReportMonth, displayAmount });

function displayAmount(cents) {
  return `${amountFormat.format(cents / 100)} 元`;
}

function displayMonth(key) {
  const [year, month] = key.split("-");
  return `${year} 年 ${Number(month)} 月`;
}

function buildSnapshot(payload) {
  if (!payload || !Array.isArray(payload.days)) throw new Error("Missing revenue days");
  const entries = new Map();
  const validCents = cents => Number.isSafeInteger(cents) && cents >= 0;
  const sum = values => values.reduce((total, value) => total + value, 0);

  for (const row of payload.days) {
    if (typeof row?.date !== "string" || !datePattern.test(row.date) || entries.has(row.date) ||
      !Array.isArray(row.amounts) || row.amounts.length !== 5 || !row.amounts.every(validCents) ||
      !Array.isArray(row.hours) || row.hours.length > 24 || !row.hours.every(validCents)) {
      throw new Error("Invalid revenue day");
    }
    const totalCents = sum(row.hours);
    if (totalCents !== sum(row.amounts)) throw new Error("Inconsistent revenue total");
    entries.set(row.date, { ...row, totalCents });
  }

  const syncedDays = new Map([...entries].sort(([a], [b]) => a.localeCompare(b)));
  const syncedMonths = new Map();
  for (const day of syncedDays.values()) {
    const month = day.date.slice(0, 7);
    if (!syncedMonths.has(month)) syncedMonths.set(month, { month, totalCents: 0, rows: [] });
    const item = syncedMonths.get(month);
    item.rows.push(day);
    item.totalCents += day.totalCents;
  }

  let runningTotal = 0;
  const series = [...syncedMonths.values()].map(month => ({
    ...month,
    cumulativeCents: runningTotal += month.totalCents,
  }));
  return { syncedDays, syncedMonths, series };
}

function showPoint(index) {
  const daily = curveMode === "daily";
  const selected = daily ? months.get(selectedMonth)?.rows[index] : monthlySeries[index];
  if (!selected) {
    pointDate.removeAttribute("datetime");
    pointDate.textContent = "";
    pointAmount.textContent = "";
    return;
  }

  if (daily) selectedDay = selected.date;
  else selectedCurveMonth = selected.month;
  const key = daily ? selected.date : selected.month;
  const dateText = daily ? key : displayMonth(key);
  const label = daily ? (selected.hours.length === 24 ? "当日收益" : "当日累计") : "当月收益";
  const amount = `${label} ${displayAmount(selected.totalCents)}`;
  pointDate.dateTime = key;
  if (pointDate.textContent !== dateText) pointDate.textContent = dateText;
  if (pointAmount.textContent !== amount) pointAmount.textContent = amount;
}

function renderCurve(revealSelection = false) {
  const daily = curveMode === "daily";
  const rows = daily ? months.get(selectedMonth)?.rows ?? [] : monthlySeries;
  const field = daily ? "date" : "month";
  const selection = daily ? selectedDay : selectedCurveMonth;
  const index = rows.findIndex(row => row[field] === selection);
  const active = index >= 0 ? index : rows.length - 1;
  const unit = daily ? "日期" : "月份";
  const instructions = `每个圆点对应下方${unit}。可左右滑动看全，或用方向键切换${unit}。`;
  canvas.setAttribute("aria-label", daily ? "每日模拟收益折线图" : "每月模拟收益折线图");
  curveHelp.textContent = rows.length ? instructions : "同步后可查看收益曲线。";
  chart.update(rows, curveMode, active, revealSelection);
  showPoint(active);
}

function renderTable(rows, resetScroll) {
  const fragment = document.createDocumentFragment();
  const previousTop = resetScroll ? 0 : tableScroll.scrollTop;
  const previousLeft = resetScroll ? 0 : tableScroll.scrollLeft;
  let linkedRow;

  for (const day of [...rows].reverse()) {
    const row = document.createElement("tr");
    const dateCell = row.insertCell();
    dateCell.textContent = day.date;
    if (day.hours.length < 24) {
      const progress = document.createElement("small");
      progress.className = "day-progress";
      progress.textContent = `已入账 ${day.hours.length}/24 小时`;
      dateCell.append(progress);
    }
    for (const cents of day.amounts) row.insertCell().textContent = displayAmount(cents);
    row.insertCell().textContent = displayAmount(day.totalCents);
    if (day.date === linkedDate) {
      row.classList.add("linked-report-date");
      linkedRow = row;
    }
    fragment.append(row);
  }

  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = row.insertCell();
    cell.colSpan = 7;
    cell.className = "empty";
    cell.textContent = "暂无已同步的每日明细";
    fragment.append(row);
  }

  tableBody.replaceChildren(fragment);
  tableScroll.scrollTop = previousTop;
  tableScroll.scrollLeft = previousLeft;
  if (linkedRow && resetScroll) {
    const heading = tableScroll.querySelector("thead");
    const headingBottom = tableScroll.getBoundingClientRect().top + heading.getBoundingClientRect().height;
    tableScroll.scrollTop += linkedRow.getBoundingClientRect().top - headingBottom;
  }
}

function renderMonth(resetSelection = false, resetLookup = resetSelection) {
  const month = monthlySeries.find(item => item.month === selectedMonth);
  const rows = month?.rows ?? [];
  const closedTotals = rows.filter(row => row.hours.length === 24).map(row => row.totalCents);
  const firstMonth = monthlySeries[0]?.month;
  const dayForLink = days.get(linkedDate);
  const defaultDate = dayForLink && dayForLink.date.slice(0, 7) === selectedMonth
    ? dayForLink.date
    : rows.at(-1)?.date;
  if (resetSelection) {
    selectedCurveMonth = selectedMonth;
    selectedDay = defaultDate;
  }

  monthSelect.value = selectedMonth ?? "";
  monthSelect.disabled = !month;
  curveModes.disabled = !month;
  cumulativeTotal.textContent = month ? displayAmount(month.cumulativeCents) : "—";
  cumulativePeriod.textContent = month
    ? (firstMonth === month.month ? month.month : `${firstMonth} 至 ${month.month}`)
    : "";
  monthlyTotal.textContent = month ? displayAmount(month.totalCents) : "—";
  dailyAverage.textContent = closedTotals.length
    ? displayAmount(Math.round(closedTotals.reduce((total, cents) => total + cents, 0) / closedTotals.length))
    : "—";
  highestDay.textContent = closedTotals.length ? displayAmount(Math.max(...closedTotals)) : "—";

  renderTable(rows, resetSelection);
  renderCurve(resetSelection);
  hourlyLookup.update(days, selectedMonth, defaultDate, resetLookup);
}

function selectReportMonth(key) {
  if (!months.has(key)) return;
  linkedDate = null;
  requestedMonth = key;
  selectedMonth = key;
  const url = new URL(location.href);
  url.searchParams.set("month", key);
  url.searchParams.delete("date");
  history.replaceState(null, "", url);
  renderMonth(true);
}

function updateSnapshot(payload) {
  const { syncedDays, syncedMonths, series } = buildSnapshot(payload);
  const previousMonth = selectedMonth;
  const previousLastDay = months.get(previousMonth)?.rows.at(-1)?.date;
  const shouldFollowLatestDay = !linkedDate && selectedDay === previousLastDay;
  const linkedDateArrived = linkedDate && !days.has(linkedDate) && syncedDays.has(linkedDate);
  const keys = [...syncedMonths.keys()];
  days = syncedDays;
  if (keys.join() !== [...months.keys()].join() || !lastPayload) {
    monthSelect.replaceChildren(...(keys.length
      ? keys.map(key => new Option(displayMonth(key), key))
      : [new Option("暂无月份", "")]));
  }
  months = syncedMonths;
  monthlySeries = series;
  selectedMonth = months.has(requestedMonth) ? requestedMonth : keys.at(-1);
  if (shouldFollowLatestDay) selectedDay = months.get(selectedMonth)?.rows.at(-1)?.date;
  renderMonth(!lastPayload || previousMonth !== selectedMonth || linkedDateArrived, false);
  const time = new Date(payload.updatedAt ?? "");
  syncTime.hidden = Number.isNaN(time.getTime());
  if (!syncTime.hidden) {
    syncTime.dateTime = time.toISOString();
    syncTime.textContent = `最近同步 ${syncedTimeFormat.format(time)}（北京时间）`;
  }
}

function showSyncStatus(message) {
  syncStatus.hidden = !message;
  if (syncStatus.textContent !== message) syncStatus.textContent = message;
}

let refreshing = false;
async function refreshRevenue() {
  if (refreshing) return;
  refreshing = true;
  try {
    const payload = await readMirrorRevenue();
    const stamp = payload.updatedAt === null && payload.days?.length === 0
      ? -Infinity
      : Date.parse(payload.updatedAt);
    if (Number.isNaN(stamp) || stamp < lastSyncTime) throw new Error("Stale revenue feed");
    const body = JSON.stringify(payload);
    if (body !== lastPayload) {
      updateSnapshot(payload);
      lastPayload = body;
      lastSyncTime = stamp;
    }
    const message = !days.size ? "等待程序首次同步。"
      : linkedDate && !days.has(linkedDate) ? `${linkedDate} 的明细尚未同步。` : "";
    showSyncStatus(message);
  } catch {
    showSyncStatus(days.size
      ? "暂时无法更新，当前显示上次同步的金额。"
      : "暂时无法读取同步数据，页面会自动重试。");
  } finally {
    refreshing = false;
  }
}

monthSelect.addEventListener("change", () => selectReportMonth(monthSelect.value));
curveModes.addEventListener("change", event => {
  curveMode = event.target.value;
  renderCurve();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refreshRevenue();
});
void refreshRevenue();
setInterval(refreshRevenue, 30000);
