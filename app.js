const productInput = document.getElementById('product');
const nextBtn = document.getElementById('nextBtn');

// Кнопка "Дальше" активна, только если введен товар
productInput.addEventListener('input', () => {
  nextBtn.disabled = productInput.value.trim() === '';
});

// Что происходит по нажатию (пока просто заглушка)
nextBtn.addEventListener('click', () => {
  const rubric = document.getElementById('rubric').value;
  const product = productInput.value.trim();
  
  alert(`Товар: ${product}\nРубрика: ${rubric}\n\n(Здесь мы скоро добавим генерацию идей)`);
  // В будущем здесь будет переход к шагу 2
});
