// Lists each phone's numbered markers (.note[data-n]) as a legend under the phone.
document.querySelectorAll('.phone').forEach((phone) => {
  const notes = [...phone.querySelectorAll('.note')];
  if (!notes.length) return;
  const ol = document.createElement('ol');
  ol.className = 'legend';
  for (const n of notes) {
    const li = document.createElement('li');
    li.innerHTML = '<b>' + n.dataset.n + '</b><span></span>';
    li.lastChild.textContent = n.textContent;
    ol.append(li);
  }
  phone.after(ol);
});
