export function sanitizePhoneInput(raw) {
  const str = String(raw ?? '')
  let digits = str.replace(/\D/g, '')
  if (str.trim().startsWith('+84') && digits.startsWith('84')) {
    digits = '0' + digits.slice(2)
  } else if (digits.startsWith('84') && digits.length >= 11) {
    digits = '0' + digits.slice(2)
  }
  const maxDigits = digits.startsWith('84') ? 11 : 10
  return digits.slice(0, maxDigits)
}

export function sanitizeDigitsInput(raw, maxLength = 6) {
  return String(raw ?? '').replace(/\D/g, '').slice(0, maxLength)
}
