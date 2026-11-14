export function formatMoney(value, currency = 'INR (₹)') {
  const num = Number(value || 0).toFixed(2);
  const symbol = currency?.includes('₹') ? '₹' : currency?.includes('$') ? '$' : currency?.includes('€') ? '€' : currency?.includes('£') ? '£' : '';
  return `${symbol}${num}`;
}
