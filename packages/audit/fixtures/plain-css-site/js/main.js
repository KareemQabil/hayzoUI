// Carousel + form glue
var strip = document.querySelector('.strip')
var nextButton = document.querySelector('.next')

nextButton.addEventListener('click', function () {
  strip.scrollLeft = strip.scrollLeft + strip.clientWidth
  if (strip.scrollLeft > 0) nextButton.classList.add('moved')
})

var phoneInput = document.querySelector('[name=phone]')
phoneInput.addEventListener('blur', function () {
  var digits = phoneInput.value.replace(/[^0-9]/g, '')
  if (!/^\d{11}$/.test(phoneInput.value)) phoneInput.classList.add('invalid')
  phoneInput.value = digits
})

var qty = +document.querySelector('[name=qty]').value
var label = qty + ' كتب'
var due = new Date('05/01/2024')
document.querySelector('.total').textContent = (qty * 12.5).toLocaleString()
