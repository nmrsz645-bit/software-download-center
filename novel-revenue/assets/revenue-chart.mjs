const centsPerYuan = 100;
const centsPerTenThousandYuan = 1_000_000;
const axisNumber = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const axisFont = '12px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif';
const detailFont = axisFont.replace("12px", "11px");
const detailInsets = { left: 56, right: 21 };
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
  const left = mode === "monthly" && width < 420 ? 47 : detailInsets.left;
  const right = mode === "monthly" ? 16 : detailInsets.right;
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

function drawDetailLabels(context, labels, selected, frame, xFor) {
  const bottom = frame.top + frame.height;
  context.strokeStyle = "#c3d0e3";
  context.beginPath();
  for (let index = 0; index < labels.length; index++) {
    const x = xFor(index);
    context.moveTo(x, bottom);
    context.lineTo(x, bottom + 5);
  }
  context.stroke();

  for (let index = 0; index < labels.length; index++) {
    context.font = index === selected ? `600 ${detailFont}` : detailFont;
    context.fillStyle = index === selected ? "#8a491e" : "#516580";
    context.fillText(labels[index], xFor(index), bottom + 9);
  }
}

function drawAxes(context, labels, mode, selected, frame, xFor, yFor, step, floor, ceiling) {
  const hourly = mode === "hourly";
  const centsPerUnit = hourly ? centsPerYuan : centsPerTenThousandYuan;
  const unit = hourly ? "元" : "万";
  context.font = axisFont;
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
  if (mode !== "monthly") {
    drawDetailLabels(context, labels, selected, frame, xFor);
    return;
  }
  if (frame.width < 350) context.font = detailFont;
  const spacing = Math.max(...labels.map(label => context.measureText(label).width)) + 4;
  const intervals = Math.floor(frame.width / spacing);
  const preferredCount = Math.max(2, intervals + 1);
  const labelCount = Math.min(labels.length, preferredCount);
  for (let tick = 0; tick < labelCount; tick++) {
    const index = Math.round(tick * (labels.length - 1) / Math.max(1, labelCount - 1));
    context.fillText(labels[index], xFor(index), frame.top + frame.height + 9);
  }
}

export function createRevenueChart(canvas, onSelect) {
  const context = canvas.getContext("2d");
  if (!context) return { update() {} };
  const viewport = canvas.parentElement;

  let labels = [];
  let values = [];
  let chartMode = "daily";
  let selected = 0;
  let frame;

  function xFor(index) {
    return frame.left + frame.width * (values.length === 1 ? 0.5 : index / (values.length - 1));
  }

  function revealPoint() {
    if (!frame || viewport.scrollWidth <= viewport.clientWidth) return;
    const x = xFor(selected);
    const left = viewport.scrollLeft;
    if (x < left + 21 || x > left + viewport.clientWidth - 21) {
      viewport.scrollLeft = x - viewport.clientWidth / 2;
    }
  }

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
    const { top, height: plotHeight } = frame;
    const bottom = top + plotHeight;
    const { step, floor, ceiling } = plotScale(values, chartMode, plotHeight < 200 ? 4 : 5);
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
    context.lineTo(markerX, bottom + (chartMode === "monthly" ? 0 : 5));
    context.stroke();
    context.restore();

    traceSeries(context, values, xFor, yFor);
    context.strokeStyle = "#2859b8";
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();

    context.beginPath();
    values.forEach((value, index) => {
      const x = xFor(index);
      const y = yFor(value);
      context.moveTo(x + 2.5, y);
      context.arc(x, y, 2.5, 0, Math.PI * 2);
    });
    context.fillStyle = "#2859b8";
    context.fill();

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
    revealPoint();
  });

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(draw).observe(canvas);
  } else {
    window.addEventListener("resize", draw);
  }

  return {
    update(rows, mode, selectedIndex = rows.length - 1, reveal = false) {
      const next = Math.max(0, Math.min(rows.length - 1, selectedIndex));
      const selectionChanged = mode !== chartMode || selected !== next || !values.length;
      chartMode = mode;
      labels = rows.map(row => {
        if (mode === "hourly") return `${String(row.hour).padStart(2, "0")}:00`;
        if (mode === "daily") return `${Number(row.date.slice(-2))}日`;
        return `${Number(row.month.slice(-2))}月`;
      });
      values = rows.map(row => row.totalCents);
      selected = next;
      if (mode !== "monthly" && labels.length > 1) {
        context.font = `600 ${detailFont}`;
        const widestLabel = Math.max(...labels.map(label => context.measureText(label).width));
        const spacing = widestLabel + (mode === "hourly" ? 3 : 7);
        canvas.style.minWidth = `${Math.ceil(detailInsets.left + detailInsets.right + (labels.length - 1) * spacing)}px`;
      } else {
        canvas.style.minWidth = "";
      }
      draw();
      if (selectionChanged || reveal) revealPoint();
    },
  };
}
