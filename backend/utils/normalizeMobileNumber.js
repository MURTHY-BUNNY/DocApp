export default function normalizeMobileNumber(value) {
  return value.trim().replace(/[^\d+]/g, '');
}
