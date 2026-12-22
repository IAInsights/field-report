// Use columns for long lists so the PNG stays within browser canvas height limits.
export async function downloadMissingReports(rows, summary, day) {
  const columnWidth = 820, rowHeight = 68, headerHeight = 112, margin = 18;
  const columns = Math.max(1, Math.ceil(rows.length / 55));
  const rowsPerColumn = Math.ceil(rows.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * columnWidth;
  canvas.height = headerHeight + rowsPerColumn * rowHeight + margin;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas indisponible');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  function label(text, x, y, font, color, width) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  }

  label('Extime Hospitality', margin, 26, 'bold 16px Arial', '#515560', 780);
  label('Rapports non réalisés', margin, 62, 'bold 30px Arial', '#17191c', 780);
  label(summary, margin, 90, '17px Arial', '#515560', 780);
  rows.forEach((row, index) => {
    const x = Math.floor(index / rowsPerColumn) * columnWidth + margin;
    const y = headerHeight + (index % rowsPerColumn) * rowHeight;
    const width = columnWidth - margin * 2;
    ctx.fillStyle = row.overdue ? '#fde8e8' : '#f6f5f5';
    ctx.fillRect(x, y, width, rowHeight - 6);
    if (row.overdue) {
      ctx.fillStyle = '#b42332';
      ctx.fillRect(x, y, 4, rowHeight - 6);
    }
    label(row.name, x + 15, y + 25, 'bold 19px Arial', '#17191c', width - 295);
    label(row.date, x + 15, y + 48, '16px Arial', '#515560', width - 295);
    ctx.textAlign = 'right';
    label(row.status, x + width - 15, y + 36, 'bold 16px Arial', row.overdue ? '#922331' : '#775b12', 260);
    ctx.textAlign = 'left';
  });

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('Image indisponible');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'extime-rapports-non-realises-' + day + '.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
