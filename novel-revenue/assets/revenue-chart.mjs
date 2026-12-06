const centsPerYuan = 100;
const centsPerTenThousandYuan = 1_000_000;
const axisNumber = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const overviewScales = {
  monthly: { floor: 8_000_000, ceiling: 22_000_000, step: 2_000_000 },
  daily: { floor: 200_000, ceiling: 800_000, step: 100_000 },
};

function chooseTickStep(span, intervals) {
  const approximate = span / intervals;
  const place = 10 ** Math.floor(Math.log10(approximate));
  const factor = [1, 2, 2.5, 5, 10].find(candidate => candidate * place >= approximate);
  return factor * place;
}

function plotScale(values, mode, intervals) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const overview = overviewScales[mode];
  if (overview && min >= overview.floor && max <= overview.ceiling) return overview;

  const span = Math.max(max - min, max * 0.06, 1);
  const step = Math.max(mode === "hourly" ? 1 : 0, chooseTickStep(span, intervals));
  const padding = span * 0.04;
  const floor = Math.max(0, Math.floor((min - padding) / step) * step);
  const ceiling = Math.max(floor + step, Math.ceil((max + padding) / step) * step);
  return { step, floor, ceiling };
}

function plotFrame(width, height, mode) {
  const left = width < 420 && mode !== "hourly" ? 47 : 56;
  const right = mode === "hourly" ? 21 : 16;
  const top = 15;
  return { left, top, width: width - left - right, height: height - top - 30 };
}

function traceSeries(context, values, xFor, yFor) {
  context.beginPath();
  context.moveTo(xFor(0), yFor(values[0]));
  for (let index = 1; index < values.length; index++) {
    context.lineTo(xFor(index), yFor(values[index]));
  }
}

function drawHourlyTimes(context, labels, selected, frame, xFor) {
  const bottom = frame.top + frame.height;
  const font = context.font;
  const selectedFont = `600 ${font}`;
  context.font = selectedFont;
  const spacing = Math.max(...labels.map(label => context.measureText(label).width)) + 8;
  const indexes = [selected];

  function addLabel(index) {
    if (indexes.every(shown => Math.abs(xFor(index) - xFor(shown)) >= spacing)) {
      indexes.push(index);
    }
  }

  const last = labels.length - 1;
  const hourWidth = frame.width / Math.max(1, last);
  const interval = [1, 2, 3, 4, 6, 8, 12, 24].find(hours => hours * hourWidth >= spacing) ?? 24;
  addLabel(0);
  addLabel(last);
  for (let index = interval; index < last; index += interval) addLabel(index);

  const labeled = new Set(indexes);
  context.strokeStyle = "#c3d0e3";
  context.beginPath();
  for (let index = 0; index < labels.length; index++) {
    const x = xFor(index);
    context.moveTo(x, bottom);
    context.lineTo(x, bottom + (labeled.has(index) ? 5 : 2));
  }
  context.stroke();

  for (const index of indexes) {
    context.font = index === selected ? selectedFont : font;
    context.fillStyle = index === selected ? "#8a491e" : "#516580";
    context.fillText(labels[index], xFor(index), bottom + 9);
  }
}

function drawAxes(context, labels, mode, selected, frame, xFor, yFor, step, floor, ceiling) {
  const hourly = mode === "hourly";
  const monthly = mode === "monthly";
  const centsPerUnit = hourly ? centsPerYuan : centsPerTenThousandYuan;
  const unit = hourly ? "元" : "万";
  context.font = '12px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif';
  context.textAlign = "right";
  context.textBaseline = "middle";
  context.fillStyle = "#516580";
  context.strokeStyle = "#e4ebf6";
  context.lineWidth = 1;

  const ticks = Math.round((ceiling - floor) / step);
  for (let tick = 0; tick <= ticks; tick++) {
    const amount = floor + tick * step;
    const y = yFor(amount);
    context.beginPath();
    context.moveTo(frame.left, y);
    context.lineTo(frame.left + frame.width, y);
    context.stroke();
    const label = amount === 0 ? "0" : `${axisNumber.format(amount / centsPerUnit)}${unit}`;
    context.fillText(label, frame.left - 8, y);
  }

  context.textAlign = "center";
  context.textBaseline = "top";
  if ((monthly || hourly) && frame.width < 350) {
    context.font = '11px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif';
  }
  if (hourly) {
    drawHourlyTimes(context, labels, selected, frame, xFor);
    return;
  }
  const spacing = mode === "daily" ? 52
    : Math.max(...labels.map(label => context.measureText(label).width)) + 4;
  const intervals = Math.floor(frame.width / spacing);
  const preferredCount = Math.max(2, intervals + 1);
  const labelLimit = monthly ? labels.length : 7;
  const labelCount = Math.min(labels.length, labelLimit, preferredCount);
  for (let tick = 0; tick < labelCount; tick++) {
    const index = Math.round(tick * (labels.length - 1) / Math.max(1, labelCount - 1));
    context.fillText(labels[index], xFor(index), frame.top + frame.height + 9);
  }
}

export function createRevenueChart(canvas, onSelect) {
  const context = canvas.getContext("2d");
  if (!context) return { update() {} };

  let labels = [];
  let values = [];
  let chartMode = "daily";
  let selected = 0;
  let frame;

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 100 || height < 90) {
      frame = null;
      return;
    }

    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    context.clearRect(0, 0, width, height);
    if (!values.length) {
      frame = null;
      return;
    }

    frame = plotFrame(width, height, chartMode);
    const { left, top, height: plotHeight, width: plotWidth } = frame;
    const bottom = top + plotHeight;
    const { step, floor, ceiling } = plotScale(values, chartMode, plotHeight < 200 ? 4 : 5);
    const xFor = index => values.length === 1 ? left + plotWidth / 2 : left + index * plotWidth / (values.length - 1);
    const yFor = cents => bottom - (cents - floor) * plotHeight / (ceiling - floor);
    drawAxes(context, labels, chartMode, selected, frame, xFor, yFor, step, floor, ceiling);

    const fill = context.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "rgba(40, 89, 184, .23)");
    fill.addColorStop(1, "rgba(40, 89, 184, .025)");
    traceSeries(context, values, xFor, yFor);
    context.lineTo(xFor(values.length - 1), bottom);
    context.lineTo(xFor(0), bottom);
    context.closePath();
    context.fillStyle = fill;
    context.fill();

    const markerX = xFor(selected);
    const markerY = yFor(values[selected]);
    context.save();
    context.strokeStyle = "#b0c1dd";
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(markerX, top);
    context.lineTo(markerX, bottom + (chartMode === "hourly" ? 5 : 0));
    context.stroke();
    context.restore();

    traceSeries(context, values, xFor, yFor);
    context.strokeStyle = "#2859b8";
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();

    if (chartMode === "monthly") {
      context.beginPath();
      values.forEach((value, index) => {
        const x = xFor(index);
        const y = yFor(value);
        context.moveTo(x + 2.5, y);
        context.arc(x, y, 2.5, 0, Math.PI * 2);
      });
      context.fillStyle = "#2859b8";
      context.fill();
    }

    context.beginPath();
    context.arc(markerX, markerY, 4.5, 0, Math.PI * 2);
    context.fillStyle = "#d68738";
    context.fill();
    context.strokeStyle = "#fff";
    context.lineWidth = 2;
    context.stroke();
  }

  function select(index) {
    const changed = Math.min(values.length - 1, Math.max(0, index));
    if (!values.length || changed === selected) return;
    selected = changed;
    draw();
    onSelect(selected);
  }

  function selectAtPointer(event) {
    if (!frame) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    if (x < frame.left - 9 || x > frame.left + frame.width + 9 || y < frame.top - 8 || y > bounds.height) return;
    select(Math.round((x - frame.left) / frame.width * (values.length - 1)));
  }

  canvas.tabIndex = 0;
  canvas.addEventListener("pointermove", event => {
    if (event.pointerType === "mouse") selectAtPointer(event);
  });
  canvas.addEventListener("click", selectAtPointer);
  canvas.addEventListener("keydown", event => {
    const nextIndex = {
      ArrowLeft: selected - 1,
      ArrowRight: selected + 1,
      Home: 0,
      End: values.length - 1,
    }[event.key];
    if (nextIndex === undefined || !values.length) return;
    event.preventDefault();
    select(nextIndex);
  });

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(draw).observe(canvas);
  } else {
    window.addEventListener("resize", draw);
  }

  return {
    update(rows, mode, selectedIndex = rows.length - 1) {
      chartMode = mode;
      labels = rows.map(row => {
        if (mode === "hourly") return `${String(row.hour).padStart(2, "0")}:00`;
        if (mode === "daily") return `${Number(row.date.slice(-2))}日`;
        return `${Number(row.month.slice(-2))}月`;
      });
      values = rows.map(row => row.totalCents);
      selected = Math.max(0, Math.min(values.length - 1, selectedIndex));
      draw();
    },
  };
}
