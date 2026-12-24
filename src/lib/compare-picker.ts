/** Tick up to four rows of a table and open them side by side (country and city tables). */
export function comparePicker(rows: HTMLTableRowElement[], max = 4) {
  const $ = (id: string) => document.getElementById(id)!;
  const boxes = rows.map((row) => row.querySelector<HTMLInputElement>('.pick input')!);
  const link = $('compare-link') as HTMLAnchorElement;
  const compareUrl = link.href;
  function update() {
    const picked = boxes.filter((b) => b.checked);
    for (const box of boxes) box.disabled = !box.checked && picked.length >= max;
    $('compare-bar').hidden = picked.length === 0;
    const names = picked.map((b) => b.closest('tr')!.dataset.name).join(', ');
    $('compare-text').textContent = picked.length === 1 ? `${names}: pick one more to compare` : names + (picked.length === max ? ' (the maximum)' : '');
    link.hidden = picked.length < 2;
    link.href = `${compareUrl}?c=${picked.map((b) => b.value).join(',')}`;
  }
  for (const box of boxes) box.addEventListener('change', update);
  $('compare-clear').addEventListener('click', () => {
    for (const box of boxes) box.checked = false;
    update();
  });
  update();
}
