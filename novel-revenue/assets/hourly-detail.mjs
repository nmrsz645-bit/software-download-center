import { createRevenueChart } from "./revenue-chart.mjs?v=20261209";

export function createHourlyLookup({ selectMonth, displayAmount }) {
  const form = document.getElementById("hourly-query");
  const dateInput = document.getElementById("hourly-query-date");
  const submit = form.querySelector("button");
  const status = document.getElementById("hourly-query-status");
  const table = document.getElementById("daily-table-wrap");
  const result = document.getElementById("hourly-result");
  const back = document.getElementById("hourly-back");
  const day = document.getElementById("hourly-day");
  const total = document.getElementById("hourly-total");
  const time = document.getElementById("hourly-time");
  const amount = document.getElementById("hourly-amount");
  const source = document.getElementById("hourly-source");
  const canvas = document.getElementById("hourly-chart");
  let days = new Map();
  let currentMonth;
  let suggestedDate;
  let activeDay;
  let selectedHour;
  const chart = createRevenueChart(canvas, showPoint);

  function setStatus(message = "") {
    status.hidden = !message;
    status.textContent = message;
  }

  function showDailyTable() {
    activeDay = null;
    result.hidden = true;
    table.hidden = false;
    setStatus();
  }

  function showPoint(hour) {
    if (!activeDay || hour >= activeDay.hours.length) return;
    selectedHour = hour;
    const start = `${String(hour).padStart(2, "0")}:00`;
    const end = `${String(hour + 1).padStart(2, "0")}:00`;
    const range = `${start}–${end}`;
    const value = displayAmount(activeDay.hours[hour]);
    time.dateTime = start;
    if (time.textContent !== range) time.textContent = range;
    if (amount.textContent !== value) amount.textContent = value;
  }

  function showDay(data, hour) {
    activeDay = data;
    day.dateTime = data.date;
    day.textContent = data.date;
    const label = data.hours.length === 24 ? "当日合计" : "当日累计";
    total.textContent = `${label} ${displayAmount(data.totalCents)}`;
    table.hidden = true;
    result.hidden = false;
    canvas.parentElement.hidden = !data.hours.length;
    time.parentElement.hidden = !data.hours.length;
    setStatus();

    if (!data.hours.length) {
      source.textContent = "该日期尚无已入账小时。";
      selectedHour = null;
      return;
    }
    source.textContent = `已入账 ${data.hours.length}/24 小时（北京时间）。每个圆点对应下方时段的开始时间，可左右滑动看全。`;
    const rows = data.hours.map((totalCents, hour) => ({ hour, totalCents }));
    const peak = data.hours.indexOf(Math.max(...data.hours));
    const point = Number.isInteger(hour) && hour < rows.length ? hour : peak;
    chart.update(rows, "hourly", point, hour === undefined);
    showPoint(point);
  }

  dateInput.addEventListener("input", () => setStatus());
  dateInput.addEventListener("invalid", () => {
    setStatus(dateInput.value
      ? `可查询日期为 ${dateInput.min} 至 ${dateInput.max}。`
      : "请选择要查询的日期。");
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    const date = dateInput.value;
    if (!date) {
      setStatus("请选择要查询的日期。");
      return;
    }
    const data = days.get(date);
    if (!data) {
      setStatus("该日期暂无已同步的收益。");
      return;
    }

    const month = data.date.slice(0, 7);
    if (month !== currentMonth) selectMonth(month);
    dateInput.value = date;
    showDay(data);
    if (data.hours.length) canvas.focus({ preventScroll: true });
  });

  back.addEventListener("click", () => {
    showDailyTable();
    dateInput.focus({ preventScroll: true });
  });

  return {
    update(nextDays, month, defaultDate, reset) {
      days = nextDays;
      currentMonth = month;
      const keys = [...days.keys()];
      dateInput.min = keys[0] ?? "";
      dateInput.max = keys.at(-1) ?? "";
      submit.disabled = dateInput.disabled = !keys.length;

      if (reset || !dateInput.value || (!activeDay && dateInput.value === suggestedDate)) {
        dateInput.value = defaultDate ?? "";
      }
      suggestedDate = defaultDate;
      if (reset) {
        showDailyTable();
      } else if (activeDay) {
        const next = days.get(activeDay.date);
        if (next) showDay(next, selectedHour);
        else showDailyTable();
      }
    },
  };
}
